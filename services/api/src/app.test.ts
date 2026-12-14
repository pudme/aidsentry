import { describe, expect, it } from "vitest";
import {
  InMemoryDb,
  LocalAuthVerifier,
  LocalFileStore,
  LocalMailer,
  LocalPayments,
  LocalScheduler,
  LocalUserDirectory,
  SystemClock,
} from "@aidsentry/adapters/local";
import { LocalAuthService, OrgService } from "@aidsentry/core";
import { createApp } from "./app.js";
import type { AppDeps } from "./deps.js";

function testDeps(mode: "local" | "aws" = "local"): AppDeps {
  const db = new InMemoryDb();
  const clock = new SystemClock();
  const localMailer = new LocalMailer("/tmp/aidsentry-test-outbox", "noreply@aidsentry.local");
  const userDirectory = new LocalUserDirectory(db);
  const orgService = new OrgService(db, localMailer, clock, "http://127.0.0.1:4318", userDirectory);
  const localAuthService = new LocalAuthService(db, clock, "test-secret", orgService);
  const localAuth = new LocalAuthVerifier("test-secret");
  return {
    mode,
    db,
    dbBackend: "memory",
    files: new LocalFileStore({
      rootDir: "/tmp/aidsentry-test-s3",
      signingSecret: "test-secret",
      publicBaseUrl: "http://127.0.0.1:4317",
    }),
    mailer: localMailer,
    auth: {
      verifyAccessToken: async (token: string) => localAuthService.verifyAccessToken(token),
    },
    payments: new LocalPayments(),
    clock,
    scheduler: new LocalScheduler(),
    orgService,
    localAuthService: mode === "local" ? localAuthService : undefined,
    localAuth: mode === "local" ? localAuth : undefined,
    localMailer: mode === "local" ? localMailer : undefined,
    fromEmail: "noreply@aidsentry.local",
    supportEmail: "support@aidsentry.local",
    appUrl: "http://127.0.0.1:4318",
  };
}

