import { Hono } from "hono";
import { assertAdminEmail } from "@aidsentry/core";
import type { ApiEnv } from "../app.js";
import { identityOf, requireAuth, requireOrg } from "../middleware.js";

export function adminRoutes(): Hono<ApiEnv> {
  const app = new Hono<ApiEnv>();

  app.get("/api/admin/leads", requireAuth, requireOrg, async (c) => {
    const deps = c.get("deps");
    assertAdminEmail(identityOf(c), deps.adminEmails);
    const leads = await deps.leadService.listLeads();
    return c.json({ leads });
  });

  app.get("/api/admin/leads.csv", requireAuth, requireOrg, async (c) => {
    const deps = c.get("deps");
    assertAdminEmail(identityOf(c), deps.adminEmails);
    const leads = await deps.leadService.listLeads();
    const csv = deps.leadService.leadsToCsv(leads);
    return new Response(csv, {
      status: 200,
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": 'attachment; filename="aidsentry-leads.csv"',
        "cache-control": "no-store",
      },
    });
  });

  return app;
}
