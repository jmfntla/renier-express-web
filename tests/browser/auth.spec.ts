import {
  test,
  expect,
  expectNoHorizontalScroll,
  expectRequests,
  sessionCookie,
  tab,
} from "./support";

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
test("registration moves through four steps, Back keeps entries and the review edits a step", async ({
  page,
  api,
}, info) => {
  if (info.project.name === "mobile") await page.setViewportSize({ width: 375, height: 812 });
  const registrations = expectRequests(page, "POST", "/api/auth/register");
  api.set({
    "GET /api/auth/invite": ({ query }) => ({
      json:
        query.get("code") === "Abcdef1234"
          ? { valid: true, message: "Invite code accepted." }
          : { valid: false, message: "This invite code has already been used." },
    }),
  });
  await page.goto("/register?token=Abcdef1234");
  await expect(page.getByText("Step 1 of 4 · Your details")).toBeVisible();
  const continueButton = page.getByRole("button", { name: "Continue", exact: true });
  const buttonHeight = (await continueButton.boundingBox())!.height;
  await expect(page.getByText("Your invite code is filled in.")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel(/^First name/)).toBeFocused();
  await expect(page.getByText("Enter your first name.", { exact: true })).toBeVisible();
  await expect(page.getByText("Enter your last name.", { exact: true })).toBeVisible();
  const firstName = page.getByLabel(/^First name/);
  const lastName = page.getByLabel(/^Last name/);
  await expect(firstName).toHaveAttribute("autocomplete", "given-name");
  await expect(lastName).toHaveAttribute("autocomplete", "family-name");
  const firstBox = (await firstName.boundingBox())!;
  const lastBox = (await lastName.boundingBox())!;
  if (info.project.name === "mobile") {
    expect(lastBox.y).toBeGreaterThan(firstBox.y + firstBox.height);
    expect(lastBox.x).toBe(firstBox.x);
  } else {
    expect(lastBox.y).toBe(firstBox.y);
    expect(lastBox.x).toBeGreaterThan(firstBox.x + firstBox.width);
  }
  await expectNoHorizontalScroll(page);
  await page.getByLabel(/^First name/).fill("Juan");
  await page.getByLabel(/^Last name/).fill("Dela Cruz");
  await page.getByLabel(/^Mobile number/).fill("0917 123 4567");
  await page.getByLabel(/^Email/).fill("juan@example.invalid");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Choose a password" })).toBeFocused();
  await expect(continueButton).toBeVisible();
  expect((await continueButton.boundingBox())!.height).toBe(buttonHeight);
  const rules = page.getByRole("list", { name: "Password rules" });
  await page.locator("#password").fill("Renier2026!");
  await expect(rules.locator("[data-met='true']")).toHaveCount(4);
  await page.locator("#confirm-password").fill("Renier2026");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("Passwords do not match.")).toBeVisible();
  await page.locator("#confirm-password").fill("Renier2026!");
  await expect(page.getByText("Passwords match")).toBeVisible();
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByLabel(/^First name/)).toHaveValue("Juan");
  await expect(page.getByLabel(/^Last name/)).toHaveValue("Dela Cruz");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.locator("#password")).toHaveValue("Renier2026!");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(continueButton).toBeVisible();
  expect((await continueButton.boundingBox())!.height).toBe(buttonHeight);
  await expect(page.getByLabel(/^Or an invite code/)).toHaveValue("Abcdef1234");
  await page.getByLabel(/^Or an invite code/).fill("Usedcode12");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByText("This invite code has already been used.")).toBeVisible();
  await page.getByLabel(/^Or an invite code/).fill("Abcdef1234");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Check your details" })).toBeFocused();
  await expect(continueButton).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Create account", exact: true })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("Juan Dela Cruz");
  await expect(page.getByRole("main")).toContainText("0917 123 4567");
  await expect(page.getByRole("main")).toContainText("Invite code: Abcdef1234");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByText("Accept the Terms of Service and Privacy Policy to continue."),
  ).toBeVisible();
  await expect(page.getByRole("checkbox")).toBeFocused();
  await page.getByRole("button", { name: "Edit your details" }).click();
  await expect(page.getByRole("heading", { name: "Create your account" })).toBeFocused();
  expect(registrations.count).toBe(0);
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("register.png"), fullPage: true });
});

