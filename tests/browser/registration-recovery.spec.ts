import { test, expect, expectRequests } from "./support";
import type { Page } from "@playwright/test";

async function fill(page: Page) {
  await page.getByLabel("Full name", { exact: true }).fill("Test Member");
  await page.getByLabel("Mobile number", { exact: true }).fill("09123456789");
  await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Testing123!");
  await page.getByLabel("Confirm password", { exact: true }).fill("Testing123!");
  await page.getByRole("checkbox").check();
}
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

test("photo converts locally, can be removed, and a failed upload preserves the form", async ({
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
    "POST /api/auth/register": {
      status: 409,
      json: { message: "Check your account details." },
    },
  });
  await page.goto("/register");
  await fill(page);
  const input = page.getByLabel("Choose your DCPH ID photo");
  const file = await png(page);
  await input.setInputFiles(file);
  const preview = page.getByRole("img", { name: "Selected DCPH ID" });
  await expect(preview).toBeVisible();
  expect(
    await preview.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]),
  ).toEqual([2200, 1100]);
  expect(uploads.count).toBe(0);
  await page.getByRole("button", { name: "Remove photo" }).click();
  await expect(preview).toHaveCount(0);
  await expect(input).toHaveValue("");
  await input.setInputFiles(file);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Photo upload is unavailable.",
  );
  await expect(page.getByLabel("Full name", { exact: true })).toHaveValue("Test Member");
  await expect(preview).toBeVisible();
  expect(registrations.count).toBe(0);
  await page.screenshot({
    path: info.outputPath("registration-upload-recovery.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Check your account details.",
  );
  expect(uploads.count).toBe(2);
  expect(registrations.count).toBe(1);
  // A definite registration rejection can be corrected without uploading the same image again.
  await page.getByLabel("Email", { exact: true }).fill("corrected@example.invalid");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await registrations.toHaveCount(2);
  expect(uploads.count).toBe(2);
});

test("invalid images recover and a stale decode cannot replace the current selection", async ({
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
  const input = page.getByLabel("Choose your DCPH ID photo");
  await input.setInputFiles({
    name: "bad.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("bad"),
  });
  await expect(page.locator("form").getByRole("alert")).toContainText("Choose a JPEG, PNG or WebP");
  await input.setInputFiles({ name: "bad.png", mimeType: "image/png", buffer: Buffer.from("bad") });
  await expect(page.locator("form").getByRole("alert")).toContainText("Cannot open this image");
  await input.setInputFiles(await png(page, "slow.png", 100, 100));
  await expect(page.getByRole("status")).toHaveText("Preparing image...");
  await input.setInputFiles(await png(page, "current.png", 80, 40));
  const preview = page.getByRole("img", { name: "Selected DCPH ID" });
  await expect(preview).toBeVisible();
  const currentUrl = await preview.getAttribute("src");
  await page.evaluate(() => (window as unknown as { releasePhoto: () => void }).releasePhoto());
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { photoDecoded: boolean }).photoDecoded))
    .toBe(true);
  await expect(preview).toHaveAttribute("src", currentUrl!);
  expect(
    await preview.evaluate((image: HTMLImageElement) => [image.naturalWidth, image.naturalHeight]),
  ).toEqual([80, 40]);
  await page.getByRole("radio", { name: "Invite code", exact: true }).check();
  await page.getByRole("radio", { name: "DCPH ID photo", exact: true }).check();
  await expect(preview).toHaveCount(0);
  await expect(input).toHaveValue("");
});

test("simultaneous submits send one invite validation and one registration", async ({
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
    "GET /api/auth/invite": async () => {
      await pending;
      return { json: { valid: true, message: "Valid" } };
    },
    "POST /api/auth/register": {
      status: 409,
      json: { message: "Account already exists. Sign in." },
    },
  });
  await page.goto("/register?token=Abcdef1234");
  await fill(page);
  await page.locator("form").evaluate((form) => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
  await invites.toHaveCount(1);
  await expect(page.getByRole("button", { name: "Creating account..." })).toBeDisabled();
  await expect(page.getByLabel("Email", { exact: true })).toBeDisabled();
  finish();
  await expect(page.locator("form").getByRole("alert")).toContainText("Account already exists");
  await expect(page.getByRole("button", { name: "Create account", exact: true })).toBeEnabled();
  expect(registrations.count).toBe(1);
  expect(registrations.bodies()[0]).not.toHaveProperty("dcphIdPhotoPath");
  expect(invites.count).toBe(1);
});

for (const outcome of ["lost", "unreadable", "invalid-destination"] as const)
  test(`uncertain ${outcome} registration clears secrets and blocks a second account write`, async ({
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
    await fill(page);
    await page.getByRole("button", { name: "Create account", exact: true }).click();
    await expect(page.locator("form").getByRole("alert")).toContainText(
      "Your account may have been created",
    );
    await expect(page.getByRole("button", { name: "Create account", exact: true })).toBeDisabled();
    await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
    await expect(page.getByLabel("Confirm password", { exact: true })).toHaveValue("");
    await page
      .locator("form")
      .evaluate((form) =>
        form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })),
      );
    expect(writes.count).toBe(1);
    await expect(page.locator("form").getByRole("alert").locator("..")).toBeFocused();
    if (outcome === "lost")
      await page.screenshot({
        path: info.outputPath("registration-uncertain.png"),
        fullPage: true,
      });
    await page.getByRole("link", { name: "Sign in to check your account" }).click();
    await expect(page).toHaveURL(/\/login$/);
  });

test("invalid invite prevents creation, then a valid registration follows the returned member destination", async ({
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
  await fill(page);
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "This invite is unavailable.",
  );
  expect(writes.count).toBe(0);
  valid = true;
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page).toHaveURL(/\/member$/);
  expect(writes.count).toBe(1);
});

test("field validation releases the submit lock and focuses the first invalid field", async ({
  page,
}) => {
  const writes = expectRequests(page, "POST", "/api/auth/register");
  await page.goto("/register?token=Abcdef1234");
  await fill(page);
  await page.getByLabel("Email", { exact: true }).fill("invalid");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await expect(page.getByLabel("Email", { exact: true })).toBeFocused();
  await expect(page.getByLabel("Email", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByRole("button", { name: "Create account", exact: true })).toBeEnabled();
  expect(writes.count).toBe(0);
});
