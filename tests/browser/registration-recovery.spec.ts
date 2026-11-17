import { expectUnloadGuard } from "./support/unsaved-changes";
// Registration in four steps: photo handling, invite checks, single submits
// and lost results (shell-and-public.md §4.2, Figma 21 to 24).
import { test, expect, expectRequests } from "./support";
import { CURRENT_TERMS_VERSION } from "@/lib/content/legal";
import type { Page } from "@playwright/test";

async function details(page: Page) {
  await page.getByLabel(/^First name/).fill("Test");
  await page.getByLabel(/^Last name/).fill("Member");
  await page.getByLabel(/^Mobile number/).fill("09123456789");
  await page.getByLabel(/^Email/).fill("member@example.invalid");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator("#password").fill("Testing123!");
  await page.locator("#confirm-password").fill("Testing123!");
  await page.getByRole("button", { name: "Continue" }).click();
}
/** From the membership step to the review, agreeing to the terms. */
async function review(page: Page) {
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Check your details" })).toBeVisible();
  await page.getByRole("checkbox").check();
}
const photoInput = (page: Page) => page.locator("#id-photo");
async function png(page: Page, name = "photo.png", width = 3000, height = 1500) {
  const data = await page.evaluate(
    ({ width, height }) => {
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#c33";
      ctx.fillRect(0, 0, width, height);
      return canvas.toDataURL("image/png").split(",")[1];
    },
    { width, height },
  );
  return { name, mimeType: "image/png", buffer: Buffer.from(data, "base64") };
}

test("photo converts locally, can be removed, and a failed upload keeps everything", async ({
  page,
  api,
}, info) => {
  const uploads = expectRequests(page, "POST", "/api/auth/registration-photo");
  const registrations = expectRequests(page, "POST", "/api/auth/register");
  api.set({
    "POST /api/auth/registration-photo": ({ request }) => {
      const form = request.postDataBuffer()!.toString("latin1");
      expect(form).toContain('filename="dcph-id.jpg"');
      expect(form).toContain("image/jpeg");
      return uploads.count === 1
        ? { status: 503, json: { message: "Photo upload is unavailable." } }
        : { json: { objectPath: "dcph-ids/fixture.jpg" } };
    },
    "POST /api/auth/register": { status: 409, json: { message: "Check your account details." } },
  });
  await page.goto("/register");
  await details(page);
  const file = await png(page);
  await photoInput(page).setInputFiles(file);
  const preview = page.getByRole("img", { name: "Your DCPH ID photo" });
  await expect(preview).toBeVisible();
  await expect(page.getByText("photo.png", { exact: true })).toBeVisible();
  expect(
    await preview.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]),
  ).toEqual([2200, 1100]);
  await page.getByRole("button", { name: "Remove" }).click();
  await expect(preview).toHaveCount(0);
  await photoInput(page).setInputFiles(file);
  await review(page);
  await expect(page.getByRole("main")).toContainText("DCPH ID photo: photo.png");
  expect(uploads.count).toBe(0);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Photo upload is unavailable.",
  );
  expect(registrations.count).toBe(0);
  await page.screenshot({
    path: info.outputPath("registration-upload-recovery.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Check your account details.",
  );
  expect(uploads.count).toBe(2);
  expect(registrations.count).toBe(1);
  // A definite refusal is corrected without uploading the same image again.
  await page.getByRole("button", { name: "Edit your details" }).click();
  await page.getByLabel(/^Email/).fill("corrected@example.invalid");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Create account" }).click();
  await registrations.toHaveCount(2);
  expect(registrations.bodies()[1]).toMatchObject({
    email: "corrected@example.invalid",
    dcphIdPhotoPath: "dcph-ids/fixture.jpg",
  });
  expect(uploads.count).toBe(2);
});

