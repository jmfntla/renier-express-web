import { fixtureDay } from "./support/dates";
// WEB-A11Y-02: after the initial navigation, every interaction uses real keys.
// Address creation/map interactions are covered by location-picker.test.tsx.
import { addDays, manilaToday } from "@/lib/format";
import type { Locator, Page } from "@playwright/test";
import {
  test,
  expect,
  tab,
  signInAs,
  factories,
  expectRequests,
  FIXTURE_PASSWORD,
  PARCEL,
  SENT_PARCEL,
  backendBooking,
} from "./support";

async function tabUntil(page: Page, target: Locator, limit = 80) {
  await expect(target).toBeVisible();
  for (let index = 0; index < limit; index++) {
    if (await target.evaluate((element) => element === document.activeElement)) return;
    await tab(page);
  }
  throw new Error(
    `Control was not reached after ${limit} Tab presses: ${await target.ariaSnapshot()}`,
  );
}
async function activate(page: Page, target: Locator) {
  await tabUntil(page, target);
  await page.keyboard.press("Enter");
}
async function type(page: Page, target: Locator, value: string) {
  await tabUntil(page, target);
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type(value);
}
// Native date fields have month, day and year segments (en-US). WebKit moves to
// the next segment when the separator is typed; Chromium moves on by itself once
// a segment is complete, and would skip one on a separator or arrow key.
async function date(page: Page, target: Locator, value: string) {
  await tabUntil(page, target);
  const engine = page.context().browser()?.browserType().name();
  const [year, month, day] = value.split("-");
  if (engine === "webkit" && process.platform !== "darwin") {
    // Linux WebKit (WPE, used only in CI) has no segmented date field. Type the
    // ISO date; if the field still ignores typing, set it directly and say so.
    await page.keyboard.press("ControlOrMeta+A");
    await page.keyboard.type(value);
    if ((await target.inputValue()) !== value) {
      test.info().annotations.push({
        type: "keyboard",
        description: `Linux WebKit date field ignored typing; ${value} set directly. Keyboard date entry is covered on macOS WebKit and Chromium.`,
      });
      await target.fill(value);
    }
  } else {
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    const typed = engine === "chromium" ? `${month}${day}${year}` : `${month}/${day}/${year}`;
    await page.keyboard.type(typed);
  }
  await expect(target).toHaveValue(value);
}

const pickup = factories.address();
const recipient = factories.address({
  id: "recipient-1",
  label: "Office",
  formattedAddress: "Test recipient address",
  addressType: "recipient",
  latitude: 14.553,
  longitude: 121.022,
  personName: "Test Recipient",
  contactNumber: "09123456789",
});

test("sign in using only the keyboard keeps the requested destination", async ({ page }) => {
  await page.goto("/login?returnTo=%2Fmember%2Forders");
  await type(page, page.getByLabel("Email", { exact: true }), "member@example.invalid");
  await type(page, page.getByLabel("Password", { exact: true }), FIXTURE_PASSWORD);
  await activate(page, page.getByRole("button", { name: "Sign in", exact: true }));
  await expect(page).toHaveURL(/\/member\/orders$/);
});

