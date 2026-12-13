export interface PresignPutInput {
  key: string;
  contentType: string;
  contentLength: number;
  expiresInSeconds?: number;
}

export interface PresignGetInput {
  key: string;
  fileName: string;
  expiresInSeconds?: number;
}

export interface PresignedUrl {
  url: string;
  headers?: Record<string, string>;
}

export interface FileStore {
  putObject(key: string, body: Uint8Array, contentType: string): Promise<void>;
  getObject(key: string): Promise<{ body: Uint8Array; contentType: string } | null>;
  deleteObject(key: string): Promise<void>;
  presignPut(input: PresignPutInput): Promise<PresignedUrl>;
  presignGet(input: PresignGetInput): Promise<PresignedUrl>;
}