test("invalid images recover and a stale decode cannot replace the current photo", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const decode = window.createImageBitmap.bind(window);
    window.createImageBitmap = (async (file: File, ...args: unknown[]) => {
      if (file.name === "slow.png")
        await new Promise<void>((resolve) => {
          (window as unknown as { releasePhoto: () => void }).releasePhoto = resolve;
        });
      const image = await Reflect.apply(decode, window, [file, ...args]);
      if (file.name === "slow.png")
        (window as unknown as { photoDecoded: boolean }).photoDecoded = true;
      return image;
    }) as typeof createImageBitmap;
  });
  await page.goto("/register");
  await details(page);
  await photoInput(page).setInputFiles({
    name: "bad.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("bad"),
  });
  await expect(page.getByText("Choose a JPEG, PNG or WebP photo.")).toBeVisible();
  await photoInput(page).setInputFiles({
    name: "bad.png",
    mimeType: "image/png",
    buffer: Buffer.from("bad"),
  });
  await expect(page.getByText(/This image could not be opened/)).toBeVisible();
  await photoInput(page).setInputFiles(await png(page, "slow.png", 100, 100));
  await expect(page.getByRole("status").filter({ hasText: "Preparing photo…" })).toBeVisible();
  await photoInput(page).setInputFiles(await png(page, "current.png", 80, 40));
  await expect(page.getByText("current.png", { exact: true })).toBeVisible();
  await page.evaluate(() => (window as unknown as { releasePhoto: () => void }).releasePhoto());
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { photoDecoded: boolean }).photoDecoded))
    .toBe(true);
  await expect(page.getByText("current.png", { exact: true })).toBeVisible();
  await expect(page.getByText("slow.png", { exact: true })).toHaveCount(0);
});

test("simultaneous submits send one registration and lock the form while it runs", async ({
  page,
  api,
}) => {
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const invites = expectRequests(page, "GET", "/api/auth/invite");
  const registrations = expectRequests(page, "POST", "/api/auth/register");
  api.set({
    "GET /api/auth/invite": { json: { valid: true, message: "Valid" } },
    "POST /api/auth/register": async () => {
      await pending;
      return { status: 409, json: { message: "Account already exists. Sign in." } };
    },
  });
  await page.goto("/register?token=Abcdef1234");
  await details(page);
  await review(page);
  try {
    await page.locator("form").evaluate((form) => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    });
    await registrations.toHaveCount(1);
    await expect(page.getByRole("button", { name: "Creating account…" })).toBeDisabled();
    await expect(page.getByRole("checkbox")).toBeDisabled();
    finish();
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Account already exists");
    await expect(page.getByRole("button", { name: "Create account" })).toBeEnabled();
    expect(registrations.count).toBe(1);
    // With an invite code no photo is sent, as on mobile.
    expect(registrations.bodies()[0]).toMatchObject({ inviteCode: "Abcdef1234" });
    expect(registrations.bodies()[0]).not.toHaveProperty("dcphIdPhotoPath");
    expect(invites.count).toBe(1);
  } finally {
    finish();
  }
});

for (const outcome of ["lost", "unreadable", "invalid-destination"] as const)
  test(`an uncertain ${outcome} registration is never sent twice and points to Sign in`, async ({
    page,
    api,
  }, info) => {
    const writes = expectRequests(page, "POST", "/api/auth/register");
    api.set({
      "GET /api/auth/invite": { json: { valid: true, message: "Valid" } },
      "POST /api/auth/register":
        outcome === "lost"
          ? { abort: "failed" }
          : outcome === "unreadable"
            ? { status: 200, contentType: "text/html", body: "unreadable" }
            : { json: { destination: "https://example.invalid/other" } },
    });
    await page.goto("/register?token=Abcdef1234");
    await details(page);
    await review(page);
    await page.getByRole("button", { name: "Create account" }).click();
    const heading = page.getByRole("heading", { name: "We couldn't confirm your registration" });
    await expect(heading).toBeFocused();
    await expectUnloadGuard(page, false);
    await expect(page.getByRole("alertdialog")).toHaveCount(0);
    // The form and its password are gone; nothing can be sent again.
    await expect(page.locator("form")).toHaveCount(0);
    expect(writes.count).toBe(1);
    if (outcome === "lost")
      await page.screenshot({
        path: info.outputPath("registration-uncertain.png"),
        fullPage: true,
      });
    await page.getByRole("main").getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

test("an invalid invite is stopped at its field; a valid one opens the member destination", async ({
  page,
  api,
}) => {
  let valid = false;
  const writes = expectRequests(page, "POST", "/api/auth/register");
  api.set({
    "GET /api/auth/invite": () => ({ json: { valid, message: "This invite is unavailable." } }),
    "POST /api/auth/register": { json: { destination: "/member" } },
  });
  // Isolate navigation from session issuance, which is covered by adapter tests.
  await page.route("**/member", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>Fixture member destination</h1>" }),
  );
  await page.goto("/register?token=Abcdef1234");
  await details(page);
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel(/^Or an invite code/)).toHaveAccessibleDescription(
    /This invite is unavailable\./,
  );
  await expect(page.getByLabel(/^Or an invite code/)).toBeFocused();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByLabel(/^First name/).fill(" Juan ");
  await page.getByLabel(/^Last name/).fill(" Dela Cruz ");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  valid = true;
  await review(page);
  await expect(page.getByRole("main")).toContainText("Juan Dela Cruz");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/member$/);
  expect(writes.count).toBe(1);
  // The version of the terms the review step links to (legal.dart kCurrentTermsVersion).
  expect(writes.bodies()[0]).toMatchObject({
    fullName: "Juan Dela Cruz",
    acceptedTermsVersion: CURRENT_TERMS_VERSION,
  });
  expect(CURRENT_TERMS_VERSION).toBe("2026-11-11");
  expect(writes.bodies()[0]).not.toHaveProperty("firstName");
  expect(writes.bodies()[0]).not.toHaveProperty("lastName");
});

