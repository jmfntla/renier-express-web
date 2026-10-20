import { test, expect, expectNoHorizontalScroll, expectRequests, tab } from "./support";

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
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("login.png"), fullPage: true });
});
test("keyboard focus stays visible and reduced-motion preferences suppress movement", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/login");
  await tab(page);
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
  const registrations = expectRequests(page, "POST", "/api/auth/register");
  await page.getByRole("radio", { name: "DCPH ID photo", exact: true }).check();
  await expect(page.getByLabel("Choose your DCPH ID photo")).toBeVisible();
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.locator('.notice[role="alert"]')).toBeVisible();
  expect(registrations.count).toBe(0);
  await expectNoHorizontalScroll(page);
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
    await expect(page).toHaveURL(`/login?returnTo=${encodeURIComponent(path)}`);
    await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
  }
});
test("password reset sends a code, then sets a new password with it", async ({ page }, info) => {
  const acknowledgement =
    "If an account exists for that email, we have sent it a 6-digit reset code. It expires in 10 minutes.";
  const resets: unknown[] = [];
  await page.route("**/api/auth/forgot-password", (route) =>
    route.fulfill({ json: { message: acknowledgement } }),
  );
  await page.route("**/api/auth/reset-password", (route) => {
    resets.push(route.request().postDataJSON());
    return resets.length === 1
      ? route.fulfill({
          status: 400,
          json: { message: "That code is incorrect or has expired. Request a new one." },
        })
      : route.fulfill({ json: { message: "Password updated. Sign in with your new password." } });
  });
  await page.goto("/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeFocused();
  await expect(page.getByRole("status")).toContainText(acknowledgement);

  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page.getByText("Enter the 6-digit code from your email.")).toBeVisible();
  await page.getByLabel("6-digit code").fill("123 456");
  await page.getByLabel("New password", { exact: true }).fill("weakpass");
  await page.getByLabel("Confirm new password", { exact: true }).fill("weakpass");
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(
    page.getByText("Include uppercase, lowercase, a number and a symbol."),
  ).toBeVisible();
  expect(resets).toHaveLength(0);

  await page.getByLabel("New password", { exact: true }).fill("New-password1");
  await page.getByLabel("Confirm new password", { exact: true }).fill("New-password1");
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(
    page.getByText("That code is incorrect or has expired. Request a new one."),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("reset-code.png"), fullPage: true });
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page.getByRole("heading", { name: "Password updated" })).toBeFocused();
  await expect(page.getByRole("status")).toContainText("Sign in with your new password.");
  expect(resets).toEqual([
    { email: "member@example.invalid", code: "123456", newPassword: "New-password1" },
    { email: "member@example.invalid", code: "123456", newPassword: "New-password1" },
  ]);
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await expect(page).toHaveURL(/\/login$/);
});
test("password reset can go back to request a new code", async ({ page }) => {
  await page.route("**/api/auth/forgot-password", (route) =>
    route.fulfill({ json: { message: "If an account exists for that email, we sent a code." } }),
  );
  await page.goto("/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByRole("button", { name: "Request a new code" }).click();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("member@example.invalid");
  await expect(page.getByRole("button", { name: "Send code" })).toBeVisible();
});
test("help and legal links resolve without invented contacts", async ({ page }) => {
  await page.goto("/help-faqs");
  const existingAccount = page.getByText("Can I use my existing account?");
  for (
    let index = 0;
    index < 30 &&
    !(await existingAccount.evaluate((element) => document.activeElement === element));
    index += 1
  ) {
    await tab(page);
  }
  await expect(existingAccount).toBeFocused();
  expect(await existingAccount.evaluate((element) => getComputedStyle(element).outlineWidth)).toBe(
    "2px",
  );
  await existingAccount.click();
  await expect(
    page.getByText("Yes. Sign in with the email and password you use for Renier Express."),
  ).toBeVisible();
  const recovery = page.getByText("I forgot my password.");
  await recovery.click();
  await expect(page.getByText(/We email a 6-digit code to your account email/)).toBeVisible();
  await expect(page.getByRole("button", { name: /account|sign in/i })).toHaveCount(0);
  // Same content as the mobile app's support screens, without its non-working contacts.
  for (const [path, heading, text] of [
    ["/delivery-guidelines", "Delivery guidelines", "What is the maximum parcel weight?"],
    ["/terms-of-service", "Terms of Service", "1. Acceptance of terms"],
    ["/privacy-policy", "Privacy Policy", "Do you sell my data?"],
    ["/contact-support", "Contact support", "Support contact details are not available yet."],
  ]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
    await expect(page.getByText(/support@|privacy@|8700|000 0000|renierexpress\.com/)).toHaveCount(
      0,
    );
    await expect(page.getByRole("navigation", { name: "More information" })).toBeVisible();
  }
  expect((await page.goto("/does-not-exist"))?.status()).toBe(404);
});
