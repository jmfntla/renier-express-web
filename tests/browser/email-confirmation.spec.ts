import { test, expect } from "@playwright/test";

const profile = (overrides: Record<string, unknown>) => ({
  profile: {
    id: "fixture-unconfirmed",
    fullName: "Test Member",
    email: "member@example.invalid",
    contactNumber: "09123456789",
    role: "member",
    registrationStatus: "approved",
    isActive: true,
    createdAt: "2026-09-01T00:00:00Z",
    emailVerifiedAt: null,
    ...overrides,
  },
});

test.beforeEach(async ({ context, page }, info) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: `fixture-unconfirmed-${info.project.name}`,
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.route("**/api/customer/bookings?*", (route) =>
    route.fulfill({ json: { items: [], total: 0, limit: 200, offset: 0, hasMore: false } }),
  );
  await page.route("**/api/customer/notifications?*", (route) => route.fulfill({ json: [] }));
});

test("an unconfirmed email shows a reminder and is confirmed with the emailed code", async ({
  page,
}, info) => {
  const id = `fixture-unconfirmed-${info.project.name}`;
  let session = profile({ id });
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: session }));
  await page.goto("/member");
  const notice = page.getByRole("region", { name: "Confirm your email" });
  await expect(notice).toContainText("member@example.invalid");
  await notice.getByRole("link", { name: "Confirm email" }).click();
  await expect(page).toHaveURL(/\/member\/confirm-email$/);

  let resends = 0;
  await page.route("**/api/customer/me/resend-verification", (route) => {
    resends++;
    return resends === 1
      ? route.fulfill({ json: { message: "We sent a new code to member@example.invalid." } })
      : route.fulfill({
          status: 400,
          json: { message: "Wait 42 more seconds before asking for another code." },
        });
  });
  await page.getByRole("button", { name: "Send another code" }).click();
  await expect(page.getByText("We sent a new code to member@example.invalid.")).toBeVisible();
  await page.getByRole("button", { name: "Send another code" }).click();
  await expect(
    page.getByText("Wait 42 more seconds before asking for another code."),
  ).toBeVisible();

  const codes: unknown[] = [];
  await page.route("**/api/customer/me/verify-email", (route) => {
    codes.push(route.request().postDataJSON());
    if (codes.length === 1)
      return route.fulfill({
        status: 400,
        json: { message: "That code is incorrect or has expired. Request a new one." },
      });
    session = profile({ id, emailVerifiedAt: "2026-10-13T00:00:00Z" });
    return route.fulfill({
      json: { message: "Email confirmed.", emailVerifiedAt: "2026-10-13T00:00:00Z" },
    });
  });
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page.getByText("Enter the 6-digit code from your email.")).toBeVisible();
  await page.getByLabel("6-digit code").fill("111111");
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(
    page.getByText("That code is incorrect or has expired. Request a new one."),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("confirm-email.png"), fullPage: true });
  await page.getByRole("button", { name: "Confirm email" }).click();
  await expect(page.getByRole("heading", { name: "Email confirmed" })).toBeFocused();
  expect(codes).toEqual([{ code: "111111" }, { code: "111111" }]);

  await page.getByRole("link", { name: "Go to Home" }).click();
  await expect(page.getByRole("heading", { name: "Delivery overview" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Confirm your email" })).toHaveCount(0);
});

test("a confirmed or unknown email shows no reminder", async ({ page, context }) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-member",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.goto("/member/profile");
  await expect(page.getByRole("heading", { name: "Profile" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Confirm your email" })).toHaveCount(0);
});
