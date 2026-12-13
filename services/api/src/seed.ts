import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Role } from "@aidsentry/core";
import { metaSk, orgPk, userSk } from "@aidsentry/db";
import { createLocalDeps } from "./deps.js";

const ROLES: Role[] = ["owner", "admin", "contributor", "auditor"];

const DEMO_ORGS = [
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

async function main(): Promise<void> {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
  const deps = await createLocalDeps(repoRoot);
  const now = deps.clock.isoNow();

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

    for (const role of ROLES) {
      const userId = `user_${org.slug}_${role}`;
      const email = `${role}@${org.slug}.example`;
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
          name: `${org.name} ${role}`,
          role,
          createdAt: now,
        },
      });
    }
  }

  if (deps.localMailer) {
    await deps.localMailer.send({
      to: "owner@riverside.example",
      subject: "Welcome to AidSentry (local seed)",
      text: "Seed complete. Two demo orgs and users for each role are ready.",
    });
  }

  console.log(
    JSON.stringify(
      {
        ok: true,
        dbBackend: deps.dbBackend,
        orgs: DEMO_ORGS.map((o) => o.orgId),
        roles: ROLES,
      },
      null,
      2,
    ),
  );
}

void main();
