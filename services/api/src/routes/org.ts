import { Hono } from "hono";
import { z } from "zod";
import { AppError, RoleSchema, type AuthClaims } from "@aidsentry/core";
import type { ApiEnv } from "../app.js";
import { requireAuth } from "../middleware.js";

const PatchOrgSchema = z
  .object({
    name: z.string().min(1).max(200).optional(),
    opeid: z.string().max(20).optional(),
    states: z.array(z.string().length(2)).optional(),
    campusCount: z.number().int().positive().optional(),
    enrollment: z.number().int().nonnegative().optional(),
    customerBand: z.enum(["under_5000", "5000_or_more"]).optional(),
  })
  .strict();

const InviteSchema = z
  .object({
    email: z.string().email().max(320),
    name: z.string().min(1).max(200),
    role: z.enum(["admin", "contributor", "auditor"]),
  })
  .strict();

const RoleChangeSchema = z
  .object({
    role: z.enum(["admin", "contributor", "auditor"]),
  })
  .strict();

function claimsOf(c: { get: (key: "claims") => AuthClaims | undefined }): AuthClaims {
  const claims = c.get("claims");
  if (!claims) {
    throw new AppError("UNAUTHORIZED", "Authentication required", 401);
  }
  return claims;
}

export function orgRoutes(): Hono<ApiEnv> {
  const app = new Hono<ApiEnv>();

  app.use("/api/me", requireAuth);
  app.use("/api/org", requireAuth);
  app.use("/api/org/*", requireAuth);
  app.use("/api/orgs/*", requireAuth);

  app.get("/api/me", async (c) => {
    const deps = c.get("deps");
    const claims = claimsOf(c);
    const user = await deps.orgService.getUser(claims, claims.userId);
    const org = await deps.orgService.getOrg(claims, claims.orgId);
    return c.json({ user, org, claims });
  });

  app.get("/api/org", async (c) => {
    const deps = c.get("deps");
    const claims = claimsOf(c);
    const org = await deps.orgService.getOrg(claims, claims.orgId);
    return c.json({ org });
  });

  app.patch("/api/org", async (c) => {
    const deps = c.get("deps");
    const claims = claimsOf(c);
    const patch = PatchOrgSchema.parse(await c.req.json());
    const org = await deps.orgService.updateOrg(claims, claims.orgId, patch);
    return c.json({ org });
  });

  app.get("/api/org/users", async (c) => {
    const deps = c.get("deps");
    const claims = claimsOf(c);
    const users = await deps.orgService.listUsers(claims);
    return c.json({ users });
  });

  app.post("/api/org/users", async (c) => {
    const deps = c.get("deps");
    const claims = claimsOf(c);
    const body = InviteSchema.parse(await c.req.json());
    RoleSchema.parse(body.role);
    const result = await deps.orgService.inviteUser(claims, body);
    return c.json(result, 201);
  });

  app.patch("/api/org/users/:userId", async (c) => {
    const deps = c.get("deps");
    const claims = claimsOf(c);
    const body = RoleChangeSchema.parse(await c.req.json());
    const user = await deps.orgService.updateUserRole(claims, c.req.param("userId"), body.role);
    return c.json({ user });
  });

  app.delete("/api/org/users/:userId", async (c) => {
    const deps = c.get("deps");
    const claims = claimsOf(c);
    await deps.orgService.removeUser(claims, c.req.param("userId"));
    return c.json({ ok: true });
  });

  app.get("/api/orgs/:orgId", async (c) => {
    const deps = c.get("deps");
    const claims = claimsOf(c);
    const org = await deps.orgService.getOrg(claims, c.req.param("orgId"));
    return c.json({ org });
  });

  return app;
}
