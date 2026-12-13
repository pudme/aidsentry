import { describe, expect, it } from "vitest";
import { InMemoryDb } from "./memory-db.js";

describe("InMemoryDb tenant keys", () => {
  it("stores and queries org-prefixed items independently", async () => {
    const db = new InMemoryDb();
    await db.put({
      item: {
        PK: "ORG#org-a",
        SK: "USER#u1",
        entityType: "User",
        orgId: "org-a",
        email: "a@example.com",
      },
    });
    await db.put({
      item: {
        PK: "ORG#org-b",
        SK: "USER#u2",
        entityType: "User",
        orgId: "org-b",
        email: "b@example.com",
      },
    });

    const a = await db.query({ pk: "ORG#org-a", skBeginsWith: "USER#" });
    const b = await db.query({ pk: "ORG#org-b", skBeginsWith: "USER#" });

    expect(a.items).toHaveLength(1);
    expect(a.items[0]?.orgId).toBe("org-a");
    expect(b.items).toHaveLength(1);
    expect(b.items[0]?.orgId).toBe("org-b");
    expect(await db.get("ORG#org-a", "USER#u2")).toBeNull();
  });
});
