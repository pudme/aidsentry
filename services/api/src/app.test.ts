import { describe, expect, it } from "vitest";
import {
  InMemoryDb,
  LocalAuthVerifier,
  LocalFileStore,
  LocalMailer,
  LocalPayments,
  LocalScheduler,
  SystemClock,
} from "@aidsentry/adapters/local";
import { createApp } from "./app.js";
import type { AppDeps } from "./deps.js";

function testDeps(): AppDeps {
  const localAuth = new LocalAuthVerifier("test-secret");
  const localMailer = new LocalMailer("/tmp/aidsentry-test-outbox", "noreply@example.com");
  return {
    mode: "local",
    db: new InMemoryDb(),
    dbBackend: "memory",
    files: new LocalFileStore({
      rootDir: "/tmp/aidsentry-test-s3",
      signingSecret: "test-secret",
      publicBaseUrl: "http://127.0.0.1:4317",
    }),
    mailer: localMailer,
    auth: localAuth,
    payments: new LocalPayments(),
    clock: new SystemClock(),
    scheduler: new LocalScheduler(),
    localAuth,
    localMailer,
    fromEmail: "noreply@example.com",
    supportEmail: "support@example.com",
    appUrl: "http://127.0.0.1:4318",
  };
}

describe("API health", () => {
  it("returns ok on GET /api/health", async () => {
    const app = createApp(testDeps());
    const res = await app.request("/api/health");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; service: string };
    expect(body.ok).toBe(true);
    expect(body.service).toBe("aidsentry-api");
  });

  it("blocks cross-site writes when Sec-Fetch-Site is cross-site", async () => {
    const app = createApp(testDeps());
    const res = await app.request("/api/dev/outbox/sample", {
      method: "POST",
      headers: { "sec-fetch-site": "cross-site" },
    });
    expect(res.status).toBe(403);
  });

  it("lists seeded demo users after seedDemoData", async () => {
    const deps = testDeps();
    const { seedDemoData } = await import("./seed.js");
    await seedDemoData(deps);
    const app = createApp(deps);
    const res = await app.request("/api/dev/demo");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { users: unknown[] };
    expect(body.users).toHaveLength(8);
  });
});
