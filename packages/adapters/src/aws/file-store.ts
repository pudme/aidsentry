import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import type { FileStore, PresignGetInput, PresignPutInput, PresignedUrl } from "@aidsentry/core";

export interface AwsFileStoreOptions {
  bucket: string;
  region?: string;
  client?: S3Client;
}

export class AwsS3FileStore implements FileStore {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor(options: AwsFileStoreOptions) {
    this.client = options.client ?? new S3Client({ region: options.region ?? "us-east-1" });
    this.bucket = options.bucket;
  }

  async putObject(key: string, body: Uint8Array, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  async getObject(key: string): Promise<{ body: Uint8Array; contentType: string } | null> {
    try {
      const result = await this.client.send(
        new GetObjectCommand({ Bucket: this.bucket, Key: key }),
      );
      const bytes = result.Body
        ? new Uint8Array(await result.Body.transformToByteArray())
        : new Uint8Array();
      return { body: bytes, contentType: result.ContentType ?? "application/octet-stream" };
    } catch (error) {
      if (error instanceof Error && error.name === "NoSuchKey") {
        return null;
      }
      throw error;
    }
  }

  async deleteObject(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  async presignPut(input: PresignPutInput): Promise<PresignedUrl> {
    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: input.key,
      ContentType: input.contentType,
      ContentLength: input.contentLength,
    });
    const url = await getSignedUrl(this.client, command, {
      expiresIn: input.expiresInSeconds ?? 300,
    });
    return {
      url,
      headers: {
        "content-type": input.contentType,
        "content-length": String(input.contentLength),
      },
    };
  }

  async presignGet(input: PresignGetInput): Promise<PresignedUrl> {
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: input.key,
      ResponseContentDisposition: `attachment; filename="${input.fileName}"`,
    });
    const url = await getSignedUrl(this.client, command, {
      expiresIn: input.expiresInSeconds ?? 300,
    });
    return { url };
  }
}
