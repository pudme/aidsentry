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
} from "@aidsentry/adapters/aws";
import { OrgService } from "@aidsentry/core";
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

export function createAwsDeps(): AppDeps {
  if ((process.env.AIDSENTRY_MODE ?? "aws") === "local") {
    throw new Error("createAwsDeps cannot run with AIDSENTRY_MODE=local");
  }

  const region = process.env.AWS_REGION ?? process.env.CDK_DEFAULT_REGION ?? "us-east-1";
  const tableName = requireEnv("TABLE_NAME");
  const userPoolId = requireEnv("USER_POOL_ID");
  const userPoolClientId = requireEnv("USER_POOL_CLIENT_ID");
  const evidenceBucket = requireEnv("EVIDENCE_BUCKET");
  const fromEmail = process.env.FROM_EMAIL ?? "noreply@example.com";
  const supportEmail = process.env.SUPPORT_EMAIL ?? "support@example.com";
  const appUrl = process.env.APP_URL ?? "https://example.com";

  const db = new AwsDynamoDb({ tableName, region });
  const clock = new AwsSystemClock();
  const mailer = new AwsSesMailer({ defaultFrom: fromEmail, region });
  const userDirectory = new AwsUserDirectory({ userPoolId, region });
  const orgService = new OrgService(db, mailer, clock, appUrl, userDirectory);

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
    fromEmail,
    supportEmail,
    appUrl,
  };
}
