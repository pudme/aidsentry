import path from "node:path";
import {
  InMemoryDb,
  LocalAuthVerifier,
  LocalFileStore,
  LocalMailer,
  LocalPayments,
  LocalScheduler,
  SystemClock,
  tryConnectLocalDynamoDb,
} from "@aidsentry/adapters/local";
import type {
  AuthVerifier,
  Clock,
  Db,
  FileStore,
  Mailer,
  Payments,
  Scheduler,
} from "@aidsentry/core";

export interface AppDeps {
  mode: "local" | "aws";
  db: Db;
  dbBackend: "memory" | "dynamodb-local";
  files: FileStore;
  mailer: LocalMailer | Mailer;
  auth: LocalAuthVerifier | AuthVerifier;
  payments: Payments;
  clock: Clock;
  scheduler: Scheduler;
  localAuth?: LocalAuthVerifier;
  localMailer?: LocalMailer;
  fromEmail: string;
  supportEmail: string;
  appUrl: string;
}

function requireLocalMode(): void {
  const mode = process.env.AIDSENTRY_MODE ?? "local";
  if (mode !== "local") {
    throw new Error("Local API server requires AIDSENTRY_MODE=local");
  }
}

export async function createLocalDeps(repoRoot: string): Promise<AppDeps> {
  requireLocalMode();

  const fromEmail = process.env.FROM_EMAIL ?? "noreply@example.com";
  const supportEmail = process.env.SUPPORT_EMAIL ?? "support@example.com";
  const appUrl = process.env.APP_URL ?? "http://127.0.0.1:4318";
  const jwtSecret = process.env.LOCAL_JWT_SECRET ?? "dev-only-change-me-not-a-secret";
  const outboxDir = path.join(repoRoot, ".local", "outbox");
  const s3Dir = path.join(repoRoot, ".local", "s3");

  const dynamo = await tryConnectLocalDynamoDb({
    tableName: process.env.DYNAMODB_TABLE_NAME ?? "aidsentry-local",
    endpoint: process.env.DYNAMODB_ENDPOINT ?? "http://127.0.0.1:8000",
  });

  const localAuth = new LocalAuthVerifier(jwtSecret);
  const localMailer = new LocalMailer(outboxDir, fromEmail);

  return {
    mode: "local",
    db: dynamo ?? new InMemoryDb(),
    dbBackend: dynamo ? "dynamodb-local" : "memory",
    files: new LocalFileStore({
      rootDir: s3Dir,
      signingSecret: jwtSecret,
      publicBaseUrl: process.env.API_PUBLIC_URL ?? "http://127.0.0.1:4317",
    }),
    mailer: localMailer,
    auth: localAuth,
    payments: new LocalPayments(),
    clock: new SystemClock(),
    scheduler: new LocalScheduler(),
    localAuth,
    localMailer,
    fromEmail,
    supportEmail,
    appUrl,
  };
}
