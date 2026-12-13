import path from "node:path";
import { fileURLToPath } from "node:url";
import { serve } from "@hono/node-server";
import { createApp } from "./app.js";
import { createLocalDeps } from "./deps.js";
import { seedDemoData } from "./seed.js";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const port = Number(process.env.API_PORT ?? 4317);

async function main(): Promise<void> {
  process.env.AIDSENTRY_MODE = process.env.AIDSENTRY_MODE ?? "local";
  const deps = await createLocalDeps(repoRoot);

  // In-memory DB is process-local; seed here so `pnpm seed` is not required for demo data.
  let seededUsers = 0;
  if (deps.dbBackend === "memory") {
    const seeded = await seedDemoData(deps);
    seededUsers = seeded.users.length;
  }

  const app = createApp(deps);

  console.log(
    JSON.stringify({
      msg: "aidsentry-api-local-start",
      port,
      mode: deps.mode,
      dbBackend: deps.dbBackend,
      seededUsers,
    }),
  );

  serve({ fetch: app.fetch, port, hostname: "127.0.0.1" });
}

void main();
