import { AsyncLocalStorage } from "node:async_hooks";
import {
  ApiGatewayJwtClaimsVerifier,
  AwsCognitoAuthVerifier,
  AwsDynamoDb,
  AwsEventBridgeScheduler,
  AwsS3FileStore,
  AwsSesMailer,
  AwsStripePayments,
  AwsSystemClock,
  AwsUserDirectory,
  loadColdStartConfig,
} from "@aidsentry/adapters/aws";
import { LeadService, OrgService } from "@aidsentry/core";
import type { AppDeps } from "./deps.js";

export interface AwsLambdaRequestContext {
  authorizerClaims?: Record<string, string>;
}

export const awsRequestContext = new AsyncLocalStorage<AwsLambdaRequestContext>();

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required env var ${name}`);
  }
  return value;
}

function parseAdminEmails(): string[] {
  const raw = process.env.ADMIN_EMAILS ?? "";
  return raw
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

let cachedDeps: Promise<AppDeps> | undefined;

/**
 * Builds AWS AppDeps once per cold start (SSM read cached inside loadColdStartConfig).
 * Throws if FROM_EMAIL / SUPPORT_EMAIL / appUrl SSM params are missing or "unset".
 */
export function createAwsDeps(): Promise<AppDeps> {
  if (!cachedDeps) {
    cachedDeps = buildAwsDeps();
  }
  return cachedDeps;
}

async function buildAwsDeps(): Promise<AppDeps> {
  if ((process.env.AIDSENTRY_MODE ?? "aws") === "local") {
    throw new Error("createAwsDeps cannot run with AIDSENTRY_MODE=local");
  }

  const region = process.env.AWS_REGION ?? process.env.CDK_DEFAULT_REGION ?? "us-east-1";
  const tableName = requireEnv("TABLE_NAME");
  const userPoolId = requireEnv("USER_POOL_ID");
  const userPoolClientId = requireEnv("USER_POOL_CLIENT_ID");
  const evidenceBucket = requireEnv("EVIDENCE_BUCKET");
  const appUrlParam = requireEnv("APP_URL_PARAM");
  const fromEmailParam = requireEnv("FROM_EMAIL_PARAM");
  const supportEmailParam = requireEnv("SUPPORT_EMAIL_PARAM");
  const unsubscribeSigningSecretParam = requireEnv("UNSUBSCRIBE_SIGNING_SECRET_PARAM");

  const cold = await loadColdStartConfig({
    appUrlParam,
    fromEmailParam,
    supportEmailParam,
    unsubscribeSigningSecretParam,
    region,
  });

  const db = new AwsDynamoDb({ tableName, region });
  const clock = new AwsSystemClock();
  const mailer = new AwsSesMailer({ defaultFrom: cold.fromEmail, region });
  const userDirectory = new AwsUserDirectory({ userPoolId, region });
  const orgService = new OrgService(db, mailer, clock, cold.appUrl, userDirectory);
  const signingSecret = cold.unsubscribeSigningSecret;
  if (!signingSecret) {
    throw new Error("SSM unsubscribe signing secret is required for the API Lambda");
  }
  const leadService = new LeadService(db, mailer, clock, cold.appUrl, signingSecret);

  const cognitoVerifier = new AwsCognitoAuthVerifier({
    userPoolId,
    clientId: userPoolClientId,
    region,
  });

  const auth = new ApiGatewayJwtClaimsVerifier(cognitoVerifier, () => {
    return awsRequestContext.getStore()?.authorizerClaims;
  });

  return {
    mode: "aws",
    db,
    dbBackend: "dynamodb",
    files: new AwsS3FileStore({
      bucket: evidenceBucket,
      region,
    }),
    mailer,
    auth,
    payments: new AwsStripePayments({
      secretKey: process.env.STRIPE_SECRET_KEY ?? "sk_test_placeholder",
      webhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "whsec_placeholder",
    }),
    clock,
    scheduler: new AwsEventBridgeScheduler({
      region,
      targetArn:
        process.env.SCHEDULER_TARGET_ARN ??
        "arn:aws:lambda:us-east-1:000000000000:function:placeholder",
      roleArn: process.env.SCHEDULER_ROLE_ARN ?? "arn:aws:iam::000000000000:role/placeholder",
    }),
    orgService,
    leadService,
    fromEmail: cold.fromEmail,
    supportEmail: cold.supportEmail,
    appUrl: cold.appUrl,
    signingSecret,
    adminEmails: parseAdminEmails(),
  };
}
