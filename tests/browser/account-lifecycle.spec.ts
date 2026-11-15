// Download my data (renier-express ec8d1e6) and the account deletion request
// (5bfbc9b, account_deletion_screen.dart). Fixture answers only; nothing is
// written to a real backend.
import { readFile } from "node:fs/promises";
import {
  test,
  expect,
  expectNoHorizontalScroll,
  expectRequests,
  factories,
  signInAs,
} from "./support";

const SHOTS = process.env.P2D_SHOTS_DIR;
const none = { body: "null", contentType: "application/json" };
const exported = {
  profile: { fullName: "Test Member", email: "member@example.invalid" },
  addresses: [],
  bookings: [{ referenceCode: "RE-1042" }],
  notifications: [],
};

/** Review screenshots (P2D_SHOTS_DIR): desktop at 1440 px, phone at 390 px. */
async function shot(page: import("@playwright/test").Page, name: string, project: string) {
  if (!SHOTS) return;
  if (project === "desktop") await page.setViewportSize({ width: 1440, height: 900 });
  await page.screenshot({ path: `${SHOTS}/${name}-${project}.png`, fullPage: true });
}

test("review screenshots of saved addresses and preferences", async ({
  page,
  context,
  api,
}, info) => {
  test.skip(!SHOTS, "Only when P2D_SHOTS_DIR is set.");
  await signInAs(context);
  const home = factories.address();
  api.set({ "GET /api/customer/addresses": { json: [home] } });
  await page.goto("/member/saved-addresses");
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await shot(page, "saved-addresses", info.project.name);
  await page.getByRole("button", { name: "Delete Home" }).click();
  await expect(page.getByRole("alertdialog")).toBeVisible();
  await shot(page, "saved-addresses-delete", info.project.name);
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await page.goto("/member/saved-addresses/new?type=pickup");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("Pick this address on the map before saving.")).toBeVisible();
  await shot(page, "saved-address-new", info.project.name);
  await page.goto("/member/saved-addresses/pickup-1/edit");
  await expect(page.getByRole("heading", { name: "Edit Home" })).toBeVisible();
  await shot(page, "saved-address-edit", info.project.name);
});