for (const sameDay of [false, true]) {
  test(`${sameDay ? "same-day" : "scheduled"} booking using only the keyboard`, async ({
    page,
    context,
    api,
  }) => {
    test.skip(sameDay && process.env.TEST_INTRADAY_V1 === "false", "Same-day feature is disabled.");
    await signInAs(context);
    const endpoint = sameDay ? "/api/customer/bookings/intraday" : "/api/customer/bookings";
    const writes = expectRequests(page, "POST", endpoint);
    api.set({
      "GET /api/customer/addresses": { json: [pickup, recipient] },
      [`POST ${endpoint}`]: backendBooking({
        json: sameDay
          ? factories.intradayCreatedOf({
              ...factories.bookingCreatedOf(),
              currentStatus: "order_placed",
              intradayExpiresAt: "2030-10-01T08:10:00Z",
            })
          : factories.bookingCreatedOf(),
      }),
      "GET /api/customer/bookings/:id": {
        json: factories.orderDetailOf({
          id: "order-new",
          currentStatus: "order_placed",
          intradayExpiresAt: "2030-10-01T08:10:00Z",
        }),
      },
    });
    await page.goto("/member/bookings/new");
    if (sameDay) {
      await tabUntil(page, page.getByLabel("Scheduled pickup", { exact: true }));
      await page.keyboard.press("ArrowRight");
      await expect(page.getByLabel("Same-day pickup", { exact: true })).toBeChecked();
    }
    // The saved Home pickup is preselected; the recipient is chosen from the search.
    await expect(page.getByRole("group", { name: "Pickup address" })).toContainText("Home");
    const delivery = page.getByRole("combobox", { name: "Delivery address" });
    await type(page, delivery, "Office");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    await expect(page.getByRole("group", { name: "Delivery address" })).toContainText("Office");
    const next = page.getByRole("button", { name: "Next" });
    await activate(page, next);
    await expect(page.locator("#booking-step-title")).toHaveText(/Parcel$/);
    await type(page, page.getByLabel("What are you sending?"), "Keyboard parcel");
    await type(page, page.getByLabel("Length (cm)"), PARCEL.length);
    await type(page, page.getByLabel("Width (cm)"), PARCEL.width);
    await type(page, page.getByLabel("Height (cm)"), PARCEL.height);
    await type(page, page.getByLabel("Weight (kg)"), PARCEL.weight);
    await activate(page, next);
    if (!sameDay) {
      await date(page, page.getByLabel(/^Delivery date/), fixtureDay(3));
      await tabUntil(page, page.getByLabel("Delivery time"));
      await page.keyboard.type("Afternoon");
      await expect(page.getByLabel("Delivery time")).toHaveValue("afternoon");
    }
    await activate(page, next);
    await expect(page.locator("#booking-step-title")).toHaveText(/Review$/);
    await activate(
      page,
      page.getByRole("button", { name: sameDay ? "Send pickup request" : "Book delivery" }),
    );
    await expect(page).toHaveURL(/\/member\/bookings\/order-new$/);
    await writes.toHaveCount(1);
    expect(writes.bodies()[0]).toMatchObject({
      itemDescription: "Keyboard parcel",
      ...SENT_PARCEL,
      recipientName: "Test Recipient",
      ...(sameDay
        ? {}
        : { preferredDeliveryDate: fixtureDay(3), timeWindowPreference: "afternoon" }),
    });
  });
}

for (const action of ["cancel", "reschedule"] as const) {
  test(`${action} an order using only the keyboard`, async ({ page, context, api }) => {
    await signInAs(context);
    // An order due in the past moves its delivery to tomorrow; the pickup is left as it is.
    const newDate = addDays(manilaToday(), 1);
    let order = factories.orderDetailOf({
      preferredPickupDate: "2026-10-01",
      preferredDeliveryDate: "2026-10-02",
    });
    const writes = expectRequests(page, "PATCH", `/api/customer/bookings/order-1/${action}`);
    api.set({
      "GET /api/customer/bookings/order-1": () => ({ json: order }),
      "GET /api/customer/ai/capacity/:date": ({ params }) => ({
        json: factories.capacity({ date: params.date }),
      }),
      [`PATCH /api/customer/bookings/order-1/${action}`]: () => {
        order = factories.orderDetailOf({
          ...order,
          ...(action === "cancel"
            ? { currentStatus: "cancelled" }
            : { preferredDeliveryDate: newDate }),
        });
        return { json: action === "cancel" ? { id: order.id, currentStatus: "cancelled" } : order };
      },
    });
    await page.goto("/member/bookings/order-1");
    const opener = page.getByRole("button", {
      name: action === "cancel" ? "Cancel booking" : "Reschedule",
      exact: true,
    });
    await activate(page, opener);
    await page.keyboard.press("Escape");
    await expect(opener).toBeFocused();
    await page.keyboard.press("Enter");
    if (action === "reschedule")
      await date(page, page.getByRole("dialog").getByLabel("Delivery date"), newDate);
    await activate(
      page,
      action === "cancel"
        ? page.getByRole("alertdialog").getByRole("button", { name: "Cancel booking" })
        : page.getByRole("dialog").getByRole("button", { name: "Reschedule" }),
    );
    await expect(page.getByRole("main").getByRole("status").first()).toContainText(
      action === "cancel" ? "Booking cancelled." : "Booking rescheduled.",
    );
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
    await writes.toHaveBodies([action === "cancel" ? {} : { deliveryDate: newDate }]);
  });
}

