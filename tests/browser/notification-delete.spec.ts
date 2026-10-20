import { test, expect, expectRequests, factories, pressEnterOn, signInAs } from "./support";

test.beforeEach(async ({ context }) => {
  await signInAs(context);
});

test("deleting one notification removes it at once and focuses the next row", async ({
  page,
  api,
}) => {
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
  const panel = page.getByRole("region", { name: "Notification inbox" });
  await pressEnterOn(
    panel.getByRole("button", { name: "Delete notification: first delivery update" }),
  );
  // No confirmation for one notification (mobile swipe-to-delete).
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(panel.getByRole("listitem")).toHaveCount(1);
  await expect(panel.getByRole("listitem")).toContainText("second delivery update");
  await expect(panel.getByRole("button", { name: /^second delivery update/ })).toBeFocused();
  await expect(panel.getByRole("status")).toHaveText("Notification deleted.");
  await deletes.toHaveCount(1);
  expect(new URL(deletes.requests[0].url()).pathname).toBe("/api/customer/notifications/first");
});

test("a failed delete puts the row back; Clear all confirms and survives Escape while pending", async ({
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
    "DELETE /api/customer/notifications/notice-delete": () => ({
      status: 503,
      json: { message: "Delete could not be completed." },
    }),
    "DELETE /api/customer/notifications": async () => {
      await held;
      items = [];
      return { json: 1 };
    },
  });
  await page.goto("/member/notifications");
  const panel = page.getByRole("region", { name: "Notification inbox" });
  await panel.getByRole("button", { name: "Delete notification: Delivery update" }).click();
  await expect(panel.getByRole("alert")).toHaveText("Delete could not be completed.");
  await expect(panel.getByRole("listitem")).toHaveCount(1);
  await deleteOne.toHaveCount(1);

  const clear = panel.getByRole("button", { name: "Clear all", exact: true });
  await pressEnterOn(clear);
  const dialog = page.getByRole("alertdialog", { name: "Clear all notifications?" });
  await expect(dialog).toContainText("including older ones not loaded yet");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(clear).toBeFocused();
  await pressEnterOn(clear);
  try {
    await dialog.getByRole("button", { name: "Clear all" }).click();
    await deleteAll.toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Clearing…" })).toBeDisabled();
    release();
    await expect(dialog).toBeHidden();
    await expect(panel.getByText("No notifications yet")).toBeVisible();
    await expect(panel.getByRole("heading", { name: "Notifications" })).toBeFocused();
    expect(deleteAll.count).toBe(1);
  } finally {
    release();
  }
});