test.describe("Download my data", () => {
  test("saves the export as a dated JSON file and says it is ready", async ({
    page,
    context,
    api,
  }, info) => {
    await signInAs(context);
    const reads = expectRequests(page, "GET", "/api/customer/me/export");
    api.set({ "GET /api/customer/me/export": { json: exported } });
    await page.goto("/member/profile");
    const account = page.getByRole("region", { name: "Your account" });
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      account.getByRole("button", { name: "Download my data" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/^renier-my-data-\d{4}-\d{2}-\d{2}\.json$/);
    const file = info.outputPath("export.json");
    await download.saveAs(file);
    expect(JSON.parse(await readFile(file, "utf8"))).toEqual(exported);
    await expect(account.getByRole("status")).toHaveText(
      `Your data is ready: ${download.suggestedFilename()}`,
    );
    await reads.toHaveCount(1);
    // Account data never goes to browser storage.
    const stored = await page.evaluate(() => [
      ...Object.values(localStorage),
      ...Object.values(sessionStorage),
    ]);
    expect(stored.join(" ")).not.toContain("RE-1042");
    await expectNoHorizontalScroll(page);
    await shot(page, "profile", info.project.name);
  });

  test("shows the backend message when the export fails, and can try again", async ({
    page,
    context,
    api,
  }) => {
    await signInAs(context);
    api.set({
      "GET /api/customer/me/export": { status: 503, json: { message: "The service is down." } },
    });
    await page.goto("/member/profile");
    const account = page.getByRole("region", { name: "Your account" });
    const button = account.getByRole("button", { name: "Download my data" });
    await button.click();
    await expect(account.getByRole("alert")).toHaveText("The service is down.");
    await expect(button).toBeEnabled();
    api.set({ "GET /api/customer/me/export": { json: exported } });
    const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
    expect(download.suggestedFilename()).toMatch(/\.json$/);
    await expect(account.getByRole("alert")).toHaveCount(0);
  });
});

test.describe("Delete account", () => {
  test("Profile links to the request page, which explains what happens", async ({
    page,
    context,
    api,
  }, info) => {
    await signInAs(context);
    api.set({ "GET /api/customer/me/deletion-request": none });
    await page.goto("/member/profile");
    await page
      .getByRole("region", { name: "Your account" })
      .getByRole("link", { name: "Delete account" })
      .click();
    await expect(page).toHaveURL(/\/member\/delete-account$/);
    await expect(page.getByRole("heading", { name: "Delete account", level: 1 })).toBeVisible();
    await expect(page.getByRole("main")).toContainText(
      "Your name, contact details, saved addresses and sign-in will be removed. Booking records are kept as required by law.",
    );
    await expect(page.getByRole("textbox", { name: "Current password" })).toBeVisible();
    await expectNoHorizontalScroll(page);
    await shot(page, "delete-account", info.project.name);
  });

  test("the current password is required, and a wrong one shows the backend message", async ({
    page,
    context,
    api,
  }) => {
    await signInAs(context);
    const sends = expectRequests(page, "POST", "/api/customer/me/deletion-request");
    api.set({
      "GET /api/customer/me/deletion-request": none,
      "POST /api/customer/me/deletion-request": {
        status: 401,
        json: { message: "Current password is incorrect" },
      },
    });
    await page.goto("/member/delete-account");
    await page.getByRole("button", { name: "Request deletion" }).click();
    const password = page.getByRole("textbox", { name: "Current password" });
    await expect(password).toHaveAccessibleDescription(/Current password is required\./);
    await expect(password).toBeFocused();
    expect(sends.count).toBe(0);
    await password.fill("wrong-password");
    await page.getByRole("button", { name: "Request deletion" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Request account deletion?" });
    await expect(dialog).toContainText("An administrator will review your request within 30 days.");
    await dialog.getByRole("button", { name: "Send request" }).click();
    await expect(page.getByRole("main").getByRole("alert")).toHaveText(
      "Current password is incorrect",
    );
    await sends.toHaveCount(1);
  });

  test("a sent request shows as pending with the reason and password sent once", async ({
    page,
    context,
    api,
  }, info) => {
    await signInAs(context);
    let current: unknown = null;
    const sends = expectRequests(page, "POST", "/api/customer/me/deletion-request");
    api.set({
      "GET /api/customer/me/deletion-request": () => (current ? { json: current } : none),
      "POST /api/customer/me/deletion-request": ({ body }) => {
        current = factories.deletionRequest({
          reason: (body as { reason?: string }).reason ?? null,
        });
        return { json: current };
      },
    });
    await page.goto("/member/delete-account");
    const reason = page.getByLabel(/^Reason/);
    await expect(reason).toHaveAttribute("maxlength", "500");
    await reason.fill("I moved away.");
    await page.getByRole("textbox", { name: "Current password" }).fill("Malolos2026#");
    await page.getByRole("button", { name: "Request deletion" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Send request" }).click();
    await expect(page.getByRole("heading", { name: "Deletion requested" })).toBeVisible();
    await expect(page.getByRole("main")).toContainText(
      "An administrator will review it within 30 days.",
    );
    await sends.toHaveBodies([{ currentPassword: "Malolos2026#", reason: "I moved away." }]);
    await expectNoHorizontalScroll(page);
    await shot(page, "delete-account-pending", info.project.name);
  });

  test("a pending request can be cancelled; keeping it sends nothing", async ({
    page,
    context,
    api,
  }) => {
    await signInAs(context);
    let current = factories.deletionRequest();
    const cancels = expectRequests(page, "DELETE", "/api/customer/me/deletion-request");
    api.set({
      "GET /api/customer/me/deletion-request": () => ({ json: current }),
      "DELETE /api/customer/me/deletion-request": () => {
        current = factories.deletionRequest({
          status: "cancelled",
          decidedAt: "2026-11-12T03:00:00Z",
        });
        return { json: current };
      },
    });
    await page.goto("/member/delete-account");
    await expect(page.getByText(/Deletion requested on Nov 10\./)).toBeVisible();
    await page.getByRole("button", { name: "Cancel request" }).click();
    const dialog = page.getByRole("alertdialog", { name: "Cancel your deletion request?" });
    await expect(dialog).toContainText("Your account will stay as it is.");
    await dialog.getByRole("button", { name: "Keep request" }).click();
    expect(cancels.count).toBe(0);
    await page.getByRole("button", { name: "Cancel request" }).click();
    await dialog.getByRole("button", { name: "Cancel request" }).click();
    await expect(page.getByText("You cancelled your last request on Nov 12.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Request deletion" })).toBeVisible();
    await cancels.toHaveCount(1);
  });

  test("a rejected request shows the administrator's note and can be sent again", async ({
    page,
    context,
    api,
  }, info) => {
    await signInAs(context);
    api.set({
      "GET /api/customer/me/deletion-request": {
        json: factories.deletionRequest({
          status: "rejected",
          decidedAt: "2026-11-12T03:00:00Z",
          decisionNote: "You have an order that is not delivered yet.",
        }),
      },
    });
    await page.goto("/member/delete-account");
    await expect(
      page.getByRole("heading", { name: "Your last request was not approved" }),
    ).toBeVisible();
    await expect(page.getByText("You have an order that is not delivered yet.")).toBeVisible();
    await expect(page.getByRole("button", { name: "Request deletion" })).toBeVisible();
    await expectNoHorizontalScroll(page);
    await shot(page, "delete-account-rejected", info.project.name);
  });

  test("an approved request says so", async ({ page, context, api }) => {
    await signInAs(context);
    api.set({
      "GET /api/customer/me/deletion-request": {
        json: factories.deletionRequest({ status: "approved", decidedAt: "2026-11-12T03:00:00Z" }),
      },
    });
    await page.goto("/member/delete-account");
    await expect(page.getByRole("heading", { name: "Your request was approved" })).toBeVisible();
    await expect(page.getByText(/approved on Nov 12/)).toBeVisible();
  });

  test("a failed read offers Try again", async ({ page, context, api }) => {
    await signInAs(context);
    api.set({
      "GET /api/customer/me/deletion-request": { status: 503, json: { message: "Unavailable" } },
    });
    await page.goto("/member/delete-account");
    await expect(page.getByRole("main").getByRole("alert")).toContainText("Unavailable");
    api.set({ "GET /api/customer/me/deletion-request": none });
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("button", { name: "Request deletion" })).toBeVisible();
  });

  test("a pending member can open the page and ask", async ({ page, context, api }) => {
    await signInAs(context, "pending");
    api.set({ "GET /api/customer/me/deletion-request": none });
    await page.goto("/member/delete-account");
    await expect(page).toHaveURL(/\/member\/delete-account$/);
    await expect(page.getByRole("heading", { name: "Delete account", level: 1 })).toBeVisible();
    await expect(page.getByRole("textbox", { name: "Current password" })).toBeVisible();
  });
});
