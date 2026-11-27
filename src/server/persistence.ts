import {
  mkdir,
  readFile,
  readdir,
  rename,
  writeFile,
  unlink,
} from "node:fs/promises";
import { resolve } from "node:path";
import { DefaultAzureCredential } from "@azure/identity";
import { BlobServiceClient } from "@azure/storage-blob";

export interface SnapshotStore {
  load(): Promise<unknown[]>;
  save(code: string, value: unknown): Promise<void>;
  remove(code: string): Promise<void>;
}
export class FileStore implements SnapshotStore {
  constructor(private directory = resolve(".data")) {}
  async load() {
    await mkdir(this.directory, { recursive: true });
    const files = (await readdir(this.directory)).filter((name) =>
      /^[A-Z2-9]{5}\.json$/.test(name),
    );
    return Promise.all(
      files.map(
        async (file) =>
          JSON.parse(
            await readFile(resolve(this.directory, file), "utf8"),
          ) as unknown,
      ),
    );
  }
  async save(code: string, value: unknown) {
    await mkdir(this.directory, { recursive: true });
    const target = resolve(this.directory, `${code}.json`);
    await writeFile(`${target}.tmp`, JSON.stringify(value), "utf8");
    await rename(`${target}.tmp`, target);
  }
  async remove(code: string) {
    try {
      await unlink(resolve(this.directory, `${code}.json`));
    } catch (error) {
      if (!(
        error instanceof Error &&
        "code" in error &&
        error.code === "ENOENT"
      ))
        throw error;
    }
  }
}
export class BlobStore implements SnapshotStore {
  private container;
  private etags = new Map<string, string>();
  constructor(url: string) {
    this.container = new BlobServiceClient(
      url,
      new DefaultAzureCredential(),
    ).getContainerClient("rooms");
  }
  async load() {
    const snapshots: unknown[] = [];
    for await (const blob of this.container.listBlobsFlat({
      prefix: "rooms/",
    })) {
      const buffer = await this.container
        .getBlobClient(blob.name)
        .downloadToBuffer();
      snapshots.push(JSON.parse(buffer.toString("utf8")) as unknown);
      const code = blob.name.split("/").pop()?.replace(".json", "");
      if (code && blob.properties.etag)
        this.etags.set(code, blob.properties.etag);
    }
    return snapshots;
  }
  async save(code: string, value: unknown) {
    const etag = this.etags.get(code);
    const result = await this.container
      .getBlockBlobClient(`rooms/${code}.json`)
      .uploadData(Buffer.from(JSON.stringify(value)), {
        abortSignal: AbortSignal.timeout(15000),
        blobHTTPHeaders: { blobContentType: "application/json" },
        conditions: etag ? { ifMatch: etag } : { ifNoneMatch: "*" },
      });
    if (result.etag) this.etags.set(code, result.etag);
  }
  async remove(code: string) {
    await this.container.deleteBlob(`rooms/${code}.json`, {
      deleteSnapshots: "include",
    });
    this.etags.delete(code);
  }
}
