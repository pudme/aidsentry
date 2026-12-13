import { Hono } from "hono";
import { z } from "zod";
import { AppError } from "@aidsentry/core";
import type { ApiEnv } from "../app.js";

const SignUpSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(12).max(200),
  name: z.string().min(1).max(200),
  orgName: z.string().min(1).max(200),
});

const SignInSchema = z.object({
  email: z.string().email().max(320),
  password: z.string().min(1).max(200),
});

const MfaCodeSchema = z.object({
  code: z.string().regex(/^\d{6}$/),
});

const ForgotSchema = z.object({
  email: z.string().email().max(320),
});

const ConfirmForgotSchema = z.object({
  email: z.string().email().max(320),
  code: z.string().min(4).max(12),
  newPassword: z.string().min(12).max(200),
});

export function authRoutes(): Hono<ApiEnv> {
  const app = new Hono<ApiEnv>();

  app.post("/api/auth/signup", async (c) => {
    const deps = c.get("deps");
    if (deps.mode !== "local" || !deps.localAuthService) {
      throw new AppError("NOT_FOUND", "Not found", 404);
    }
    const body = SignUpSchema.parse(await c.req.json());
    const result = await deps.localAuthService.signUp(body);
    return c.json(result, 201);
  });

  app.post("/api/auth/signin", async (c) => {
    const deps = c.get("deps");
    if (deps.mode !== "local" || !deps.localAuthService) {
      throw new AppError("NOT_FOUND", "Not found", 404);
    }
    const body = SignInSchema.parse(await c.req.json());
    const result = await deps.localAuthService.signIn(body);
    return c.json(result);
  });

  app.post("/api/auth/mfa/setup", async (c) => {
    const deps = c.get("deps");
    if (deps.mode !== "local" || !deps.localAuthService) {
      throw new AppError("NOT_FOUND", "Not found", 404);
    }
    const header = c.req.header("authorization");
    if (!header?.startsWith("Bearer ")) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401);
    }
    const result = await deps.localAuthService.setupMfa(header.slice(7).trim());
    return c.json(result);
  });

  app.post("/api/auth/mfa/confirm", async (c) => {
    const deps = c.get("deps");
    if (deps.mode !== "local" || !deps.localAuthService) {
      throw new AppError("NOT_FOUND", "Not found", 404);
    }
    const header = c.req.header("authorization");
    if (!header?.startsWith("Bearer ")) {
      throw new AppError("UNAUTHORIZED", "Authentication required", 401);
    }
    const body = MfaCodeSchema.parse(await c.req.json());
    const result = await deps.localAuthService.confirmMfa(header.slice(7).trim(), body.code);
    return c.json(result);
  });

  app.post("/api/auth/forgot-password", async (c) => {
    const deps = c.get("deps");
    if (deps.mode !== "local" || !deps.localAuthService) {
      throw new AppError("NOT_FOUND", "Not found", 404);
    }
    const body = ForgotSchema.parse(await c.req.json());
    await deps.localAuthService.forgotPassword(body.email, async (msg) => {
      await deps.mailer.send(msg);
    });
    return c.json({ ok: true });
  });

  app.post("/api/auth/forgot-password/confirm", async (c) => {
    const deps = c.get("deps");
    if (deps.mode !== "local" || !deps.localAuthService) {
      throw new AppError("NOT_FOUND", "Not found", 404);
    }
    const body = ConfirmForgotSchema.parse(await c.req.json());
    await deps.localAuthService.confirmForgotPassword(body);
    return c.json({ ok: true });
  });

  return app;
}
