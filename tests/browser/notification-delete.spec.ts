import { test, expect, expectRequests, factories, pressEnterOn, signInAs, tab } from "./support";

test.beforeEach(async ({ context }) => {
  await signInAs(context);
});

test("deleting one notification preserves the others and restores focus", async ({
  page,
  api,
}, info) => {
  let items = ["first", "second"].map((id) =>
    factories.notification({ id, title: `${id} delivery update`, body: "Test notification" }),
  );
  const deletes = expectRequests(page, "DELETE", "/api/customer/notifications/:id");
  api.set({
    "GET /api/customer/notifications": () => ({ json: items }),
    "DELETE /api/customer/notifications/:id": ({ params }) => {
      items = items.filter((item) => item.id !== params.id);
      return { json: true };
    },
  });
  await page.goto("/member/notifications");
  await page
    .getByRole("article")
    .filter({ hasText: "first delivery update" })
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Delete notification?" });
  await expect(dialog).toContainText("first delivery update");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.screenshot({ path: info.outputPath("notification-confirmation.png"), fullPage: true });
  await tab(page);
  await expect(
    dialog.getByRole("button", { name: "Delete notification", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article")).toContainText("second delivery update");
  await expect(page.getByRole("heading", { name: "Notifications", exact: true })).toBeFocused();
  await deletes.toHaveCount(1);
  expect(new URL(deletes.requests[0].url()).pathname).toBe("/api/customer/notifications/first");
});

test("notification deletion supports cancellation, failure recovery and clear-all scope", async ({
  page,
  api,
}) => {
  let items = [factories.notification({ id: "notice-delete", body: "Test notification" })];
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const deleteOne = expectRequests(page, "DELETE", "/api/customer/notifications/notice-delete");
  const deleteAll = expectRequests(page, "DELETE", "/api/customer/notifications");
  api.set({
    "GET /api/customer/notifications": () => ({ json: items }),
    "DELETE /api/customer/notifications/notice-delete": async () => {
      await held;
      return { status: 503, json: { message: "Delete could not be completed." } };
    },
    "DELETE /api/customer/notifications": () => {
      items = [];
      return { json: 1 };
    },
  });
  await page.goto("/member/notifications");
  const trigger = page.getByRole("button", { name: "Delete", exact: true });
  // Opened from the keyboard, as focus returns to the opener: WebKit does not
  // focus a button clicked with the mouse.
  await pressEnterOn(trigger);
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Delivery update");
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(deleteOne.count).toBe(0);
  await pressEnterOn(trigger);
  try {
    await dialog.getByRole("button", { name: "Delete notification", exact: true }).click();
    await deleteOne.toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Deleting..." })).toBeDisabled();
    release();
    await expect(dialog.getByRole("alert")).toContainText("Delete could not be completed");
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(trigger).toBeFocused();
    await page.getByRole("button", { name: "Clear all", exact: true }).click();
    await expect(dialog).toContainText("including ones not shown on this page");
    await expect(dialog.getByRole("alert")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Delete all notifications" }).click();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole("heading", { name: "No notifications" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Notifications", exact: true })).toBeFocused();
    expect(deleteOne.count + deleteAll.count).toBe(2);
    expect(deleteAll.count).toBe(1);
  } finally {
    release();
  }
});
