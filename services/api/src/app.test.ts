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
import { ApiGatewayJwtClaimsVerifier } from "@aidsentry/adapters/aws";
import { LeadService, LocalAuthService, OrgService, QUIZ_QUESTIONS } from "@aidsentry/core";
import { createApp } from "./app.js";
import type { AppDeps } from "./deps.js";

function testDeps(mode: "local" | "aws" = "local"): AppDeps {
  const db = new InMemoryDb();
  const clock = new SystemClock();
  const localMailer = new LocalMailer("/tmp/aidsentry-test-outbox", "noreply@aidsentry.local");
  const userDirectory = new LocalUserDirectory(db);
  const orgService = new OrgService(db, localMailer, clock, "http://127.0.0.1:4318", userDirectory);
  const leadService = new LeadService(
    db,
    localMailer,
    clock,
    "http://127.0.0.1:4318",
    "test-secret",
  );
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
      verifyAccessToken: async (token: string) => ({
        ...localAuthService.verifyAccessToken(token),
        emailVerified: true,
      }),
    },
    payments: new LocalPayments(),
    clock,
    scheduler: new LocalScheduler(),
    orgService,
    leadService,
    localAuthService: mode === "local" ? localAuthService : undefined,
    localAuth: mode === "local" ? localAuth : undefined,
    localMailer: mode === "local" ? localMailer : undefined,
    fromEmail: "noreply@aidsentry.local",
    supportEmail: "support@aidsentry.local",
    appUrl: "http://127.0.0.1:4318",
    signingSecret: "test-secret",
    adminEmails: ["owner@riverside-cosmetology.example"],
  };
}

/** What @hono/node-server passes as `c.env`. */
function socketEnv(remoteAddress: string) {
  return { incoming: { socket: { remoteAddress } } };
}

/** What hono/aws-lambda passes as `c.env`. */
function lambdaEnv(sourceIp: string) {
  return { event: { requestContext: { http: { sourceIp } } } };
}

function quizAnswersAll(value: "yes" | "no" | "not_sure" = "no") {
  return QUIZ_QUESTIONS.map((q) => ({ questionId: q.id, value }));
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

  it("bootstrap returns 409 when email belongs to another userId", async () => {
    const deps = testDeps();
    const app = createApp(deps);
    await deps.orgService.bootstrapOrgForUser({
      userId: "user_existing",
      email: "taken@school.test",
      name: "Existing",
      orgName: "Existing School",
    });
    deps.auth = {
      verifyAccessToken: async () => ({
        userId: "user_new",
        email: "taken@school.test",
      }),
    };
    const res = await app.request("/api/org/bootstrap", {
      method: "POST",
      headers: {
        authorization: "Bearer t",
        "content-type": "application/json",
      },
      body: JSON.stringify({ orgName: "New School", name: "New Owner" }),
    });
    expect(res.status).toBe(409);
  });
});

