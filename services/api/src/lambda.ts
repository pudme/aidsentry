import { handle } from "hono/aws-lambda";
import { AppError } from "@aidsentry/core";
import { createApp } from "./app.js";
import { awsRequestContext, createAwsDeps } from "./aws-deps.js";
import type { AppDeps } from "./deps.js";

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

let cachedHandler: Promise<ReturnType<typeof createLambdaHandler>> | undefined;

function getHandler() {
  if (!cachedHandler) {
    cachedHandler = createAwsDeps().then((deps) => createLambdaHandler(deps));
  }
  return cachedHandler;
}

interface HttpApiJwtEvent {
  requestContext?: {
    authorizer?: {
      jwt?: {
        claims?: Record<string, string>;
      };
    };
  };
}

function authorizerClaimsFromEvent(event: HttpApiJwtEvent): Record<string, string> | undefined {
  return event.requestContext?.authorizer?.jwt?.claims;
}

export const handler = async (event: HttpApiJwtEvent, context: unknown) => {
  assertAwsMode();
  const h = await getHandler();
  return awsRequestContext.run({ authorizerClaims: authorizerClaimsFromEvent(event) }, () =>
    // hono/aws-lambda accepts API Gateway HTTP API events; cast at the boundary.
    h(event as never, context as never),
  );
};