test("inbox mark all read, delete and Escape using only the keyboard", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context);
  let items = [factories.notification()];
  const reads = expectRequests(page, "PATCH", "/api/customer/notifications/notice-1/read");
  const readAll = expectRequests(page, "PATCH", "/api/customer/notifications/read/all");
  const deletes = expectRequests(page, "DELETE", "/api/customer/notifications/notice-1");
  api.set({
    "GET /api/customer/notifications": () => ({ json: items }),
    "PATCH /api/customer/notifications/read/all": () => {
      items = items.map((item) => ({ ...item, isRead: true }));
      return { json: 1 };
    },
    "DELETE /api/customer/notifications/notice-1": () => {
      items = [];
      return { json: true };
    },
  });
  await page.goto("/member");
  const bell = page.getByRole("button", { name: /Notifications/ });
  await activate(page, bell);
  await activate(page, page.getByRole("button", { name: "Mark all as read", exact: true }));
  await readAll.toHaveCount(1);
  expect(reads.count).toBe(0);
  await expect(page.getByRole("button", { name: "Mark all as read" })).toHaveCount(0);
  await activate(
    page,
    page.getByRole("button", { name: "Delete notification: Delivery update", exact: true }),
  );
  await deletes.toHaveCount(1);
  await expect(page.getByText("No notifications yet")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Notifications" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(bell).toBeFocused();
});

test("saved address edit and delete using only the keyboard", async ({ page, context, api }) => {
  await signInAs(context);
  let items = [pickup];
  const edits = expectRequests(page, "PATCH", "/api/customer/addresses/pickup-1");
  const deletes = expectRequests(page, "DELETE", "/api/customer/addresses/pickup-1");
  api.set({
    "GET /api/customer/addresses": () => ({ json: items }),
    "PATCH /api/customer/addresses/pickup-1": ({ body }) => {
      items = [factories.address({ ...pickup, ...(body as object) })];
      return { json: items[0] };
    },
    "DELETE /api/customer/addresses/pickup-1": () => {
      items = [];
      return { json: { deleted: true } };
    },
  });
  await page.goto("/member/saved-addresses");
  await activate(page, page.getByRole("link", { name: "Edit Home" }));
  await type(page, page.getByLabel(/^Label/), "Main home");
  await activate(page, page.getByRole("button", { name: "Save address", exact: true }));
  await expect(page.getByRole("heading", { name: "Main home" })).toBeVisible();
  await edits.toHaveCount(1);
  expect(edits.bodies()[0]).toMatchObject({ label: "Main home", isDefault: false });
  await activate(page, page.getByRole("button", { name: "Delete Main home" }));
  // The confirmation opens on Cancel, as the app asks first.
  const dialog = page.getByRole("alertdialog", { name: "Delete Main home?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await activate(page, dialog.getByRole("button", { name: "Delete", exact: true }));
  await deletes.toHaveCount(1);
  await expect(page.getByRole("status").filter({ hasText: "Main home deleted." })).toBeFocused();
  await expect(page.getByText("No pickup addresses yet.")).toBeVisible();
});

test("profile edit using only the keyboard", async ({ page, context, api }) => {
  const member = await signInAs(context);
  const writes = expectRequests(page, "PATCH", "/api/customer/me/profile");
  api.set({
    "PATCH /api/customer/me/profile": ({ body }) => ({
      json: factories.profile({ ...member, ...(body as object) }),
    }),
  });
  await page.goto("/member/profile");
  await type(page, page.getByLabel("Full name", { exact: true }), "Keyboard Member");
  await type(page, page.getByLabel("Mobile number", { exact: true }), "09171234567");
  await activate(page, page.getByRole("button", { name: "Save changes", exact: true }));
  await expect(
    page.getByRole("status").filter({ hasText: "Your details were saved." }),
  ).toBeVisible();
  await writes.toHaveBodies([{ fullName: "Keyboard Member", contactNumber: "09171234567" }]);
});