describe("public quiz", () => {
  it("scores a quiz and emails a gap report with unsubscribe link", async () => {
    const deps = testDeps();
    const app = createApp(deps);
    const res = await app.request("/api/public/quiz", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.10" },
      body: JSON.stringify({
        answers: quizAnswersAll("no"),
        email: "lead@school.test",
        school: "Lead Test School",
        consent: true,
        formOpenedAt: Date.now() - 10_000,
        companyWebsite: "",
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { emailed: boolean; score: number };
    expect(body.emailed).toBe(true);
    expect(body.score).toBe(0);
    const mailer = deps.localMailer;
    expect(mailer).toBeTruthy();
    if (!mailer) throw new Error("expected localMailer");
    const emails = await mailer.list();
    const report = emails.find((e) => e.to === "lead@school.test");
    expect(report?.text).toContain("Unsubscribe");
    expect(report?.text).toMatch(/\/unsubscribe\?token=/);
  });

  it("silently drops honeypot submissions", async () => {
    const deps = testDeps();
    const app = createApp(deps);
    const res = await app.request("/api/public/quiz", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.11" },
      body: JSON.stringify({
        answers: quizAnswersAll("yes"),
        formOpenedAt: Date.now() - 10_000,
        companyWebsite: "https://bot.example",
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ignored?: boolean };
    expect(body.ignored).toBe(true);
  });

  it("returns 429 on the 11th submit within a minute from one socket address", async () => {
    const deps = testDeps();
    const app = createApp(deps);
    const payload = {
      answers: quizAnswersAll("yes"),
      formOpenedAt: Date.now() - 10_000,
      companyWebsite: "",
    };
    for (let i = 0; i < 10; i += 1) {
      const res = await app.request(
        "/api/public/quiz",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        },
        socketEnv("198.51.100.20"),
      );
      expect(res.status).toBe(200);
    }
    const limited = await app.request(
      "/api/public/quiz",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      },
      socketEnv("198.51.100.20"),
    );
    expect(limited.status).toBe(429);
  });

  it("spoofed X-Forwarded-For / X-Real-IP do not bypass the 429 (local socket)", async () => {
    const deps = testDeps();
    const app = createApp(deps);
    const payload = {
      answers: quizAnswersAll("yes"),
      formOpenedAt: Date.now() - 10_000,
      companyWebsite: "",
    };
    const statuses: number[] = [];
    for (let i = 0; i < 12; i += 1) {
      const res = await app.request(
        "/api/public/quiz",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-forwarded-for": `203.0.113.${i}, 10.0.0.1`,
            "x-real-ip": `192.0.2.${i}`,
          },
          body: JSON.stringify(payload),
        },
        socketEnv("198.51.100.30"),
      );
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true);
    expect(statuses.slice(10)).toEqual([429, 429]);
  });

  it("spoofed X-Forwarded-For does not bypass the 429 (aws: CloudFront-Viewer-Address)", async () => {
    const deps = testDeps("aws");
    const app = createApp(deps);
    const payload = {
      answers: quizAnswersAll("yes"),
      formOpenedAt: Date.now() - 10_000,
      companyWebsite: "",
    };
    const statuses: number[] = [];
    for (let i = 0; i < 11; i += 1) {
      const res = await app.request(
        "/api/public/quiz",
        {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "cloudfront-viewer-address": "2001:db8::7:51234",
            "x-forwarded-for": `203.0.113.${i}`,
          },
          body: JSON.stringify(payload),
        },
        lambdaEnv("130.176.0.1"),
      );
      statuses.push(res.status);
    }
    expect(statuses.at(-1)).toBe(429);
  });

  it("sends at most 3 report emails per recipient per 24h and silently skips the 4th", async () => {
    const deps = testDeps();
    const app = createApp(deps);
    const email = `capped-${Date.now()}-${Math.random().toString(36).slice(2)}@school.test`;
    for (let i = 0; i < 4; i += 1) {
      const res = await app.request(
        "/api/public/quiz",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            answers: quizAnswersAll("no"),
            email,
            school: "Capped School",
            consent: true,
            formOpenedAt: Date.now() - 10_000,
          }),
        },
        // Distinct IPs so the per-IP limit is not what stops the 4th email.
        socketEnv(`198.51.100.${40 + i}`),
      );
      expect(res.status).toBe(200);
      const body = (await res.json()) as { emailed: boolean };
      expect(body.emailed).toBe(true);
    }
    const mailer = deps.localMailer;
    if (!mailer) throw new Error("expected localMailer");
    const sent = (await mailer.list()).filter((e) => e.to === email);
    expect(sent).toHaveLength(3);
    const leads = await deps.leadService.listLeads();
    expect(leads.filter((l) => l.email === email)).toHaveLength(4);
  });
});

