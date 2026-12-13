import { handle } from "hono/aws-lambda";
import { AppError } from "@aidsentry/core";
import { createApp } from "./app.js";
import type { AppDeps } from "./deps.js";

/**
 * AWS Lambda entry. Wired with real AWS adapters at deploy time.
 * Local mode must never be enabled in the aws build.
 */
function assertAwsMode(): void {
  if (process.env.AIDSENTRY_MODE === "local") {
    throw new AppError(
      "INTERNAL",
      "AIDSENTRY_MODE=local is forbidden in the AWS Lambda build",
      500,
    );
  }
}

export function createLambdaHandler(deps: AppDeps) {
  assertAwsMode();
  if (deps.mode !== "aws") {
    throw new AppError("INTERNAL", "Lambda handler requires aws mode deps", 500);
  }
  const app = createApp(deps);
  return handle(app);
}

// Placeholder export for Phase 0 packaging; real deps injection lands in a later phase.
export const handler = async (): Promise<never> => {
  assertAwsMode();
  throw new AppError("NOT_IMPLEMENTED", "AWS deps wiring lands in a later phase", 501);
};
