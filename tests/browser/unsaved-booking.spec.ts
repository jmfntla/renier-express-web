import {
  test,
  expect,
  factories,
  signInAs,
  pressEnterOn,
  nextStep,
  parcelToReview,
  tab,
  backendBooking,
  expectRequests,
} from "./support";
import { expectUnloadGuard } from "./support/unsaved-changes";

test.beforeEach(async ({ context, api }) => {
  await signInAs(context);
  api.set({
    "GET /api/customer/addresses": {
      json: [
        factories.address(),
        factories.address({
          id: "recipient",
          addressType: "recipient",
          label: "Grace",
          formattedAddress: "Test delivery address",
          personName: "Grace",
          contactNumber: "09123456789",
          latitude: 14.553,
          longitude: 121.022,
        }),
      ],
    },
    "GET /api/customer/settings": { json: factories.settings() },
    "GET /api/customer/ai/capacity/:date": ({ params }) => ({
      json: factories.capacity({ date: params.date }),
    }),
    "POST /api/customer/bookings": backendBooking({
      json: factories.bookingCreatedOf({ id: "saved-order" }),
    }),
    "GET /api/customer/bookings/:id": ({ params }) => ({
      json: factories.orderDetailOf({ id: params.id }),
    }),
  });
});

test("booking keeps edits and restores link focus; Discard opens Orders", async ({ page }) => {
  await page.goto("/member/bookings/new");
  await expect(
    page
      .getByRole("group", { name: "Pickup address", exact: true })
      .getByText("Test pickup address"),
  ).toBeVisible();
  await expectUnloadGuard(page, false);
  await page.getByRole("textbox", { name: "Recipient name", exact: true }).fill("Grace");
  await expectUnloadGuard(page, true);
  const orders = page
    .getByRole("navigation", { name: "Main" })
    .getByRole("link", { name: "Orders", exact: true });
  await pressEnterOn(orders);
  const dialog = page.getByRole("alertdialog", { name: "Discard your changes?" });
  await expect(dialog.getByRole("button", { name: "Keep editing" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(orders).toBeFocused();
  await expect(page.getByRole("textbox", { name: "Recipient name", exact: true })).toHaveValue(
    "Grace",
  );
  await pressEnterOn(orders);
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(orders).toBeFocused();
  await pressEnterOn(orders);
  await tab(page);
  await expect(dialog.getByRole("button", { name: "Discard", exact: true })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/member\/orders$/);
  await expectUnloadGuard(page, false);
});

test("restoring the original booking values leaves without a dialog", async ({ page }) => {
  await page.goto("/member/bookings/new");
  await expect(
    page
      .getByRole("group", { name: "Pickup address", exact: true })
      .getByText("Test pickup address"),
  ).toBeVisible();
  const name = page.getByRole("textbox", { name: "Recipient name", exact: true });
  await name.fill("Grace");
  await name.fill("");
  await expectUnloadGuard(page, false);
  await page.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page).toHaveURL(/\/member\/orders$/);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
});

test("a successful booking opens its order without a discard prompt", async ({ page }) => {
  const writes = expectRequests(page, "POST", "/api/customer/bookings");
  await page.goto("/member/bookings/new");
  await page.getByRole("combobox", { name: "Delivery address" }).click();
  await page.getByRole("option", { name: /^Grace/ }).click();
  await nextStep(page);
  await parcelToReview(page);
  await expectUnloadGuard(page, true);
  await page.getByRole("button", { name: /Book delivery/ }).click();
  await writes.toHaveCount(1);
  // The order page drops ?booked=1 once it has shown "Booking created".
  await expect(page).toHaveURL(/\/member\/bookings\/saved-order(\?booked=1)?$/);
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expectUnloadGuard(page, false);
});

test("navbar search asks before leaving a dirty booking", async ({ page }) => {
  await page.goto("/member/bookings/new");
  await page.getByRole("textbox", { name: "Recipient name", exact: true }).fill("Grace");
  const search = page.getByRole("searchbox", { name: "Search orders" });
  await search.fill("REF");
  await search.press("Enter");
  const dialog = page.getByRole("alertdialog");
  await dialog.getByRole("button", { name: "Discard", exact: true }).click();
  await expect(page).toHaveURL(/\/member\/orders\?search=REF$/);
});

test("sign-out asks before discarding a booking; Keep editing preserves it", async ({ page }) => {
  await page.goto("/member/bookings/new");
  await page.getByRole("textbox", { name: "Recipient name", exact: true }).fill("Grace");
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Sign out?", exact: true })
    .getByRole("button", { name: "Sign out", exact: true })
    .click();
  await page
    .getByRole("alertdialog", { name: "Discard your changes?" })
    .getByRole("button", { name: "Keep editing" })
    .click();
  await page
    .getByRole("dialog", { name: "Sign out?", exact: true })
    .getByRole("button", { name: "Stay signed in" })
    .click();
  await expect(page.getByRole("textbox", { name: "Recipient name", exact: true })).toHaveValue(
    "Grace",
  );
  await expectUnloadGuard(page, true);
});
