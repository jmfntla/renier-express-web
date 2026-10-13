import { test, expect, type Page } from "@playwright/test";
const profile = {
  id: "fixture-avatar",
  fullName: "Test Member",
  email: "member@example.invalid",
  contactNumber: "09123456789",
  role: "member",
  registrationStatus: "approved",
  isActive: true,
  createdAt: "2026-09-01T00:00:00Z",
};
// Real PNG decoded by the browser, converted to JPEG by the product.
async function photo(page: Page) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const context = canvas.getContext("2d")!;
    context.fillStyle = "#d33f49";
    context.fillRect(0, 0, 64, 64);
    return canvas.toDataURL("image/png").split(",")[1];
  });
  return { name: "photo.png", mimeType: "image/png", buffer: Buffer.from(base64, "base64") };
}
test.beforeEach(async ({ context, page }) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-avatar",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.route("**/api/auth/session", (route) => route.fulfill({ json: { profile } }));
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: 0 } }),
  );
  await page.route("**/api/customer/bookings/summary", (route) =>
    route.fulfill({
      json: {
        total: 0,
        active: 0,
        completed: 0,
        cancelled: 0,
        returnedToSender: 0,
        needsAttention: 0,
      },
    }),
  );
});
test("photo previews locally, cancels without upload and saves one JPEG", async ({
  page,
}, info) => {
  let writes = 0;
  await page.route("**/api/profile-photo", (route) => {
    writes++;
    expect(route.request().headers()["content-type"]).toContain("multipart/form-data");
    expect(route.request().postDataBuffer()!.toString("latin1")).toContain("image/jpeg");
    return route.fulfill({ json: { profile } });
  });
  await page.goto("/member/profile");
  const input = page.getByLabel("Change profile photo", { exact: true });
  await input.setInputFiles(await photo(page));
  await expect(page.getByRole("img", { name: "New profile photo preview" })).toBeVisible();
  await expect(input).toHaveValue(/photo\.png$/);
  expect(writes).toBe(0);
  await page.getByRole("button", { name: "Cancel photo change" }).click();
  await expect(page.getByRole("img", { name: "New profile photo preview" })).toHaveCount(0);
  await expect(input).toHaveValue("");
  await input.setInputFiles(await photo(page));
  await expect(page.getByRole("button", { name: "Save photo", exact: true })).toBeEnabled();
  await page.screenshot({ path: info.outputPath("avatar-preview.png"), fullPage: true });
  await page.getByRole("button", { name: "Save photo", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Profile photo updated.");
  expect(writes).toBe(1);
  await expect(input).toHaveValue("");
});
test("invalid files show errors and uncertain saves cannot be repeated", async ({ page }) => {
  let writes = 0;
  await page.route("**/api/profile-photo", (route) => {
    writes++;
    return route.fulfill({ status: 503, json: { message: "Unavailable" } });
  });
  await page.goto("/member/profile");
  const input = page.getByLabel("Change profile photo", { exact: true });
  await input.setInputFiles({
    name: "bad.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not an image"),
  });
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Choose a JPEG");
  await input.setInputFiles(await photo(page));
  await page.getByRole("button", { name: "Save photo", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText("may have been saved");
  await expect(page.getByRole("button", { name: "Save photo", exact: true })).toBeDisabled();
  await expect(input).toBeDisabled();
  expect(writes).toBe(1);
});

test("save stays locked while the upload is in flight", async ({ page }) => {
  let finish!: () => void;
  let writes = 0;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  await page.route("**/api/profile-photo", async (route) => {
    writes++;
    await pending;
    await route.fulfill({ json: { profile } });
  });
  await page.goto("/member/profile");
  await page.getByLabel("Change profile photo", { exact: true }).setInputFiles(await photo(page));
  await page.getByRole("button", { name: "Save photo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saving photo..." })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Cancel photo change" })).toBeDisabled();
  await expect(page.getByLabel("Change profile photo", { exact: true })).toBeDisabled();
  expect(writes).toBe(1);
  finish();
  await expect(page.getByRole("status")).toContainText("Profile photo updated.");
});
