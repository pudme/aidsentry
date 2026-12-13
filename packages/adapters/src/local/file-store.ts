import { createHmac, randomUUID } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  AppError,
  type FileStore,
  type PresignGetInput,
  type PresignPutInput,
  type PresignedUrl,
} from "@aidsentry/core";

export interface LocalFileStoreOptions {
  rootDir: string;
  signingSecret: string;
  publicBaseUrl: string;
}

export class LocalFileStore implements FileStore {
  constructor(private readonly options: LocalFileStoreOptions) {}

  private absolutePath(key: string): string {
    if (key.includes("..") || key.startsWith("/") || key.includes("\\")) {
      throw new AppError("VALIDATION", "Invalid object key", 400);
    }
    return path.join(this.options.rootDir, key);
  }

  async putObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
    const filePath = this.absolutePath(key);
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, body);
    await writeFile(`${filePath}.meta.json`, JSON.stringify({ contentType }), "utf8");
  }

  async getObject(key: string): Promise<{ body: Uint8Array; contentType: string } | null> {
    try {
      const filePath = this.absolutePath(key);
      const body = await readFile(filePath);
      const metaRaw = await readFile(`${filePath}.meta.json`, "utf8");
      const meta = JSON.parse(metaRaw) as { contentType: string };
      return { body, contentType: meta.contentType };
    } catch {
      return null;
    }
  }

  async deleteObject(key: string): Promise<void> {
    const filePath = this.absolutePath(key);
    await unlink(filePath).catch(() => undefined);
    await unlink(`${filePath}.meta.json`).catch(() => undefined);
  }

  async presignPut(input: PresignPutInput): Promise<PresignedUrl> {
    return this.sign("PUT", input.key, input.expiresInSeconds ?? 300, {
      "content-type": input.contentType,
      "content-length": String(input.contentLength),
    });
  }

  async presignGet(input: PresignGetInput): Promise<PresignedUrl> {
    return this.sign("GET", input.key, input.expiresInSeconds ?? 300, {
      "content-disposition": `attachment; filename="${input.fileName}"`,
    });
  }

  private sign(
    method: string,
    key: string,
    expiresInSeconds: number,
    headers: Record<string, string>,
  ): PresignedUrl {
    const expires = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const token = randomUUID();
    const payload = `${method}:${key}:${String(expires)}:${token}`;
    const signature = createHmac("sha256", this.options.signingSecret)
      .update(payload)
      .digest("hex");
    const url = new URL(`${this.options.publicBaseUrl}/local-files/${encodeURIComponent(key)}`);
    url.searchParams.set("expires", String(expires));
    url.searchParams.set("token", token);
    url.searchParams.set("sig", signature);
    url.searchParams.set("method", method);
    return { url: url.toString(), headers };
  }
}
