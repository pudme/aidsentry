import { expect, test } from "@playwright/test";

test("signs up, completes fake MFA, sees empty dashboard, invite hits outbox", async ({
  page,
  request,
}) => {
  const email = `owner.${Date.now()}@school.example`;
  const password = "Password123!ab";

  await page.goto("/sign-up");
  await expect(page.getByRole("heading", { name: "Create your school account" })).toBeVisible();

  await page.locator('input[name="name"]').fill("Casey Owner");
  await page.locator('input[name="orgName"]').fill("Prairie Test Academy");
  await page.locator('input[name="email"]').fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: "Continue to MFA setup" }).click();

  await expect(
    page.getByRole("heading", { name: "Set up multi-factor authentication" }),
  ).toBeVisible();
  await expect(page.locator(".mono")).not.toBeEmpty();
  await page.locator('input[name="code"]').fill("123456");
  await page.getByRole("button", { name: "Confirm MFA" }).click();

  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await expect(page.getByText("No program controls yet")).toBeVisible();

  await page.getByRole("link", { name: "Team" }).click();
  await page.getByPlaceholder("Name").fill("Invited Admin");
  await page.getByPlaceholder("Email").fill("invited.admin@school.example");
  await page.getByRole("button", { name: "Send invite" }).click();

  await expect
    .poll(async () => {
      const res = await request.get("/api/dev/outbox");
      const body = (await res.json()) as { emails: Array<{ to: string; subject: string }> };
      return body.emails.some(
        (emailItem) =>
          emailItem.to === "invited.admin@school.example" &&
          emailItem.subject.includes("invited to AidSentry"),
      );
    })
    .toBe(true);
});
