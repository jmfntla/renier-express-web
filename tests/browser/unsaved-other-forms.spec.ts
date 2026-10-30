import { test, expect, factories, signInAs } from "./support";
import { addDays, manilaToday } from "@/lib/format";
import { expectUnloadGuard } from "./support/unsaved-changes";

test("sign-in input leaves for registration without a discard dialog", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Testing123!");
  await expectUnloadGuard(page, false);
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL(/\/register$/);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("email confirmation code guards Home navigation", async ({ context, page }) => {
  await signInAs(context, "unconfirmed");
  await page.goto("/member/profile");
  await page.locator("#confirm-email-code").fill("123");
  await page.getByRole("link", { name: "Home", exact: true }).click();
  await expect(page.getByRole("alertdialog", { name: "Discard your changes?" })).toBeVisible();
});

test("a delivery rating is unsaved until submitted", async ({ context, page, api }) => {
  await signInAs(context);
  api.set({
    "GET /api/customer/bookings/:id": {
      json: factories.orderDetailOf({
        id: "rated-order",
        currentStatus: "delivered",
        canRate: true,
        rating: null,
      }),
    },
  });
  await page.goto("/member/bookings/rated-order");
  await expectUnloadGuard(page, false);
  await page.getByLabel("Comment (optional)").fill("Careful delivery");
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page.getByRole("alertdialog", { name: "Discard your changes?" })).toBeVisible();
});

test("reschedule date changes guard browser Back; cancelling the date clears it", async ({
  context,
  page,
  api,
}) => {
  await signInAs(context);
  const today = manilaToday();
  api.set({
    "GET /api/customer/bookings/:id": {
      json: factories.orderDetailOf({
        id: "date-order",
        currentStatus: "confirmed",
        preferredPickupDate: addDays(today, 3),
        preferredDeliveryDate: addDays(today, 4),
      }),
    },
    "GET /api/customer/ai/capacity/:date": ({ params }) => ({
      json: factories.capacity({ date: params.date }),
    }),
  });
  await page.goto("/member/bookings/date-order");
  await page.getByRole("button", { name: "Change date", exact: true }).click();
  const reschedule = page.getByRole("dialog", {
    name: "Choose a new delivery date",
    exact: true,
  });
  await reschedule.getByLabel("New delivery date", { exact: true }).fill(addDays(today, 10));
  await expectUnloadGuard(page, true);
  await page.evaluate(() => history.back());
  const dialog = page.getByRole("alertdialog", { name: "Discard your changes?" });
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await reschedule.getByRole("button", { name: "Keep current date", exact: true }).click();
  await expectUnloadGuard(page, false);
});