test("the terms must be accepted, and Terms and Privacy open in a new tab", async ({
  page,
  context,
  api,
}) => {
  api.set({ "GET /api/auth/invite": { json: { valid: true, message: "Valid" } } });
  const registrations = expectRequests(page, "POST", "/api/auth/register");
  await page.goto("/register?token=Abcdef1234");
  await details(page);
  await page.getByRole("button", { name: "Continue" }).click();
  const agreement = page.getByRole("checkbox", {
    name: "I agree to the Terms of Service and the Privacy Policy.",
  });
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(agreement).toHaveAccessibleDescription(
    "Accept the Terms of Service and Privacy Policy to continue.",
  );
  expect(registrations.count).toBe(0);
  await agreement.focus();
  await page.keyboard.press("Space");
  await expect(agreement).toBeChecked();
  for (const [name, path] of [
    ["Terms of Service", "/terms-of-service"],
    ["Privacy Policy", "/privacy-policy"],
  ]) {
    const link = page.locator("form").getByRole("link", { name, exact: true });
    await expect(link).toHaveAttribute("href", path);
    await expect(link).toHaveAttribute("target", "_blank");
    const [document] = await Promise.all([context.waitForEvent("page"), link.click()]);
    await expect(document.getByRole("heading", { name, level: 1 })).toBeVisible();
    await document.close();
  }
  await expect(agreement).toBeChecked();
});

test("invite errors distinguish length, format and backend refusal", async ({ page, api }) => {
  const invites = expectRequests(page, "GET", "/api/auth/invite");
  api.set({
    "GET /api/auth/invite": {
      json: { valid: false, message: "This invite code has already been used." },
    },
  });
  await page.goto("/register");
  await details(page);
  const field = page.getByLabel(/^Or an invite code/);
  await expect(field).toHaveAttribute("maxlength", "10");
  for (const [code, message] of [
    [
      "ZZZZZZZZZZ",
      "Invite codes use only letters and numbers, with at least one uppercase letter, one lowercase letter and one number.",
    ],
    ["AbCd1", "Invite codes have 10 characters. You entered 5."],
    ["AbCdE12345", "This invite code has already been used."],
  ]) {
    await field.fill(code);
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(page.locator("#inviteCode-error")).toHaveText(message);
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toHaveAttribute("aria-describedby", "inviteCode-hint inviteCode-error");
    await expect(field).toBeFocused();
    if (code === "ZZZZZZZZZZ") {
      await expect(page.getByText(/Invite codes have 10 characters/)).toHaveCount(0);
    }
  }
  expect(invites.count).toBe(1);
});

test("invite hint contacts open safely in new tabs", async ({ page, context, guards }) => {
  guards.allowHost("www.facebook.com");
  await context.route("https://www.facebook.com/**", (route) =>
    route.fulfill({ contentType: "text/html", body: "<h1>Fixture contact</h1>" }),
  );
  await page.goto("/register");
  await details(page);
  await expect(page.locator("#inviteCode-hint")).toHaveText(
    "Contact Renier Express on Facebook to receive an invite code: Renier Alvarez (opens in a new tab) or Nette Flores (opens in a new tab).",
  );
  for (const [name, href] of [
    ["Renier Alvarez", "https://www.facebook.com/renier.alvarez.1"],
    ["Nette Flores", "https://www.facebook.com/borjnethe"],
  ]) {
    const link = page.getByRole("link", { name: `${name} (opens in a new tab)`, exact: true });
    await expect(link).toHaveAttribute("class", "text-link");
    await expect(link).toHaveAttribute("href", href);
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await link.focus();
    const popup = context.waitForEvent("page");
    await page.keyboard.press("Enter");
    const contact = await popup;
    await expect(contact).toHaveURL(href);
    await expect(contact.getByRole("heading", { name: "Fixture contact" })).toBeVisible();
    expect(await contact.evaluate(() => window.opener === null)).toBe(true);
    await contact.close();
  }
});
