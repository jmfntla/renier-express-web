import { test, expect } from "@playwright/test";
test("sign-in is usable, validates and contains no development captions", async ({
  page,
}, info) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
  await expect(page.getByText(/website is on its way|bringing.*experience|preview/i)).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill("not-a-real-password");
  await page.getByRole("button", { name: "Show password", exact: true }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
  await page.route("**/api/auth/login", (route) =>
    route.fulfill({
      status: 401,
      contentType: "application/json",
      body: JSON.stringify({ message: "Invalid credentials", code: "UPSTREAM" }),
    }),
  );
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator('.notice[role="alert"]')).toContainText("Invalid credentials");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("login.png"), fullPage: true });
});
test("keyboard focus stays visible and reduced-motion preferences suppress movement", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/login");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  const motion = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.className = "order-row";
    document.body.append(probe);
    const style = getComputedStyle(probe);
    const result = { animation: style.animationName, transition: style.transitionDuration };
    probe.remove();
    return result;
  });
  expect(motion).toEqual({ animation: "none", transition: "0s" });
});
test("registration supports invite prefill, photo choice, and validation", async ({
  page,
}, info) => {
  await page.goto("/register?token=Abcdef1234");
  await expect(page.getByLabel("Invite code", { exact: true }).last()).toHaveValue("Abcdef1234");
  await page.getByRole("radio", { name: "DCPH ID photo", exact: true }).check();
  await expect(page.getByLabel("Choose your DCPH ID photo")).toBeVisible();
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.locator('.notice[role="alert"]')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("register.png"), fullPage: true });
});
test("every member page rejects anonymous access", async ({ page }) => {
  for (const path of [
    "/member",
    "/member/onboarding",
    "/member/orders",
    "/member/profile",
    "/member/notifications",
    "/member/bookings/new",
    "/member/bookings/order-1",
    "/member/saved-addresses",
    "/member/notification-preferences",
  ]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login\?returnTo=/);
    await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
  }
});
test("recovery gives a neutral acknowledgement", async ({ page }) => {
  await page.route("**/api/auth/forgot-password", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        message: "If an account exists for that email, our team has been notified.",
      }),
    }),
  );
  await page.goto("/forgot-password");
  await expect(page.getByText(/does not email password-reset links/i)).toBeVisible();
  await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
  await page.getByRole("button", { name: /request|send/i }).click();
  await expect(page.getByRole("status")).toContainText("If an account exists");
  await expect(page.getByText(/No reset link is emailed/i)).toBeVisible();
});
test("help and legal links resolve without invented contacts", async ({ page }) => {
  await page.goto("/help-faqs");
  const existingAccount = page.getByText("Can I use my existing account?");
  for (
    let index = 0;
    index < 12 &&
    !(await existingAccount.evaluate((element) => document.activeElement === element));
    index += 1
  ) {
    await page.keyboard.press("Tab");
  }
  await expect(existingAccount).toBeFocused();
  expect(await existingAccount.evaluate((element) => getComputedStyle(element).outlineWidth)).toBe(
    "3px",
  );
  await existingAccount.click();
  await expect(
    page.getByText("Yes. Sign in with the email and password you use for Renier Express."),
  ).toBeVisible();
  const recovery = page.getByText("I forgot my password.");
  await recovery.click();
  await expect(page.getByText(/No reset link is emailed/)).toBeVisible();
  for (const path of ["/terms-of-service", "/privacy-policy", "/contact-support"]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(
      page.getByText("This information is currently unavailable. Please try again later."),
    ).toBeVisible();
    await expect(page.getByText(/support@|8700|privacy@/)).toHaveCount(0);
  }
  expect((await page.goto("/does-not-exist"))?.status()).toBe(404);
});