test("membership needs a DCPH ID photo or an invite code", async ({ page }, info) => {
  await page.goto("/register");
  await page.getByLabel(/^First name/).fill("Juan");
  await page.getByLabel(/^Last name/).fill("Dela Cruz");
  await page.getByLabel(/^Mobile number/).fill("09171234567");
  await page.getByLabel(/^Email/).fill("juan@example.invalid");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator("#password").fill("Renier2026!");
  await page.locator("#confirm-password").fill("Renier2026!");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByText("Upload your DCPH ID photo or enter a valid invite code to continue."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Choose photo" })).toBeFocused();
  // The camera input behind "Take photo" (touch screens) follows the same checks.
  const camera = page.locator("#id-camera");
  await expect(camera).toHaveAttribute("capture", "environment");
  await expect(camera).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
  // Take photo is offered only on touch screens, as the app's picker does.
  const take = page.getByRole("button", { name: "Take photo" });
  if (info.project.name === "mobile") {
    const chooser = page.waitForEvent("filechooser");
    await take.click();
    expect((await chooser).element()).toBeTruthy();
  } else await expect(take).toHaveCount(0);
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
    "If an account exists for that email, we have sent it a 6-digit reset code.";
  const resets: unknown[] = [];
  const requests: unknown[] = [];
  await page.route("**/api/auth/forgot-password", (route) => {
    requests.push(route.request().postDataJSON());
    return route.fulfill({ json: { message: acknowledgement } });
  });
  await page.route("**/api/auth/reset-password", (route) => {
    resets.push(route.request().postDataJSON());
    return resets.length === 1
      ? route.fulfill({
          status: 400,
          json: { message: "That code is incorrect or has expired. Request a new one." },
        })
      : route.fulfill({ json: { message: "Password updated. Sign in with your new password." } });
  });
  // The email typed on Sign in comes along, in memory only.
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("member@example.invalid");
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByRole("heading", { name: "Enter the code" })).toBeFocused();
  await expect(page.getByRole("main")).toContainText(acknowledgement);
  await expect(
    page.getByText("Sent to member@example.invalid. The code expires in 10 minutes."),
  ).toBeVisible();

  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page.getByText("Enter the 6-digit code from your email.")).toBeVisible();
  await page.getByLabel(/^6-digit code/).fill("123456");
  await page.locator("#reset-new-password").fill("weakpass");
  await page.locator("#reset-confirm-password").fill("weakpass");
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(
    page.getByText("Include uppercase, lowercase, a number and a symbol."),
  ).toBeVisible();
  expect(resets).toHaveLength(0);

  await page.locator("#reset-new-password").fill("New-password1");
  await page.locator("#reset-confirm-password").fill("New-password1");
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(
    page.getByText("That code is incorrect or has expired. Request a new one."),
  ).toBeVisible();
  await page.screenshot({ path: info.outputPath("reset-code.png"), fullPage: true });
  await page.getByRole("button", { name: "Set new password" }).click();
  await expect(page.getByRole("heading", { name: "Password updated" })).toBeFocused();
  expect(resets).toEqual([
    { email: "member@example.invalid", code: "123456", newPassword: "New-password1" },
    { email: "member@example.invalid", code: "123456", newPassword: "New-password1" },
  ]);
  expect(requests).toHaveLength(1);
  await page.getByRole("link", { name: "Sign in" }).last().click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("member@example.invalid");
});

test("a suspended account's reset shows the backend's refusal and signs no one in", async ({
  page,
  context,
}) => {
  // renier-express 3effa90: a suspended account gets the unknown-email
  // acknowledgement and no code, and a reset is refused with the generic
  // wrong-code message before any code is checked.
  const acknowledgement =
    "If an account exists for that email, we have sent it a 6-digit reset code.";
  const refusal = "That code is incorrect or has expired. Request a new one.";
  await page.route("**/api/auth/forgot-password", (route) =>
    route.fulfill({ json: { message: acknowledgement } }),
  );
  await page.route("**/api/auth/reset-password", (route) =>
    route.fulfill({ status: 400, json: { message: refusal, code: "UPSTREAM" } }),
  );
  await page.goto("/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill("suspended@example.invalid");
  await page.getByRole("button", { name: "Send code" }).click();
  await expect(page.getByRole("main")).toContainText(acknowledgement);
  await page.getByLabel(/^6-digit code/).fill("123456");
  await page.locator("#reset-new-password").fill("New-password1");
  await page.locator("#reset-confirm-password").fill("New-password1");
  await page.getByRole("button", { name: "Set new password" }).click();
  const alert = page.getByRole("main").getByRole("alert");
  await expect(alert).toHaveText(refusal);
  await expect(alert).toBeFocused();
  // Still on the code step, with a way to ask again, and no session.
  await expect(page.getByRole("heading", { name: "Enter the code" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send a new code" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Password updated" })).toHaveCount(0);
  expect(await sessionCookie(context)).toBeUndefined();
});

test("password reset sends a new code to the same email, or goes back for another", async ({
  page,
}) => {
  const requests: unknown[] = [];
  await page.route("**/api/auth/forgot-password", (route) => {
    requests.push(route.request().postDataJSON());
    return requests.length === 2
      ? route.fulfill({
          status: 429,
          json: { message: "Please wait a minute before requesting another code." },
        })
      : route.fulfill({
          json: { message: "If an account exists for that email, we sent a code." },
        });
  });
  await page.goto("/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
  await page.getByRole("button", { name: "Send code" }).click();
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Please wait a minute");
  await page.getByRole("button", { name: "Send a new code" }).click();
  await expect(page.getByRole("status").filter({ hasText: "we sent a code" })).toBeVisible();
  expect(requests).toEqual([
    { email: "member@example.invalid" },
    { email: "member@example.invalid" },
    { email: "member@example.invalid" },
  ]);
  await page.getByRole("button", { name: "Use a different email" }).click();
  await expect(page.getByRole("heading", { name: "Reset password" })).toBeFocused();
  await expect(page.getByLabel("Email", { exact: true })).toHaveValue("member@example.invalid");
});

test("help and legal pages show no invented contacts", async ({ page }) => {
  for (const [path, heading, text] of [
    ["/help-faqs", "Help", "What if nobody is home at delivery?"],
    ["/delivery-guidelines", "Delivery guidelines", "What is the maximum parcel weight?"],
    ["/terms-of-service", "Terms of Service", "1. Acceptance of terms"],
    ["/privacy-policy", "Privacy Policy", "Do you sell my data?"],
    ["/contact-support", "Support", "Find help for your problem"],
  ]) {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: heading, level: 1 })).toBeVisible();
    await expect(page.getByText(text, { exact: false }).first()).toBeVisible();
    await expect(page.getByText(/support@|privacy@|8700|000 0000|renierexpress\.com/)).toHaveCount(
      0,
    );
  }
  expect((await page.goto("/does-not-exist"))?.status()).toBe(404);
});