async function signupOwner(deps: AppDeps, email: string, orgName: string) {
  const app = createApp(deps);
  const signup = await app.request("/api/auth/signup", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      email,
      password: "Password123!ab",
      name: "Owner Person",
      orgName,
    }),
  });
  expect(signup.status).toBe(201);
  const body = (await signup.json()) as { setupToken: string; orgId: string; userId: string };
  await app.request("/api/auth/mfa/setup", {
    method: "POST",
    headers: { authorization: `Bearer ${body.setupToken}` },
  });
  const confirm = await app.request("/api/auth/mfa/confirm", {
    method: "POST",
    headers: {
      authorization: `Bearer ${body.setupToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ code: "123456" }),
  });
  const confirmed = (await confirm.json()) as { accessToken: string };
  return { app, accessToken: confirmed.accessToken, orgId: body.orgId, userId: body.userId };
}

describe("API health and local gates", () => {
  it("returns ok on GET /api/health", async () => {
    const app = createApp(testDeps());
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
  });

  it("blocks cross-site writes when Sec-Fetch-Site is cross-site", async () => {
    const app = createApp(testDeps());
    const res = await app.request("/api/dev/outbox/sample", {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect(res.status).toBe(403);
  });

  it("returns 404 for GET /api/dev/demo when not in local mode", async () => {
    const app = createApp(testDeps("aws"));
    const res = await app.request("/api/dev/demo");
    expect(res.status).toBe(404);
  });
});

describe("auth and tenant isolation", () => {
  it("returns 401 without a token", async () => {
    const app = createApp(testDeps());
    const res = await app.request("/api/me");
    expect(res.status).toBe(401);
  });

  it("returns 403 for tokens without orgId", async () => {
    const deps = testDeps();
    const app = createApp(deps);
    deps.auth = {
      verifyAccessToken: async () => ({
        userId: "user_no_org",
        email: "noorg@school.example",
      }),
    };
    const res = await app.request("/api/me", {
      headers: { authorization: "Bearer any-token" },
    });
    expect(res.status).toBe(403);
  });

  it("org A gets 404 on org B resources", async () => {
    const deps = testDeps();
    const a = await signupOwner(deps, "a@school.example", "School A");
    const b = await signupOwner(deps, "b@school.example", "School B");
    const res = await a.app.request(`/api/orgs/${b.orgId}`, {
      headers: { authorization: `Bearer ${a.accessToken}` },
    });
    expect(res.status).toBe(404);
  });

  it("contributor cannot invite", async () => {
    const deps = testDeps();
    const owner = await signupOwner(deps, "owner@school.example", "Invite School");
    await deps.orgService.inviteUser(
      {
        userId: owner.userId,
        orgId: owner.orgId,
        role: "owner",
        email: "owner@school.example",
      },
      { email: "contrib@school.example", name: "Contrib", role: "contributor" },
    );
    // Create contributor auth profile + token directly
    const contribId = "user_contrib_test";
    await deps.db.put({
      item: {
        PK: `ORG#${owner.orgId}`,
        SK: `USER#${contribId}`,
        GSI1PK: "EMAIL#contrib@school.example",
        GSI1SK: contribId,
        entityType: "User",
        userId: contribId,
        email: "contrib@school.example",
        name: "Contrib",
        orgId: owner.orgId,
        role: "contributor",
        createdAt: deps.clock.isoNow(),
      },
    });
    const authService = deps.localAuthService;
    expect(authService).toBeTruthy();
    if (!authService) throw new Error("expected localAuthService");
    const token = authService.issueAccessToken({
      userId: contribId,
      orgId: owner.orgId,
      role: "contributor",
      email: "contrib@school.example",
    });
    const res = await owner.app.request("/api/org/users", {
      method: "POST",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: "new@school.example",
        name: "New",
        role: "auditor",
      }),
    });
    expect(res.status).toBe(403);
  });

  it("auditor cannot write", async () => {
    const deps = testDeps();
    const owner = await signupOwner(deps, "owner2@school.example", "Audit School");
    const auditorId = "user_auditor_test";
    await deps.db.put({
      item: {
        PK: `ORG#${owner.orgId}`,
        SK: `USER#${auditorId}`,
        GSI1PK: "EMAIL#auditor@school.example",
        GSI1SK: auditorId,
        entityType: "User",
        userId: auditorId,
        email: "auditor@school.example",
        name: "Auditor",
        orgId: owner.orgId,
        role: "auditor",
        createdAt: deps.clock.isoNow(),
      },
    });
    const authService = deps.localAuthService;
    expect(authService).toBeTruthy();
    if (!authService) throw new Error("expected localAuthService");
    const token = authService.issueAccessToken({
      userId: auditorId,
      orgId: owner.orgId,
      role: "auditor",
      email: "auditor@school.example",
    });
    const res = await owner.app.request("/api/org", {
      method: "PATCH",
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({ name: "Hacked" }),
    });
    expect(res.status).toBe(403);
  });

  it("owner invite writes email to outbox", async () => {
    const deps = testDeps();
    const owner = await signupOwner(deps, "owner3@school.example", "Mail School");
    const res = await owner.app.request("/api/org/users", {
      method: "POST",
      headers: {
        authorization: `Bearer ${owner.accessToken}`,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        email: "invited@school.example",
        name: "Invited User",
        role: "admin",
      }),
    });
    expect(res.status).toBe(201);
    const mailer = deps.localMailer;
    expect(mailer).toBeTruthy();
    if (!mailer) throw new Error("expected localMailer");
    const emails = await mailer.list();
    expect(emails.some((e) => e.to === "invited@school.example")).toBe(true);
  });

  it("bootstrap twice with a stale token (no orgId claim) yields one org", async () => {
    const deps = testDeps();
    const app = createApp(deps);
    const userId = "user_stale_bootstrap";
    deps.auth = {
      verifyAccessToken: async () => ({
        userId,
        email: "stale@school.test",
      }),
    };

    const first = await app.request("/api/org/bootstrap", {
      method: "POST",
      headers: {
        authorization: "Bearer stale-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({ orgName: "Stale School", name: "Stale Owner" }),
    });
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as { org: { orgId: string } };

    const second = await app.request("/api/org/bootstrap", {
      method: "POST",
      headers: {
        authorization: "Bearer stale-token",
        "content-type": "application/json",
      },
      body: JSON.stringify({ orgName: "Different School", name: "Other Name" }),
    });
    expect(second.status).toBe(200);
    const secondBody = (await second.json()) as {
      org: { orgId: string };
      alreadyProvisioned: boolean;
    };
    expect(secondBody.alreadyProvisioned).toBe(true);
    expect(secondBody.org.orgId).toBe(firstBody.org.orgId);

    const membership = await deps.orgService.findMembershipByUserId(userId);
    expect(membership?.org.orgId).toBe(firstBody.org.orgId);
  });
});
