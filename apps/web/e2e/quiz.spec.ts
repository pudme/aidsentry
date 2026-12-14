import { expect, test } from "@playwright/test";

test("completes quiz logged out, emails report, unsubscribe works", async ({ page, request }) => {
  await page.goto("/quiz");
  await expect(page.getByRole("heading", { name: "Are you GLBA-ready?" })).toBeVisible();

  const fieldsets = page.locator("fieldset");
  const count = await fieldsets.count();
  expect(count).toBe(15);

  for (let i = 0; i < count; i += 1) {
    await fieldsets.nth(i).getByRole("radio", { name: "No", exact: true }).check();
  }

  // Timing check requires form open ≥ 2s (client formOpenedAt vs API clock).
  await page.waitForTimeout(3000);
  const scoreResponse = page.waitForResponse(
    (res) => res.url().includes("/api/public/quiz") && res.request().method() === "POST",
  );
  await page.getByRole("button", { name: "See my score" }).click();
  const scored = await scoreResponse;
  expect(scored.status(), await scored.text()).toBe(200);
  const scoredJson = (await scored.json()) as { ignored?: boolean; score?: number };
  expect(scoredJson.ignored).not.toBe(true);
  expect(scoredJson.score).toBe(0);
  await expect(page.getByText(/Overall:\s*red/i)).toBeVisible({ timeout: 15_000 });

  await page.getByRole("button", { name: "Email me my full gap report" }).click();
  const leadEmail = `quiz.lead.${Date.now()}@school.test`;
  await page.getByLabel("Work email").fill(leadEmail);
  await page.getByLabel("School name").fill("Prairie Quiz Academy");
  await page.getByLabel(/I agree to receive/).check();
  await page.getByRole("button", { name: "Send my report" }).click();
  await expect(page.getByText(/Report emailed/i)).toBeVisible();

  let unsubscribePagePath = "";
  let oneClickUrl = "";
  await expect
    .poll(async () => {
      const res = await request.get("/api/dev/outbox");
      const body = (await res.json()) as {
        emails: Array<{
          to: string;
          subject: string;
          text: string;
          headers?: Record<string, string>;
        }>;
      };
      const report = body.emails.find((e) => e.to === leadEmail);
      if (!report) return false;
      const match = report.text.match(/\/unsubscribe\?token=[^\s]+/);
      if (!match) return false;
      unsubscribePagePath = match[0];
      oneClickUrl = report.headers?.["List-Unsubscribe"] ?? "";
      expect(report.headers?.["List-Unsubscribe-Post"]).toBe("List-Unsubscribe=One-Click");
      return report.subject.includes("GLBA readiness score");
    })
    .toBe(true);
  expect(unsubscribePagePath.startsWith("/unsubscribe?token=")).toBe(true);
  expect(oneClickUrl).toMatch(/^<.+\/api\/public\/unsubscribe\?token=.+>$/);

  // GET on the one-click URL shows a confirm form only (no state change).
  const oneClickPath =
    new URL(oneClickUrl.slice(1, -1)).pathname + new URL(oneClickUrl.slice(1, -1)).search;
  const confirmOnly = await request.get(oneClickPath);
  expect(confirmOnly.status()).toBe(200);
  expect(await confirmOnly.text()).toContain("Confirm unsubscribe");

  // Web page: loading it does not unsubscribe; the button POSTs.
  await page.goto(unsubscribePagePath);
  await expect(page.getByRole("heading", { name: "Unsubscribe" })).toBeVisible();
  const unsubResponse = page.waitForResponse(
    (res) => res.url().includes("/api/public/unsubscribe") && res.request().method() === "POST",
  );
  await page.getByRole("button", { name: "Confirm unsubscribe" }).click();
  const unsub = await unsubResponse;
  expect(unsub.status()).toBe(200);
  await expect(page.getByRole("status")).toHaveText(/You are unsubscribed/);
});