describe("unsubscribe", () => {
  async function reportToken(deps: AppDeps, email: string): Promise<string> {
    await deps.leadService.createLeadAndSendReport({
      email,
      school: "Unsub School",
      consent: true,
      answers: quizAnswersAll("no"),
    });
    const mailer = deps.localMailer;
    if (!mailer) throw new Error("expected localMailer");
    const report = (await mailer.list()).find((e) => e.to === email);
    expect(report?.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
    expect(report?.headers?.["List-Unsubscribe"]).toMatch(
      /^<http:\/\/127\.0\.0\.1:4318\/api\/public\/unsubscribe\?token=[^>]+>$/,
    );
    const match = report?.text.match(/\/unsubscribe\?token=([^\s]+)/);
    expect(report?.text).toMatch(/http:\/\/127\.0\.0\.1:4318\/unsubscribe\?token=/);
    if (!match?.[1]) throw new Error("no unsubscribe link");
    return decodeURIComponent(match[1]);
  }

  it("GET shows a confirm form and does not unsubscribe", async () => {
    const deps = testDeps();
    const app = createApp(deps);
    const email = `unsub-get-${Date.now()}@school.test`;
    const token = await reportToken(deps, email);
    const res = await app.request(`/api/public/unsubscribe?token=${encodeURIComponent(token)}`);
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<form method="post"');
    expect(html).toContain("Confirm unsubscribe");
    const lead = (await deps.leadService.listLeads()).find((l) => l.email === email);
    expect(lead?.unsubscribedAt).toBeUndefined();
  });

  it("POST with JSON token unsubscribes", async () => {
    const deps = testDeps();
    const app = createApp(deps);
    const email = `unsub-post-${Date.now()}@school.test`;
    const token = await reportToken(deps, email);
    const res = await app.request("/api/public/unsubscribe", {
      method: "POST",
      headers: { "content-type": "application/json", "sec-fetch-site": "same-origin" },
      body: JSON.stringify({ token }),
    });
    expect(res.status).toBe(200);
    const lead = (await deps.leadService.listLeads()).find((l) => l.email === email);
    expect(lead?.unsubscribedAt).toBeTruthy();
  });

  it("RFC 8058 one-click POST (token in query, form body) unsubscribes", async () => {
    const deps = testDeps();
    const app = createApp(deps);
    const email = `unsub-oneclick-${Date.now()}@school.test`;
    const token = await reportToken(deps, email);
    const res = await app.request(`/api/public/unsubscribe?token=${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: "List-Unsubscribe=One-Click",
    });
    expect(res.status).toBe(200);
    const lead = (await deps.leadService.listLeads()).find((l) => l.email === email);
    expect(lead?.unsubscribedAt).toBeTruthy();
  });

  it("POST rejects a tampered token", async () => {
    const app = createApp(testDeps());
    const res = await app.request("/api/public/unsubscribe", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ token: "bad.token-value" }),
    });
    expect(res.status).toBe(400);
  });
});

describe("admin leads allowlist", () => {
  function adminDeps(claims: Record<string, string>): AppDeps {
    const deps = testDeps("aws");
    deps.auth = new ApiGatewayJwtClaimsVerifier(
      {
        verifyAccessToken: async () => {
          throw new Error("fallback not expected");
        },
      },
      () => claims,
    );
    return deps;
  }

  const adminClaims = {
    sub: "user_admin",
    orgId: "org_admin",
    role: "owner",
    email: "owner@riverside-cosmetology.example",
  };

  it("allowlisted admin with a verified email (access token) gets the leads", async () => {
    const app = createApp(adminDeps({ ...adminClaims, token_use: "access" }));
    const res = await app.request("/api/admin/leads", {
      headers: { authorization: "Bearer t" },
    });
    expect(res.status).toBe(200);
  });

  it("allowlisted admin token without a verified email gets 403", async () => {
    const app = createApp(adminDeps({ ...adminClaims, token_use: "id", email_verified: "false" }));
    const res = await app.request("/api/admin/leads", {
      headers: { authorization: "Bearer t" },
    });
    expect(res.status).toBe(403);
  });

  it("token with no email claim is rejected with 401, not given a placeholder", async () => {
    const { email: _email, ...noEmail } = adminClaims;
    const app = createApp(adminDeps({ ...noEmail, token_use: "access" }));
    const res = await app.request("/api/admin/leads", {
      headers: { authorization: "Bearer t" },
    });
    expect(res.status).toBe(401);
  });
});
