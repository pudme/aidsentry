import { createMiddleware } from "hono/factory";
import { AppError, type AuthClaims } from "@aidsentry/core";
import type { ApiEnv } from "./app.js";

export type AuthEnv = ApiEnv & {
  Variables: ApiEnv["Variables"] & {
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
  const claims = await deps.auth.verifyAccessToken(token);
  c.set("claims", claims);
  await next();
});
