import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Role } from "@aidsentry/core";
import { metaSk, orgPk, userSk } from "@aidsentry/db";
import type { AppDeps } from "./deps.js";
import { createLocalDeps } from "./deps.js";

export const DEMO_ROLES: Role[] = ["owner", "admin", "contributor", "auditor"];

export const DEMO_ORGS = [
  {
    orgId: "org_riverside",
    name: "Riverside Cosmetology Academy",
    states: ["OH"],
    slug: "riverside",
  },
  {
    orgId: "org_prairie",
    name: "Prairie Trade & Career College",
    states: ["IA"],
    slug: "prairie",
  },
] as const;

export interface SeedResult {
  orgs: string[];
  roles: Role[];
  users: Array<{ userId: string; email: string; orgId: string; role: Role; name: string }>;
}

export async function seedDemoData(deps: AppDeps): Promise<SeedResult> {
  const now = deps.clock.isoNow();
  const users: SeedResult["users"] = [];

  for (const org of DEMO_ORGS) {
    await deps.db.put({
      item: {
        PK: orgPk(org.orgId),
        SK: metaSk(),
        GSI1PK: `ORGNAME#${org.name.toUpperCase()}`,
        GSI1SK: org.orgId,
        entityType: "Org",
        orgId: org.orgId,
        name: org.name,
        states: [...org.states],
        campusCount: 1,
        customerBand: "under_5000",
        plan: "none",
        createdAt: now,
        updatedAt: now,
      },
    });

    for (const role of DEMO_ROLES) {
      const userId = `user_${org.slug}_${role}`;
      const email = `${role}@${org.slug}.example`;
      const name = `${org.name} ${role}`;
      await deps.db.put({
        item: {
          PK: orgPk(org.orgId),
          SK: userSk(userId),
          GSI1PK: `EMAIL#${email.toLowerCase()}`,
          GSI1SK: userId,
          entityType: "User",
          orgId: org.orgId,
          userId,
          email,
          name,
          role,
          createdAt: now,
        },
      });
      users.push({ userId, email, orgId: org.orgId, role, name });
    }
  }

  if (deps.localMailer) {
    await deps.localMailer.send({
      to: "owner@riverside.example",
      subject: "Welcome to AidSentry (local seed)",
      text: "Seed complete. Two demo orgs and users for each role are ready.",
    });
  }

  return {
    orgs: DEMO_ORGS.map((o) => o.orgId),
    roles: DEMO_ROLES,
    users,
  };
}

async function main(): Promise<void> {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  const deps = await createLocalDeps(repoRoot);
  const result = await seedDemoData(deps);

  console.log(
    JSON.stringify(
      {
        ok: true,
        dbBackend: deps.dbBackend,
        orgs: result.orgs,
        roles: result.roles,
        userCount: result.users.length,
      },
      null,
      2,
    ),
  );
}

const isDirectRun =
  process.argv[1] !== undefined &&
  path.resolve(fileURLToPath(import.meta.url)) === path.resolve(process.argv[1]);

if (isDirectRun) {
  void main();
}
