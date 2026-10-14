import { test, expect, expectRequests, signInAs } from "./support";
import type { Page } from "@playwright/test";

let profile: Awaited<ReturnType<typeof signInAs>>;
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
test.beforeEach(async ({ context, api }) => {
  profile = await signInAs(context);
  api.set({ "GET /api/auth/session": () => ({ json: { profile } }) });
});
test("photo previews locally, cancels without upload and saves one JPEG", async ({
  page,
  api,
}, info) => {
  const writes = expectRequests(page, "POST", "/api/profile-photo");
  api.set({
    "POST /api/profile-photo": async ({ request }) => {
      expect(await request.headerValue("content-type")).toContain("multipart/form-data");
      expect(request.postDataBuffer()!.toString("latin1")).toContain("image/jpeg");
      return { json: { profile } };
    },
  });
  await page.goto("/member/profile");
  const input = page.getByLabel("Change profile photo", { exact: true });
  await input.setInputFiles(await photo(page));
  await expect(page.getByRole("img", { name: "New profile photo preview" })).toBeVisible();
  await expect(input).toHaveValue(/photo\.png$/);
  expect(writes.count).toBe(0);
  await page.getByRole("button", { name: "Cancel photo change" }).click();
  await expect(page.getByRole("img", { name: "New profile photo preview" })).toHaveCount(0);
  await expect(input).toHaveValue("");
  await input.setInputFiles(await photo(page));
  await expect(page.getByRole("button", { name: "Save photo", exact: true })).toBeEnabled();
  await page.screenshot({ path: info.outputPath("avatar-preview.png"), fullPage: true });
  await page.getByRole("button", { name: "Save photo", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Profile photo updated.");
  await writes.toHaveCount(1);
  await expect(input).toHaveValue("");
});
test("invalid files show errors and uncertain saves cannot be repeated", async ({ page, api }) => {
  const writes = expectRequests(page, "POST", "/api/profile-photo");
  api.set({ "POST /api/profile-photo": { status: 503, json: { message: "Unavailable" } } });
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
  await writes.toHaveCount(1);
});

test("save stays locked while the upload is in flight", async ({ page, api }) => {
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const writes = expectRequests(page, "POST", "/api/profile-photo");
  api.set({
    "POST /api/profile-photo": async () => {
      await pending;
      return { json: { profile } };
    },
  });
  await page.goto("/member/profile");
  await page.getByLabel("Change profile photo", { exact: true }).setInputFiles(await photo(page));
  await page.getByRole("button", { name: "Save photo", exact: true }).click();
  await expect(page.getByRole("button", { name: "Saving photo..." })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Cancel photo change" })).toBeDisabled();
  await expect(page.getByLabel("Change profile photo", { exact: true })).toBeDisabled();
  expect(writes.count).toBe(1);
  finish();
  await expect(page.getByRole("status")).toContainText("Profile photo updated.");
});
