import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createWriteStream } from "node:fs";
import {
  mkdir,
  mkdtemp,
  open,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { Router, type Request, type Response } from "express";
import Busboy from "busboy";
import { ZipArchive } from "archiver";
import sharp from "sharp";
import { z } from "zod";
import { MAX_PHOTO_BYTES, type CameraPhoto } from "../shared/camera";
import {
  cameraIdSchema,
  type CameraStore,
  type PhotoRecord,
} from "./camera-store";

class CameraError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export function cameraKeyHash(key: string) {
  return createHash("sha256").update(key).digest("hex");
}
export async function localCameraManagementHash() {
  const directory = join(process.cwd(), ".data");
  const file = join(directory, "camera-management.json");
  await mkdir(directory, { recursive: true });
  let key: string;
  try {
    const value = z
      .object({ key: z.string().min(32) })
      .parse(JSON.parse(await readFile(file, "utf8")));
    key = value.key;
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT"))
      throw error;
    key = randomBytes(32).toString("base64url");
    await writeFile(
      file,
      JSON.stringify({ key, managementPath: `/camera#manage=${key}` }),
      { flag: "wx", mode: 0o600 },
    );
    console.info(
      "Local camera management key saved to .data/camera-management.json",
    );
  }
  return cameraKeyHash(key);
}
function publicPhoto(photo: PhotoRecord): CameraPhoto {
  const { status: _status, ...data } = photo;
  return data;
}
function safeFilename(filename: string, type: PhotoRecord["contentType"]) {
  const extensions = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
    "image/heic": "heic",
    "image/avif": "avif",
  };
  const base =
    filename
      .split(/[\\/]/)
      .pop()!
      .replace(/[\p{Cc}<>:"|?*]/gu, "_")
      .replace(/\.[^.]*$/, "")
      .slice(0, 150)
      .trim() || "photo";
  return `${base}.${extensions[type]}`;
}
async function photoType(path: string): Promise<PhotoRecord["contentType"]> {
  const file = await open(path, "r");
  try {
    const buffer = Buffer.alloc(64);
    const { bytesRead } = await file.read(buffer, 0, 64, 0);
    const bytes = buffer.subarray(0, bytesRead);
    if (bytes.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])))
      return "image/jpeg";
    if (
      bytes
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    )
      return "image/png";
    if (
      bytes.toString("ascii", 0, 4) === "RIFF" &&
      bytes.toString("ascii", 8, 12) === "WEBP"
    )
      return "image/webp";
    if (bytes.toString("ascii", 4, 8) === "ftyp") {
      const brands = bytes.toString("ascii", 8);
      if (/avif|avis/.test(brands)) return "image/avif";
      if (/heic|heix|hevc|hevx|heif|mif1|msf1/.test(brands) && bytesRead >= 32)
        return "image/heic";
    }
    throw new CameraError(
      415,
      "Choose a JPG, PNG, WebP, HEIC or AVIF photo. Other file types are not supported.",
    );
  } finally {
    await file.close();
  }
}
interface UploadedFile {
  path: string;
  filename: string;
  bytes: number;
  sha256: string;
}
interface Upload {
  id: string;
  uploader: string;
  original: UploadedFile;
  preview?: UploadedFile;
  directory: string;
}
async function receive(req: Request): Promise<Upload> {
  const directory = await mkdtemp(join(tmpdir(), "gathering-camera-"));
  const files = new Map<string, UploadedFile>();
  const fields: Record<string, string> = {};
  const tasks: Promise<void>[] = [];
  const streams: Readable[] = [];
  let failure: Error | undefined;
  let parser: ReturnType<typeof Busboy> | undefined;
  try {
    try {
      parser = Busboy({
        headers: req.headers,
        defParamCharset: "utf8",
        limits: {
          fileSize: MAX_PHOTO_BYTES,
          files: 2,
          fields: 2,
          parts: 6,
          fieldSize: 512,
        },
      });
    } catch {
      throw new CameraError(
        400,
        "Upload the photo using the camera's file form.",
      );
    }
    parser.on("field", (name, value, info) => {
      if (
        !["id", "uploader"].includes(name) ||
        name in fields ||
        info.valueTruncated
      )
        failure = new CameraError(
          400,
          "The photo form contains an invalid field.",
        );
      fields[name] = value;
    });
    parser.on("file", (name, stream, info) => {
      streams.push(stream);
      if (
        !["original", "preview"].includes(name) ||
        files.has(name) ||
        !info.filename
      ) {
        failure = new CameraError(
          400,
          "Send one original photo and an optional preview.",
        );
        stream.resume();
        return;
      }
      const file: UploadedFile = {
        path: join(directory, name),
        filename: info.filename,
        bytes: 0,
        sha256: "",
      };
      files.set(name, file);
      const hash = createHash("sha256");
      stream.on("limit", () => {
        failure = new CameraError(413, "Each photo must be 100 MB or smaller.");
      });
      const count = new Transform({
        transform(chunk: Buffer, _encoding, callback) {
          file.bytes += chunk.length;
          hash.update(chunk);
          callback(null, chunk);
        },
      });
      tasks.push(
        pipeline(stream, count, createWriteStream(file.path, { flags: "wx" }))
          .then(() => {
            file.sha256 = hash.digest("hex");
          })
          .catch((error: unknown) => {
            failure =
              error instanceof Error
                ? error
                : new Error("Photo upload failed.");
          }),
      );
    });
    for (const event of ["filesLimit", "fieldsLimit", "partsLimit"] as const)
      parser.on(event, () => {
        failure = new CameraError(400, "The photo form has too many parts.");
      });
    const current = parser;
    await new Promise<void>((resolve, reject) => {
      const aborted = () => {
        current.destroy(new CameraError(400, "Photo upload was interrupted."));
      };
      req.once("aborted", aborted);
      current.once("error", reject);
      current.once("close", () => {
        req.off("aborted", aborted);
        resolve();
      });
      req.pipe(current);
    });
    await Promise.all(tasks);
    if (failure) throw failure;
    const original = files.get("original");
    if (!original?.bytes)
      throw new CameraError(400, "Choose a photo to upload.");
    if (files.get("preview") && files.get("preview")!.bytes > 2 * 1024 * 1024)
      throw new CameraError(
        413,
        "The browsing preview must be 2 MB or smaller.",
      );
    const id = cameraIdSchema.safeParse(fields.id);
    if (!id.success)
      throw new CameraError(
        400,
        "The upload needs a valid photo ID. Please retry from the camera.",
      );
    return {
      id: id.data,
      uploader: (fields.uploader ?? "").trim().slice(0, 40),
      original,
      preview: files.get("preview"),
      directory,
    };
  } catch (error) {
    req.unpipe(parser);
    parser?.destroy();
    streams.forEach((stream) => stream.destroy());
    await Promise.all(tasks);
    await rm(directory, { recursive: true, force: true });
    throw error;
  }
}
export class CameraAlbum {
  private photos = new Map<string, PhotoRecord>();
  private queue = Promise.resolve();
  constructor(
    public store: CameraStore,
    private managementHash: string,
  ) {
    if (!/^[a-f0-9]{64}$/.test(managementHash))
      throw new Error(
        "A valid CAMERA_MANAGEMENT_KEY_HASH is required for the shared camera.",
      );
  }
  async init() {
    for (const photo of await this.store.load())
      this.photos.set(photo.id, photo);
  }
  private async mutate<T>(action: () => Promise<T>): Promise<T> {
    const work = this.queue.then(action);
    this.queue = work.then(
      () => undefined,
      () => undefined,
    );
    return work;
  }
  authorized(header: string | undefined) {
    const key = header?.startsWith("Bearer ") ? header.slice(7) : "";
    return (
      key.length >= 32 &&
      key.length <= 200 &&
      timingSafeEqual(
        Buffer.from(cameraKeyHash(key), "hex"),
        Buffer.from(this.managementHash, "hex"),
      )
    );
  }
  list(cursor?: string) {
    const photos = [...this.photos.values()]
      .filter((p) => p.status === "ready")
      .sort(
        (a, b) =>
          b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id),
      );
    let after = 0;
    if (cursor) {
      const key = Buffer.from(cursor, "base64url").toString("utf8");
      if (!/^\d{4}-\d\d-\d\dT[\d:.]+Z\|[a-f0-9-]{36}$/.test(key))
        throw new CameraError(
          400,
          "That album page is not valid. Refresh the camera.",
        );
      after = photos.findIndex((p) => `${p.createdAt}|${p.id}` < key);
      if (after < 0) after = photos.length;
    }
    const items = photos.slice(after, after + 24);
    return {
      photos: items.map(publicPhoto),
      total: photos.length,
      totalBytes: photos.reduce((sum, p) => sum + p.bytes, 0),
      nextCursor:
        after + items.length < photos.length
          ? Buffer.from(
              `${items.at(-1)!.createdAt}|${items.at(-1)!.id}`,
            ).toString("base64url")
          : null,
      maxPhotoBytes: MAX_PHOTO_BYTES,
    };
  }
  originals() {
    return [...this.photos.values()]
      .filter((p) => p.status === "ready")
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  }
  pending() {
    return [...this.photos.values()]
      .filter((p) => p.status !== "ready")
      .map((p) => ({ id: p.id, filename: p.filename, status: p.status }));
  }
  get(id: string) {
    const photo = this.photos.get(id);
    if (!photo || photo.status !== "ready")
      throw new CameraError(
        404,
        "That photo is no longer in the shared album.",
      );
    return photo;
  }
  async add(upload: Upload) {
    const contentType = await photoType(upload.original.path);
    if (contentType !== "image/heic") {
      try {
        await sharp(upload.original.path, {
          limitInputPixels: false,
        }).metadata();
      } catch {
        throw new CameraError(
          400,
          "This file could not be read as a photo. Choose another original file.",
        );
      }
    }
    let previewPath: string | undefined;
    if (upload.preview) {
      previewPath = join(upload.directory, "clean-preview.jpg");
      try {
        await sharp(upload.preview.path, { limitInputPixels: 4_000_000 })
          .rotate()
          .resize({
            width: 1280,
            height: 1280,
            fit: "inside",
            withoutEnlargement: true,
          })
          .jpeg({ quality: 82 })
          .toFile(previewPath);
      } catch {
        throw new CameraError(
          400,
          "The browsing preview could not be read. Retry this photo from your device.",
        );
      }
    } else if (contentType !== "image/heic") {
      const metadata = await sharp(upload.original.path, {
        limitInputPixels: false,
      }).metadata();
      if ((metadata.width ?? 0) * (metadata.height ?? 0) <= 24_000_000) {
        previewPath = join(upload.directory, "clean-preview.jpg");
        await sharp(upload.original.path, { limitInputPixels: 24_000_000 })
          .rotate()
          .resize({
            width: 1280,
            height: 1280,
            fit: "inside",
            withoutEnlargement: true,
          })
          .jpeg({ quality: 82 })
          .toFile(previewPath);
      }
    }
    return this.mutate(async () => {
      const existing = this.photos.get(upload.id);
      if (
        existing?.sha256 !== undefined &&
        existing.sha256 !== upload.original.sha256
      )
        throw new CameraError(
          409,
          "That photo ID already belongs to a different original.",
        );
      if (existing?.status === "ready") return publicPhoto(existing);
      if (existing?.status === "deleting")
        throw new CameraError(
          409,
          "This photo is being deleted. Choose it again as a new upload if needed.",
        );
      const photo: PhotoRecord = {
        id: upload.id,
        filename: safeFilename(upload.original.filename, contentType),
        contentType,
        bytes: upload.original.bytes,
        sha256: upload.original.sha256,
        uploader: upload.uploader,
        createdAt: existing?.createdAt ?? new Date().toISOString(),
        hasPreview: !!previewPath,
        status: "uploading",
      };
      await this.store.save(photo);
      this.photos.set(photo.id, photo);
      await this.store.put(
        photo.id,
        "original",
        upload.original.path,
        contentType,
      );
      if (previewPath)
        await this.store.put(photo.id, "preview", previewPath, "image/jpeg");
      const ready: PhotoRecord = { ...photo, status: "ready" };
      await this.store.save(ready);
      this.photos.set(ready.id, ready);
      return publicPhoto(ready);
    });
  }
  async remove(id: string) {
    cameraIdSchema.parse(id);
    return this.mutate(async () => {
      const photo = this.photos.get(id);
      if (photo) {
        const deleting: PhotoRecord = { ...photo, status: "deleting" };
        await this.store.save(deleting);
        this.photos.set(id, deleting);
      }
      await this.store.remove(id);
      this.photos.delete(id);
    });
  }
}
export function cameraRouter(album: CameraAlbum) {
  const router = Router();
  let uploading = 0,
    exporting = 0;
  const failure = (res: Response, error: unknown) => {
    if (error instanceof CameraError)
      res.status(error.status).json({ error: error.message });
    else {
      console.error("Shared camera request failed", {
        error: error instanceof Error ? error.name : "UnknownError",
      });
      if (!res.headersSent)
        res.status(503).json({
          error: "Photo storage could not finish this request. Please retry.",
        });
      else
        res.destroy(
          error instanceof Error ? error : new Error("Photo transfer failed."),
        );
    }
  };
  const management = (req: Request) => {
    if (!album.authorized(req.headers.authorization))
      throw new CameraError(
        403,
        "Use the private camera management key to delete photos.",
      );
  };
  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store");
    next();
  });
  router.get("/", (req, res) => {
    try {
      const cursor =
        typeof req.query.cursor === "string" ? req.query.cursor : undefined;
      if (cursor && cursor.length > 200)
        throw new CameraError(
          400,
          "Refresh the album to start browsing again.",
        );
      res.json(album.list(cursor));
    } catch (error) {
      failure(res, error);
    }
  });
  router.get("/manage", (req, res) => {
    try {
      management(req);
      res.json({ pending: album.pending() });
    } catch (error) {
      failure(res, error);
    }
  });
  router.post("/photos", async (req, res) => {
    if (uploading >= 2) {
      res.setHeader("Retry-After", "5");
      res
        .status(429)
        .json({ error: "Two photos are saving. Please retry in a moment." });
      return;
    }
    uploading++;
    let upload: Upload | undefined;
    try {
      upload = await receive(req);
      const photo = await album.add(upload);
      res.status(201).json(photo);
    } catch (error) {
      failure(res, error);
    } finally {
      uploading--;
      if (upload)
        await rm(upload.directory, { recursive: true, force: true }).catch(
          (error) => console.error("Photo temporary cleanup failed", error),
        );
    }
  });
  router.get("/download.zip", async (_req, res) => {
    if (exporting >= 2) {
      res.status(429).json({
        error: "Two albums are downloading. Please try again shortly.",
      });
      return;
    }
    const photos = album.originals();
    if (!photos.length) {
      res
        .status(409)
        .json({ error: "Take the first photo before downloading the album." });
      return;
    }
    exporting++;
    const archive = new ZipArchive({ store: true });
    let current: Readable | undefined;
    const cancel = () => {
      if (!res.writableFinished) {
        archive.abort();
        current?.destroy();
      }
    };
    res.once("close", cancel);
    res.attachment(
      `The-Gathering-Photos-${new Date().toISOString().slice(0, 10)}.zip`,
    );
    archive.on("error", (error) => {
      current?.destroy();
      failure(res, error);
    });
    archive.on("warning", (error) => {
      current?.destroy();
      failure(res, error);
    });
    archive.pipe(res);
    try {
      for (const [index, photo] of photos.entries()) {
        if (res.destroyed) break;
        current = await album.store.read(photo.id, "original");
        const source = current;
        const consumed = new Promise<void>((resolve, reject) => {
          source.once("end", resolve);
          source.once("error", reject);
          source.once("close", () => {
            if (res.destroyed) resolve();
          });
        });
        archive.append(source, {
          name: `${String(index + 1).padStart(4, "0")}-${photo.filename}`,
          store: true,
          date: new Date(photo.createdAt),
        });
        await consumed;
      }
      if (!res.destroyed) await archive.finalize();
    } catch (error) {
      archive.abort();
      failure(res, error);
    } finally {
      exporting--;
      res.off("close", cancel);
    }
  });
  router.get("/photos/:id/:part", async (req, res) => {
    try {
      const photo = album.get(req.params.id);
      if (req.params.part !== "original" && req.params.part !== "preview")
        throw new CameraError(404, "That photo download does not exist.");
      const part = req.params.part;
      if (part === "preview" && !photo.hasPreview)
        throw new CameraError(
          404,
          "This original does not have a browsing preview.",
        );
      const stream = await album.store.read(photo.id, part);
      if (part === "original") {
        res.attachment(photo.filename).type(photo.contentType);
        res.setHeader("Content-Length", photo.bytes);
        res.setHeader("X-Original-SHA256", photo.sha256);
      } else res.type("image/jpeg");
      await pipeline(stream, res);
    } catch (error) {
      if (!res.destroyed) failure(res, error);
    }
  });
  router.delete("/photos/:id", async (req, res) => {
    try {
      management(req);
      if (exporting)
        throw new CameraError(
          409,
          "Wait for album ZIP downloads to finish before deleting their originals.",
        );
      if (!cameraIdSchema.safeParse(req.params.id).success)
        throw new CameraError(400, "Choose a valid photo to delete.");
      await album.remove(req.params.id);
      res.status(204).end();
    } catch (error) {
      failure(res, error);
    }
  });
  router.delete("/photos", async (req, res) => {
    try {
      management(req);
      if (exporting)
        throw new CameraError(
          409,
          "Wait for album ZIP downloads to finish before clearing the album.",
        );
      const ids = [
        ...album.originals().map((p) => p.id),
        ...album.pending().map((p) => p.id),
      ];
      for (const id of ids) await album.remove(id);
      res.json({ deleted: ids.length });
    } catch (error) {
      failure(res, error);
    }
  });
  return router;
}
