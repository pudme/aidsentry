import { createMiddleware } from "hono/factory";
import {
  AppError,
  AuthClaimsSchema,
  type AuthClaims,
  type VerifiedIdentity,
} from "@aidsentry/core";
import type { ApiEnv } from "./app.js";

export type AuthEnv = ApiEnv & {
  Variables: ApiEnv["Variables"] & {
    identity: VerifiedIdentity;
    claims: AuthClaims;
  };
};

export const requireAuth = createMiddleware<AuthEnv>(async (c, next) => {
  const deps = c.get("deps");
  const header = c.req.header("authorization");
  if (!header?.startsWith("Bearer ")) {
    throw new AppError("UNAUTHORIZED", "Authentication required", 401);
  }
  const token = header.slice("Bearer ".length).trim();
  if (!token) {
    throw new AppError("UNAUTHORIZED", "Authentication required", 401);
  }
  const identity = await deps.auth.verifyAccessToken(token);
  c.set("identity", identity);
  await next();
});

export const requireOrg = createMiddleware<AuthEnv>(async (c, next) => {
  const identity = c.get("identity");
  if (!identity?.orgId || !identity.role) {
    throw new AppError(
      "FORBIDDEN",
      "Organization membership required. Complete signup bootstrap first.",
      403,
    );
  }
  const claims = AuthClaimsSchema.parse({
    userId: identity.userId,
    email: identity.email,
    orgId: identity.orgId,
    role: identity.role,
  });
  c.set("claims", claims);
  await next();
});

export function claimsOf(c: { get: (key: "claims") => AuthClaims | undefined }): AuthClaims {
  const claims = c.get("claims");
  if (!claims) {
    throw new AppError("UNAUTHORIZED", "Authentication required", 401);
  }
  return claims;
}

export function identityOf(c: {
  get: (key: "identity") => VerifiedIdentity | undefined;
}): VerifiedIdentity {
  const identity = c.get("identity");
  if (!identity) {
    throw new AppError("UNAUTHORIZED", "Authentication required", 401);
  }
  return identity;
}
