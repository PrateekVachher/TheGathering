import { createReadStream } from "node:fs";
import {
  mkdir,
  readFile,
  readdir,
  rename,
  unlink,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { Readable } from "node:stream";
import { DefaultAzureCredential } from "@azure/identity";
import { BlobServiceClient } from "@azure/storage-blob";
import { z } from "zod";

export const cameraIdSchema = z.uuid();
export const photoRecordSchema = z.object({
  id: cameraIdSchema,
  filename: z.string().min(1).max(180),
  contentType: z.enum([
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/heic",
    "image/avif",
  ]),
  bytes: z.number().int().positive(),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  createdAt: z.iso.datetime(),
  uploader: z.string().max(40),
  hasPreview: z.boolean(),
  status: z.enum(["uploading", "ready", "deleting"]),
});
export type PhotoRecord = z.infer<typeof photoRecordSchema>;
export type PhotoPart = "original" | "preview";
export interface CameraStore {
  load(): Promise<PhotoRecord[]>;
  save(photo: PhotoRecord): Promise<void>;
  put(
    id: string,
    part: PhotoPart,
    path: string,
    contentType: string,
  ): Promise<void>;
  read(id: string, part: PhotoPart): Promise<Readable>;
  remove(id: string): Promise<void>;
}
async function removeFile(path: string) {
  try {
    await unlink(path);
  } catch (error) {
    if (!(error instanceof Error && "code" in error && error.code === "ENOENT"))
      throw error;
  }
}
export class FileCameraStore implements CameraStore {
  constructor(private directory = join(process.cwd(), ".data", "camera")) {}
  private path(id: string, suffix: string) {
    return join(this.directory, `${cameraIdSchema.parse(id)}.${suffix}`);
  }
  async load() {
    await mkdir(this.directory, { recursive: true });
    const records: PhotoRecord[] = [];
    for (const file of await readdir(this.directory)) {
      if (
        !file.endsWith(".json") ||
        !cameraIdSchema.safeParse(file.slice(0, -5)).success
      )
        continue;
      records.push(
        photoRecordSchema.parse(
          JSON.parse(await readFile(join(this.directory, file), "utf8")),
        ),
      );
    }
    return records;
  }
  async save(photo: PhotoRecord) {
    await mkdir(this.directory, { recursive: true });
    const path = this.path(photo.id, "json");
    await writeFile(`${path}.tmp`, JSON.stringify(photo));
    await rename(`${path}.tmp`, path);
  }
  async put(id: string, part: PhotoPart, path: string) {
    const { pipeline } = await import("node:stream/promises");
    const { createWriteStream } = await import("node:fs");
    await pipeline(
      createReadStream(path),
      createWriteStream(this.path(id, part)),
    );
  }
  async read(id: string, part: PhotoPart) {
    const stream = createReadStream(this.path(id, part));
    await new Promise<void>((resolve, reject) => {
      stream.once("open", () => resolve());
      stream.once("error", reject);
    });
    return stream;
  }
  async remove(id: string) {
    await Promise.all([
      removeFile(this.path(id, "original")),
      removeFile(this.path(id, "preview")),
    ]);
    await removeFile(this.path(id, "json"));
  }
}
export class BlobCameraStore implements CameraStore {
  private container;
  constructor(accountUrl: string) {
    this.container = new BlobServiceClient(
      accountUrl,
      new DefaultAzureCredential(),
    ).getContainerClient("camera-photos");
  }
  private path(id: string, part: string) {
    return `photos/${cameraIdSchema.parse(id)}/${part}`;
  }
  async load() {
    await this.container.createIfNotExists({ access: undefined });
    const records: PhotoRecord[] = [];
    for await (const blob of this.container.listBlobsFlat({
      prefix: "photos/",
    })) {
      if (!blob.name.endsWith("/record.json")) continue;
      const bytes = await this.container
        .getBlobClient(blob.name)
        .downloadToBuffer(undefined, undefined, {
          abortSignal: AbortSignal.timeout(15000),
        });
      records.push(photoRecordSchema.parse(JSON.parse(bytes.toString("utf8"))));
    }
    return records;
  }
  async save(photo: PhotoRecord) {
    await this.container
      .getBlockBlobClient(this.path(photo.id, "record.json"))
      .uploadData(Buffer.from(JSON.stringify(photo)), {
        abortSignal: AbortSignal.timeout(15000),
        blobHTTPHeaders: { blobContentType: "application/json" },
      });
  }
  async put(id: string, part: PhotoPart, path: string, contentType: string) {
    await this.container
      .getBlockBlobClient(this.path(id, part))
      .uploadStream(createReadStream(path), 4 * 1024 * 1024, 2, {
        abortSignal: AbortSignal.timeout(120000),
        blobHTTPHeaders: { blobContentType: contentType },
      });
  }
  async read(id: string, part: PhotoPart) {
    const response = await this.container
      .getBlobClient(this.path(id, part))
      .download();
    if (!response.readableStreamBody)
      throw new Error("The photo object did not return a readable stream.");
    return Readable.from(response.readableStreamBody);
  }
  async remove(id: string) {
    await Promise.all(
      ["original", "preview"].map((part) =>
        this.container
          .getBlobClient(this.path(id, part))
          .deleteIfExists({ deleteSnapshots: "include" }),
      ),
    );
    await this.container
      .getBlobClient(this.path(id, "record.json"))
      .deleteIfExists({ deleteSnapshots: "include" });
  }
}
