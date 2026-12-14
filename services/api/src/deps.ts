import path from "node:path";
import {
  InMemoryDb,
  LocalAuthVerifier,
  LocalFileStore,
  LocalMailer,
  LocalPayments,
  LocalScheduler,
  LocalUserDirectory,
  SystemClock,
  tryConnectLocalDynamoDb,
} from "@aidsentry/adapters/local";
import {
  LeadService,
  LocalAuthService,
  OrgService,
  type AuthVerifier,
  type Clock,
  type Db,
  type FileStore,
  type Mailer,
  type Payments,
  type Scheduler,
} from "@aidsentry/core";

export interface AppDeps {
  mode: "local" | "aws";
  db: Db;
  dbBackend: "memory" | "dynamodb-local" | "dynamodb";
  files: FileStore;
  mailer: LocalMailer | Mailer;
  auth: AuthVerifier;
  payments: Payments;
  clock: Clock;
  scheduler: Scheduler;
  orgService: OrgService;
  leadService: LeadService;
  localAuthService?: LocalAuthService;
  localAuth?: LocalAuthVerifier;
  localMailer?: LocalMailer;
  fromEmail: string;
  supportEmail: string;
  appUrl: string;
  signingSecret: string;
  adminEmails: string[];
}

function requireLocalMode(): void {
  const mode = process.env.AIDSENTRY_MODE ?? "local";
  if (mode !== "local") {
    throw new Error("Local API server requires AIDSENTRY_MODE=local");
  }
}

function parseAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS ?? "owner@riverside-cosmetology.example";
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export async function createLocalDeps(repoRoot: string): Promise<AppDeps> {
  requireLocalMode();

  const fromEmail = process.env.FROM_EMAIL ?? "noreply@aidsentry.local";
  const supportEmail = process.env.SUPPORT_EMAIL ?? "support@aidsentry.local";
  const appUrl = process.env.APP_URL ?? "http://127.0.0.1:4318";
  const jwtSecret = process.env.LOCAL_JWT_SECRET ?? "dev-only-change-me-not-a-secret";
  const outboxDir = path.join(repoRoot, ".local", "outbox");
  const s3Dir = path.join(repoRoot, ".local", "s3");

  const dynamo = await tryConnectLocalDynamoDb({
    tableName: process.env.DYNAMODB_TABLE_NAME ?? "aidsentry-local",
    endpoint: process.env.DYNAMODB_ENDPOINT ?? "http://127.0.0.1:8000",
  });

  const db = dynamo ?? new InMemoryDb();
  const clock = new SystemClock();
  const localMailer = new LocalMailer(outboxDir, fromEmail);
  const userDirectory = new LocalUserDirectory(db);
  const orgService = new OrgService(db, localMailer, clock, appUrl, userDirectory);
  const leadService = new LeadService(db, localMailer, clock, appUrl, jwtSecret);
  const localAuthService = new LocalAuthService(db, clock, jwtSecret, orgService);
  const localAuth = new LocalAuthVerifier(jwtSecret);

  return {
    mode: "local",
    db,
    dbBackend: dynamo ? "dynamodb-local" : "memory",
    files: new LocalFileStore({
      rootDir: s3Dir,
      signingSecret: jwtSecret,
      publicBaseUrl: process.env.API_PUBLIC_URL ?? "http://127.0.0.1:4317",
    }),
    mailer: localMailer,
    auth: {
      // Local accounts are dev fixtures with no inbox round-trip; treat their email as verified.
      verifyAccessToken: async (token: string) => ({
        ...localAuthService.verifyAccessToken(token),
        emailVerified: true,
      }),
    },
    payments: new LocalPayments(),
    clock,
    scheduler: new LocalScheduler(),
    orgService,
    leadService,
    localAuthService,
    localAuth,
    localMailer,
    fromEmail,
    supportEmail,
    appUrl,
    signingSecret: jwtSecret,
    adminEmails: parseAdminEmails(),
  };
}
