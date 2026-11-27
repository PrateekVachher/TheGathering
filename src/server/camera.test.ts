import { createHash, randomUUID } from "node:crypto";
import { createServer } from "node:http";
import { mkdtemp, readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import express from "express";
import sharp from "sharp";
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { CameraAlbum, cameraKeyHash, cameraRouter } from "./camera";
import { FileCameraStore } from "./camera-store";
import type { CameraAlbumPage, CameraPhoto } from "../shared/camera";

const key = "test-camera-management-0123456789-abcdef";
const hash = cameraKeyHash(key);
const authorization = { Authorization: `Bearer ${key}` };
let original: Buffer, tiny: Buffer;
beforeAll(async () => {
  original = await sharp({
    create: { width: 4096, height: 3072, channels: 3, background: "#7c9b87" },
  })
    .withMetadata({ orientation: 6 })
    .jpeg({ quality: 94 })
    .toBuffer();
  tiny = await sharp({
    create: { width: 32, height: 24, channels: 3, background: "#c75d78" },
  })
    .png()
    .toBuffer();
});
const cleanups: (() => Promise<void>)[] = [];
afterEach(async () => {
  await Promise.all(cleanups.splice(0).map((clean) => clean()));
});
async function setup(storeFactory?: (directory: string) => FileCameraStore) {
  const directory = await mkdtemp(join(tmpdir(), "gathering-camera-test-"));
  const store = storeFactory?.(directory) ?? new FileCameraStore(directory);
  const album = new CameraAlbum(store, hash);
  await album.init();
  const app = express();
  app.use(express.json());
  app.use("/api/camera", cameraRouter(album));
  const server = createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string")
    throw new Error("Camera test server did not start.");
  cleanups.push(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve, reject) =>
      server.close((error) => (error ? reject(error) : resolve())),
    );
    await rm(directory, { recursive: true, force: true });
  });
  const base = `http://127.0.0.1:${address.port}/api/camera`;
  async function upload(
    data = original,
    id = randomUUID(),
    filename = "full-size-memory.jpg",
    preview?: Buffer,
  ) {
    const body = new FormData();
    body.append("id", id);
    body.append("uploader", "Avery");
    body.append("original", new Blob([new Uint8Array(data)]), filename);
    if (preview)
      body.append(
        "preview",
        new Blob([new Uint8Array(preview)]),
        "preview.jpg",
      );
    return fetch(`${base}/photos`, { method: "POST", body });
  }
  return { store, album, directory, base, upload };
}
describe("shared original-quality camera", () => {
  it("preserves original pixels, metadata and bytes, and makes a separate smaller browsing preview", async () => {
    const f = await setup();
    const saved = await f.upload();
    expect(saved.status).toBe(201);
    const photo = (await saved.json()) as CameraPhoto;
    expect(photo.sha256).toBe(
      createHash("sha256").update(original).digest("hex"),
    );
    expect(photo.bytes).toBe(original.length);
    expect(photo.hasPreview).toBe(true);
    const response = await fetch(`${f.base}/photos/${photo.id}/original`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-disposition")).toContain("attachment");
    expect(response.headers.get("x-original-sha256")).toBe(photo.sha256);
    const downloaded = Buffer.from(await response.arrayBuffer());
    expect(downloaded.equals(original)).toBe(true);
    const dimensions = await sharp(downloaded).metadata();
    expect([
      dimensions.width,
      dimensions.height,
      dimensions.orientation,
    ]).toEqual([4096, 3072, 6]);
    const preview = await fetch(`${f.base}/photos/${photo.id}/preview`);
    const smaller = await sharp(
      Buffer.from(await preview.arrayBuffer()),
    ).metadata();
    expect(Math.max(smaller.width!, smaller.height!)).toBeLessThanOrEqual(1280);
    expect(smaller.exif).toBeUndefined();
    expect(smaller.format).toBe("jpeg");
  });
  it("lets visitors upload, view and download an album ZIP without management access", async () => {
    const f = await setup();
    const first = (await (await f.upload()).json()) as CameraPhoto;
    const second = (await (
      await f.upload(tiny, randomUUID(), "second.png")
    ).json()) as CameraPhoto;
    const list = (await (await fetch(f.base)).json()) as CameraAlbumPage;
    expect(list.total).toBe(2);
    expect(list.photos.map((p) => p.id)).toEqual(
      expect.arrayContaining([first.id, second.id]),
    );
    const response = await fetch(`${f.base}/download.zip`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("zip");
    const zip = Buffer.from(await response.arrayBuffer());
    expect(zip.subarray(0, 4)).toEqual(Buffer.from([0x50, 0x4b, 3, 4]));
    expect(zip.includes(original)).toBe(true);
    expect(zip.includes(tiny)).toBe(true);
    expect(zip.includes(Buffer.from([0x50, 0x4b, 5, 6]))).toBe(true);
    expect((await fetch(`${f.base}/manage`)).status).toBe(403);
    expect(
      (await fetch(`${f.base}/photos/${first.id}`, { method: "DELETE" }))
        .status,
    ).toBe(403);
    expect((await fetch(`${f.base}/photos`, { method: "DELETE" })).status).toBe(
      403,
    );
    expect((await (await fetch(f.base)).json()).total).toBe(2);
  });
  it("deduplicates retries but never overwrites an existing original with different bytes", async () => {
    const f = await setup(),
      id = randomUUID();
    expect((await f.upload(tiny, id, "original.png")).status).toBe(201);
    expect((await f.upload(tiny, id, "retry.png")).status).toBe(201);
    expect((await (await fetch(f.base)).json()).total).toBe(1);
    expect((await f.upload(original, id)).status).toBe(409);
    expect(
      Buffer.from(
        await (await fetch(`${f.base}/photos/${id}/original`)).arrayBuffer(),
      ).equals(tiny),
    ).toBe(true);
  });
  it("rejects active content, broken image bytes, invalid multipart forms and oversized preview dimensions", async () => {
    const f = await setup();
    expect(
      (
        await f.upload(
          Buffer.from(
            '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
          ),
          randomUUID(),
          "not-a-photo.jpg",
        )
      ).status,
    ).toBe(415);
    expect(
      (await f.upload(Buffer.from([0xff, 0xd8, 0xff, 1, 2, 3, 4]))).status,
    ).toBe(400);
    expect(
      (
        await fetch(`${f.base}/photos`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        })
      ).status,
    ).toBe(400);
    const hugePreview = await sharp({
      create: { width: 3000, height: 2000, channels: 3, background: "#ffffff" },
    })
      .jpeg()
      .toBuffer();
    expect(
      (await f.upload(tiny, randomUUID(), "../../photo.png", hugePreview))
        .status,
    ).toBe(400);
    expect((await (await fetch(f.base)).json()).total).toBe(0);
    expect(await readdir(f.directory)).toEqual([]);
  });
  it("stores HEIC originals unchanged even when a browsing preview is unavailable", async () => {
    const f = await setup();
    const heic = Buffer.alloc(80);
    heic.writeUInt32BE(32, 0);
    heic.write("ftypheic", 4);
    heic.write("mif1heic", 16);
    const saved = await f.upload(heic, randomUUID(), "phone.HEIC");
    expect(saved.status).toBe(201);
    const photo = (await saved.json()) as CameraPhoto;
    expect(photo.contentType).toBe("image/heic");
    expect(photo.hasPreview).toBe(false);
    expect((await fetch(`${f.base}/photos/${photo.id}/preview`)).status).toBe(
      404,
    );
    expect(
      Buffer.from(
        await (
          await fetch(`${f.base}/photos/${photo.id}/original`)
        ).arrayBuffer(),
      ).equals(heic),
    ).toBe(true);
  });
  it("keeps originals through restart and time passage, then allows only the manager to remove their files", async () => {
    const f = await setup();
    const photo = (await (await f.upload(tiny)).json()) as CameraPhoto;
    const stored = (await f.store.load())[0]!;
    await f.store.save({ ...stored, createdAt: "2000-01-01T00:00:00.000Z" });
    const restored = new CameraAlbum(f.store, hash);
    await restored.init();
    expect(restored.list().photos[0]!.id).toBe(photo.id);
    expect(restored.list().photos[0]!.createdAt).toBe(
      "2000-01-01T00:00:00.000Z",
    );
    expect(
      (
        await fetch(`${f.base}/photos/${photo.id}`, {
          method: "DELETE",
          headers: { Authorization: "Bearer not-the-owner" },
        })
      ).status,
    ).toBe(403);
    expect(
      (
        await fetch(`${f.base}/photos/${photo.id}`, {
          method: "DELETE",
          headers: authorization,
        })
      ).status,
    ).toBe(204);
    expect((await fetch(`${f.base}/photos/${photo.id}/original`)).status).toBe(
      404,
    );
    expect(await readdir(f.directory)).toEqual([]);
    expect(
      (
        await fetch(`${f.base}/photos/${photo.id}`, {
          method: "DELETE",
          headers: authorization,
        })
      ).status,
    ).toBe(204);
  });
  it("hides incomplete deletions durably and lets the manager retry actual file removal", async () => {
    class FailingStore extends FileCameraStore {
      fail = true;
      override async remove(id: string) {
        if (this.fail) throw new Error("test storage outage");
        await super.remove(id);
      }
    }
    const f = await setup((directory) => new FailingStore(directory));
    const photo = (await (await f.upload(tiny)).json()) as CameraPhoto;
    expect(
      (
        await fetch(`${f.base}/photos/${photo.id}`, {
          method: "DELETE",
          headers: authorization,
        })
      ).status,
    ).toBe(503);
    expect((await (await fetch(f.base)).json()).total).toBe(0);
    const restored = new CameraAlbum(f.store, hash);
    await restored.init();
    expect(restored.list().total).toBe(0);
    expect(restored.pending()).toMatchObject([
      { id: photo.id, status: "deleting" },
    ]);
    const state = await (
      await fetch(`${f.base}/manage`, { headers: authorization })
    ).json();
    expect(state.pending).toHaveLength(1);
    (f.store as FailingStore).fail = false;
    expect(
      (
        await fetch(`${f.base}/photos/${photo.id}`, {
          method: "DELETE",
          headers: authorization,
        })
      ).status,
    ).toBe(204);
    expect(await readdir(f.directory)).toEqual([]);
  });
  it("pages the whole album without skipping photos when the previous cursor photo is deleted", async () => {
    const f = await setup();
    for (let i = 0; i < 26; i++)
      expect(
        (await f.upload(tiny, randomUUID(), `photo-${i}.png`)).status,
      ).toBe(201);
    const first = (await (await fetch(f.base)).json()) as CameraAlbumPage;
    expect(first.photos).toHaveLength(24);
    expect(first.nextCursor).toBeTruthy();
    await f.album.remove(first.photos.at(-1)!.id);
    const second = (await (
      await fetch(`${f.base}?cursor=${first.nextCursor}`)
    ).json()) as CameraAlbumPage;
    expect(second.photos).toHaveLength(2);
    expect(second.nextCursor).toBeNull();
    expect(
      second.photos.some((p) => first.photos.some((old) => old.id === p.id)),
    ).toBe(false);
    expect((await fetch(`${f.base}?cursor=not-valid`)).status).toBe(400);
  });
});
