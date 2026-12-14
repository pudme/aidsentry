import { Hono } from "hono";
import { AppError, isAppError, type AuthClaims, type VerifiedIdentity } from "@aidsentry/core";
import { ZodError } from "zod";
import type { AppDeps } from "./deps.js";
import { SECURITY_HEADERS } from "./security-headers.js";
import { adminRoutes } from "./routes/admin.js";
import { authRoutes } from "./routes/auth.js";
import { orgRoutes } from "./routes/org.js";
import { publicRoutes } from "./routes/public.js";

export type ApiEnv = {
  Variables: {
    deps: AppDeps;
    identity?: VerifiedIdentity;
    claims?: AuthClaims;
  };
};

export function createApp(deps: AppDeps): Hono<ApiEnv> {
  const app = new Hono<ApiEnv>();

  app.use("*", async (c, next) => {
    c.set("deps", deps);
    for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
      c.header(key, value);
    }
    // CloudFront's /api/* cache policy honours origin Cache-Control; API responses are never shared.
    c.header("Cache-Control", "no-store");

    if (c.req.method !== "GET" && c.req.method !== "HEAD" && c.req.method !== "OPTIONS") {
      const site = c.req.header("sec-fetch-site");
      if (site !== undefined && site !== "same-origin" && site !== "none") {
        return c.json({ error: { code: "FORBIDDEN", message: "Cross-site write blocked" } }, 403);
      }
    }

    const contentLength = c.req.header("content-length");
    if (contentLength && Number(contentLength) > 256 * 1024) {
      return c.json({ error: { code: "VALIDATION", message: "Request body too large" } }, 413);
    }

    await next();
  });

  app.get("/api/health", (c) => {
    return c.json({
      ok: true,
      service: "aidsentry-api",
      mode: deps.mode,
      dbBackend: deps.dbBackend,
      time: deps.clock.isoNow(),
    });
  });

  app.get("/api/dev/demo", async (c) => {
    if (deps.mode !== "local") {
      return c.json({ error: { code: "NOT_FOUND", message: "Not found" } }, 404);
    }

    const orgIds = ["org_riverside", "org_prairie"];
    const orgs = [];
    const users = [];
    for (const orgId of orgIds) {
      const meta = await deps.db.get(`ORG#${orgId}`, "META");
      if (meta) {
        orgs.push({
          orgId,
          name: String(meta.name ?? orgId),
        });
      }
      const members = await deps.db.query({ pk: `ORG#${orgId}`, skBeginsWith: "USER#" });
      for (const item of members.items) {
        users.push({
          userId: String(item.userId ?? ""),
          email: String(item.email ?? ""),
          orgId: String(item.orgId ?? orgId),
          role: String(item.role ?? ""),
          name: String(item.name ?? ""),
        });
      }
    }

    return c.json({ dbBackend: deps.dbBackend, orgs, users });
  });

  app.get("/api/dev/outbox", async (c) => {
    if (deps.mode !== "local" || !deps.localMailer) {
      return c.json({ error: { code: "NOT_FOUND", message: "Not found" } }, 404);
    }
    const emails = await deps.localMailer.list();
    return c.json({ emails });
  });

  app.post("/api/dev/outbox/sample", async (c) => {
    if (deps.mode !== "local" || !deps.localMailer) {
      return c.json({ error: { code: "NOT_FOUND", message: "Not found" } }, 404);
    }
    const result = await deps.localMailer.send({
      to: "owner@riverside-cosmetology.example",
      subject: "AidSentry local outbox sample",
      text: "This is a local-mode sample email written to .local/outbox/.",
    });
    return c.json({ ok: true, messageId: result.messageId });
  });

  app.route("/", authRoutes());
  app.route("/", orgRoutes());
  app.route("/", publicRoutes());
  app.route("/", adminRoutes());

  app.notFound((c) => c.json({ error: { code: "NOT_FOUND", message: "Not found" } }, 404));

  app.onError((error, c) => {
    if (error instanceof ZodError) {
      return c.json(
        new AppError("VALIDATION", "Invalid request", 400, error.flatten()).toClientJSON(),
        400,
      );
    }
    if (isAppError(error)) {
      const status = error.status as 400 | 401 | 403 | 404 | 409 | 429 | 500;
      return c.json(error.toClientJSON(), status);
    }
    console.error("Unhandled error", error instanceof Error ? error.message : "unknown");
    return c.json(new AppError("INTERNAL", "Something went wrong", 500).toClientJSON(), 500);
  });

  return app;
}
