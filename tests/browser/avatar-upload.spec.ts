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
// Upload on select, as mobile's profile_avatar.dart does. The file input is
// hidden; "Change photo" opens it, and tests set its file directly.
const fileInput = (page: Page) => page.locator("input[type=file]");

test("choosing a photo uploads one JPEG straight away", async ({ page, api }, info) => {
  const writes = expectRequests(page, "POST", "/api/profile-photo");
  api.set({
    "POST /api/profile-photo": async ({ request }) => {
      expect(await request.headerValue("content-type")).toContain("multipart/form-data");
      expect(request.postDataBuffer()!.toString("latin1")).toContain("image/jpeg");
      return { json: { profile } };
    },
  });
  await page.goto("/member/profile");
  const change = page.getByRole("button", { name: "Change photo" });
  await expect(change).toHaveAccessibleDescription("JPEG, PNG or WebP, up to 20 MB.");
  const chooser = page.waitForEvent("filechooser");
  await change.click();
  await (await chooser).setFiles(await photo(page));
  await expect(
    page.getByRole("status").filter({ hasText: "Profile photo updated." }),
  ).toBeVisible();
  await writes.toHaveCount(1);
  await expect(fileInput(page)).toHaveValue("");
  await page.screenshot({ path: info.outputPath("avatar.png"), fullPage: true });
});

test("a wrong file is refused before upload, and a lost upload is checked, not resent", async ({
  page,
  api,
}) => {
  const writes = expectRequests(page, "POST", "/api/profile-photo");
  api.set({ "POST /api/profile-photo": { status: 503, json: { message: "Unavailable" } } });
  await page.goto("/member/profile");
  await fileInput(page).setInputFiles({
    name: "bad.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("not an image"),
  });
  const details = page.getByRole("region", { name: "Your details" });
  await expect(details.getByRole("alert")).toContainText("Choose a JPEG, PNG or WebP image");
  expect(writes.count).toBe(0);
  await fileInput(page).setInputFiles(await photo(page));
  await expect(details.getByRole("alert")).toContainText("We couldn't confirm the upload.");
  await expect(details.getByRole("button", { name: "Change photo" })).toHaveCount(0);
  await details.getByRole("button", { name: "Check photo" }).click();
  await expect(details.getByRole("status")).toContainText("This is your saved photo.");
  await expect(details.getByRole("button", { name: "Change photo" })).toBeEnabled();
  await writes.toHaveCount(1);
});

test("Change photo stays locked while the upload is in flight", async ({ page, api }) => {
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
  await fileInput(page).setInputFiles(await photo(page));
  await expect(page.getByRole("button", { name: "Saving photo…" })).toBeDisabled();
  expect(writes.count).toBe(1);
  finish();
  await expect(
    page.getByRole("status").filter({ hasText: "Profile photo updated." }),
  ).toBeVisible();
});
