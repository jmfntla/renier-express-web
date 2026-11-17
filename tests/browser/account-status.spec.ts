// Account states (WEB-AUTH-02, 08, 09) and what sign-in leaves in the browser (WEB-SEC-04).
import {
  test,
  expect,
  FIXTURE_PASSWORD,
  sessionCookie,
  setAccountFields,
  signInAs,
} from "./support";
import type { Page } from "@playwright/test";

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(FIXTURE_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

test("a pending registration sees its status, keeps checking it, and opens Home once approved", async ({
  page,
  context,
  api,
}) => {
  const member = await signInAs(context, "pending");
  await page.clock.install();
  await page.goto("/member");
  await expect(page.getByRole("heading", { name: "We're checking your membership" })).toBeVisible();
  await expect(page.getByText("Pending approval", { exact: true })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Profile page" })).toHaveAttribute(
    "href",
    "/member/profile",
  );
  await expect(page.getByRole("main").getByRole("link", { name: "Visit Help" })).toHaveAttribute(
    "href",
    "/help-faqs#why-is-my-account-pending",
  );
  // No page links and no order search while pending; the bell stays.
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: "Search orders" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Notifications/ })).toBeVisible();
  // No manual Check status: the page reads the account every 15 seconds.
  await expect(page.getByRole("button", { name: /Check/ })).toHaveCount(0);

  // A failed check says so and offers Check now.
  api.set({
    "GET /api/auth/session": { status: 503, json: { message: "Status check unavailable." } },
  });
  // React may start the 15-second poll just after the page looks ready, so a
  // first clock run can pass before the timer exists; run it again until it fires.
  await expect(async () => {
    await page.clock.runFor(16000);
    await expect(page.getByText("We couldn't check your status. We'll keep trying.")).toBeVisible({
      timeout: 1000,
    });
  }).toPass();

  // Approved: Check now reads the account and Home opens.
  await setAccountFields(member.id, { registrationStatus: "approved" });
  api.set({ "GET /api/auth/session": "passthrough" });
  await page.getByRole("button", { name: "Check now" }).click();
  await expect(page.getByRole("heading", { name: "Your deliveries" })).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Main" })
      .getByRole("link", { name: "Orders", exact: true }),
  ).toBeVisible();
});

test("pending members are sent from booking, orders and saved addresses to their status", async ({
  page,
  context,
}) => {
  await signInAs(context, "pending");
  for (const path of ["/member/orders", "/member/bookings/new", "/member/saved-addresses"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/member$/);
  }
});

test("a rejected registration sees the reason and can sign out", async ({ page, context }) => {
  await signInAs(context, "rejected");
  await page.goto("/member/orders");
  await expect(page).toHaveURL(/\/account-status\/rejected$/);
  await expect(page.getByRole("heading", { name: "Registration not approved" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText(
    "The DCPH ID photo could not be read. Register again with a clear photo.",
  );
  await expect(page.getByRole("main")).toContainText("Not approved");
  await expect(page.getByRole("main").getByRole("link", { name: "Support" })).toHaveAttribute(
    "href",
    "/contact-support",
  );
  await expect(page.getByRole("link", { name: "Manage account" })).toHaveAttribute(
    "href",
    "/member/profile",
  );
  // Sign out remains direct.
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/login/);
  expect(await sessionCookie(context)).toBeUndefined();
});

test("a rejected registration without a reason sees the general explanation", async ({
  page,
  context,
}) => {
  await signInAs(context, "rejected", { profile: { rejectionReason: null } });
  await page.goto("/member");
  await expect(page.getByRole("main")).toContainText("Your DCPH membership could not be verified.");
});

test("the account status page sends approved members Home and signed-out visitors to sign in", async ({
  page,
  context,
}) => {
  await page.goto("/account-status/rejected");
  await expect(page).toHaveURL(/\/login$/);
  await signInAs(context);
  await page.goto("/account-status/rejected");
  await expect(page).toHaveURL(/\/member$/);
});

test("sign-in routes rejected members to their status and refuses suspended and rider accounts", async ({
  page,
  context,
}) => {
  await signIn(page, "rejected@example.invalid");
  await expect(page).toHaveURL(/\/account-status\/rejected$/);
  await expect(page.getByRole("heading", { name: "Registration not approved" })).toBeVisible();
  await context.clearCookies();

  await signIn(page, "suspended@example.invalid");
  await expect(page).toHaveURL(/\/account-status\/suspended$/);
  await expect(page.getByRole("heading", { name: "Account suspended" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to Support" })).toHaveAttribute(
    "href",
    "/contact-support",
  );
  expect(await sessionCookie(context)).toBeUndefined();
  await page.getByRole("link", { name: "Sign in with a different account" }).click();
  await expect(page).toHaveURL(/\/login$/);

  await signIn(page, "rider@example.invalid");
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "This website is for members. Please use the mobile app for admin or rider access.",
  );
  expect(await sessionCookie(context)).toBeUndefined();
});

test("a suspended member's existing session returns to sign-in", async ({ page, context }) => {
  await signInAs(context, "approved", { id: "fixture-suspended-session" });
  await page.goto("/member/orders");
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fmember%2Forders$/);
});

test("signing in keeps the session token and account details out of browser storage", async ({
  page,
  context,
}) => {
  await signIn(page, "member@example.invalid");
  await expect(page).toHaveURL(/\/member$/);
  const cookie = await sessionCookie(context);
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: "Lax" });
  const secrets = [cookie!.value, "member@example.invalid", "Test Member", "09123456789"];
  for (const path of ["/member", "/member/orders", "/member/profile"]) {
    await page.goto(path);
    await expect(page.getByRole("main")).toBeVisible();
    const stored = await page.evaluate(() => {
      const read = (storage: Storage) =>
        Object.keys(storage).map((key) => `${key}=${storage.getItem(key)}`);
      return [...read(localStorage), ...read(sessionStorage), document.cookie].join("\n");
    });
    for (const secret of secrets) expect(stored, `${path} browser storage`).not.toContain(secret);
  }
});
