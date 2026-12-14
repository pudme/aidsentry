import { describe, expect, it } from "vitest";
import type { Clock, Db, DbItem, Mailer, PutItemInput, TransactWriteInput } from "./ports/index.js";
import { AppError } from "./errors.js";
import { OrgService } from "./org-service.js";

class TestDb implements Db {
  private readonly items = new Map<string, DbItem>();

  private key(pk: string, sk: string): string {
    return `${pk}\u0000${sk}`;
  }

  async get(pk: string, sk: string): Promise<DbItem | null> {
    return this.items.get(this.key(pk, sk)) ?? null;
  }

  async put(input: PutItemInput): Promise<void> {
    const key = this.key(input.item.PK, input.item.SK);
    if (input.conditionExpression?.includes("attribute_not_exists") && this.items.has(key)) {
      throw new AppError("CONFLICT", "Item already exists", 409);
    }
    this.items.set(key, structuredClone(input.item));
  }

  async transactWrite(input: TransactWriteInput): Promise<void> {
    for (const put of input.puts) {
      const key = this.key(put.item.PK, put.item.SK);
      if (put.conditionExpression?.includes("attribute_not_exists") && this.items.has(key)) {
        throw new AppError("CONFLICT", "Item already exists", 409);
      }
    }
    for (const put of input.puts) {
      this.items.set(this.key(put.item.PK, put.item.SK), structuredClone(put.item));
    }
  }

  async incrementBelowLimit(): Promise<boolean> {
    return true;
  }

  async delete(pk: string, sk: string): Promise<void> {
    this.items.delete(this.key(pk, sk));
  }

  async query(): Promise<{ items: DbItem[] }> {
    return { items: [] };
  }

  async queryGsi1(input: { pk: string; limit?: number }): Promise<{ items: DbItem[] }> {
    const items = [...this.items.values()].filter((item) => item.GSI1PK === input.pk);
    return { items: input.limit !== undefined ? items.slice(0, input.limit) : items };
  }
}

class TestClock implements Clock {
  now(): Date {
    return new Date("2026-03-22T12:00:00.000Z");
  }
  isoNow(): string {
    return this.now().toISOString();
  }
}

class TestMailer implements Mailer {
  async send(): Promise<{ messageId: string }> {
    return { messageId: "test" };
  }
}

function service() {
  const db = new TestDb();
  return {
    db,
    orgService: new OrgService(db, new TestMailer(), new TestClock(), "http://127.0.0.1:4318"),
  };
}

describe("OrgService.bootstrapOrgForUser", () => {
  it("is race-safe: concurrent USERID# membership puts leave a single org", async () => {
    const { db, orgService } = service();
    const input = {
      userId: "user_race",
      email: "race@school.test",
      name: "Race Owner",
      orgName: "Race School",
    };

    const results = await Promise.all([
      orgService.bootstrapOrgForUser(input),
      orgService.bootstrapOrgForUser(input),
    ]);

    const orgIds = new Set(results.map((r) => r.org.orgId));
    expect(orgIds.size).toBe(1);
    const membership = await db.get("USERID#user_race", "META");
    expect(membership?.orgId).toBe([...orgIds][0]);
    expect(results.some((r) => r.alreadyProvisioned)).toBe(true);
  });

  it("returns 409 when email matches a different userId", async () => {
    const { orgService } = service();
    await orgService.bootstrapOrgForUser({
      userId: "user_a",
      email: "shared@school.test",
      name: "Owner A",
      orgName: "School A",
    });

    await expect(
      orgService.bootstrapOrgForUser({
        userId: "user_b",
        email: "shared@school.test",
        name: "Owner B",
        orgName: "School B",
      }),
    ).rejects.toMatchObject({
      code: "CONFLICT",
      status: 409,
    });
  });
});
