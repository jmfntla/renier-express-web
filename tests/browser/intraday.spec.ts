import { fixtureDay, fixtureLongDate } from "./support/dates";
import {
  test,
  expect,
  expectRequests,
  factories,
  signInAs,
  backendBooking,
  fillParcel,
  expectStep,
  nextStep,
  parcelToReview,
  SENT_PARCEL,
} from "./support";
import type { Page } from "@playwright/test";

const enabled = process.env.TEST_INTRADAY_V1 !== "false";
const settings = factories.settings({ deliveryFeePhp: 175.5 });
const pickup = factories.address({
  id: "pickup",
  label: "Home",
  formattedAddress: "Pickup address",
  latitude: 14.55,
  longitude: 121.02,
  addressType: "sender",
  placeId: null,
  personName: null,
  contactNumber: null,
  notes: null,
  isDefault: false,
});
const recipient = factories.address({
  ...pickup,
  id: "recipient",
  label: "Office",
  formattedAddress: "Recipient address",
  // About 400 m from the pickup: the backend rejects the same place.
  latitude: 14.553,
  longitude: 121.022,
  addressType: "recipient",
  personName: "Recipient",
  contactNumber: "09123456789",
});
const order = factories.orderDetailOf({
  id: "same-day-1",
  referenceCode: "RE-20301001-0001",
  currentStatus: "order_placed",
  paymentOnDelivery: false,
  codAmount: 0,
  deliveryFeeAmount: 175.5,
  totalCollectionAmount: 175.5,
  intradayExpiresAt: "2030-10-01T08:10:00Z",
  recipientName: "Recipient",
  recipientContact: "09123456789",
  pickupAddress: "Pickup address",
  dropoffAddress: "Recipient address",
  preferredPickupDate: fixtureDay(1),
  preferredDeliveryDate: fixtureDay(2),
  createdAt: "2030-10-01T08:00:00Z",
  itemDescription: "Parcel",
  history: [],
});
const createdOrder = factories.intradayCreatedOf({
  id: order.id,
  referenceCode: order.referenceCode,
  currentStatus: order.currentStatus,
  deliveryFeeAmount: 175.5,
  codAmount: 0,
  totalCollectionAmount: 175.5,
  intradayExpiresAt: "2030-10-01T08:10:00Z",
});

test.beforeEach(async ({ context, api }) => {
  await signInAs(context);
  api.set({
    "GET /api/customer/addresses": { json: [pickup, recipient] },
    "GET /api/customer/settings": { json: settings },
    // The same-day order page reads rider tracking.
    "GET /api/customer/bookings/:id/tracking": {
      json: factories.tracking({ available: false, rider: null, location: null }),
    },
  });
});

async function prepare(page: Page) {
  await page.goto("/member/bookings/new");
  await page.getByLabel("Same-day pickup", { exact: true }).check();
  await page.getByRole("combobox", { name: "Delivery address" }).click();
  await page.getByRole("option", { name: /^Office/ }).click();
  await nextStep(page);
  await page.getByLabel("What are you sending?").fill("Parcel");
  await fillParcel(page);
  await nextStep(page);
  await nextStep(page);
  await expectStep(page, "Review");
}

test("same-day is the second choice card while scheduled booking stays the default", async ({
  page,
}) => {
  await page.goto("/member/bookings/new");
  if (!enabled) {
    await expect(page.getByLabel("Same-day pickup", { exact: true })).toHaveCount(0);
    return;
  }
  await expect(page.getByLabel("Scheduled pickup", { exact: true })).toBeChecked();
  await expect(page.getByLabel("Same-day pickup", { exact: true })).toBeEnabled();
  await expect(
    page.getByText("A nearby rider collects it today. Closes at 8:00 PM."),
  ).toBeVisible();
});

test("switching service keeps the chosen dates and sends nothing", async ({ page }) => {
  test.skip(!enabled, "Same-day booking is turned off (TEST_INTRADAY_V1=false).");
  const scheduled = expectRequests(page, "POST", "/api/customer/bookings");
  const sameDay = expectRequests(page, "POST", "/api/customer/bookings/intraday");
  await page.goto("/member/bookings/new");
  await page.getByRole("combobox", { name: "Delivery address" }).click();
  await page.getByRole("option", { name: /^Office/ }).click();
  await nextStep(page);
  await parcelToReview(page);
  await page.getByRole("button", { name: "Edit schedule" }).click();
  await page.getByLabel(/^Pickup date/).fill(fixtureDay(3));
  await page.getByLabel(/^Delivery date/).fill(fixtureDay(4));
  await page.getByLabel("Delivery time (optional)").selectOption("evening");
  await nextStep(page);
  await page.getByRole("button", { name: "Edit addresses" }).click();
  await page.getByLabel("Same-day pickup", { exact: true }).check();
  await nextStep(page);
  // Same-day: pickup is today, no time window.
  await expect(page.getByRole("region", { name: "Schedule" })).toContainText("PickupToday, ");
  await expect(page.getByRole("region", { name: "Schedule" })).not.toContainText("Delivery time");
  await expect(page.getByRole("button", { name: "Send pickup request" })).toBeVisible();
  await page.getByRole("button", { name: "Edit schedule" }).click();
  await expect(page.getByLabel(/^Pickup date/)).toHaveCount(0);
  await expect(page.getByText(/^Today, /)).toBeVisible();
  await expect(page.getByLabel("Delivery time (optional)")).toHaveCount(0);
  await nextStep(page);
  await page.getByRole("button", { name: "Edit addresses" }).click();
  await page.getByLabel("Scheduled pickup", { exact: true }).check();
  await nextStep(page);
  await page.getByRole("button", { name: "Edit schedule" }).click();
  await expect(page.getByLabel(/^Pickup date/)).toHaveValue(fixtureDay(3));
  await expect(page.getByLabel(/^Delivery date/)).toHaveValue(fixtureDay(4));
  await expect(page.getByLabel("Delivery time (optional)")).toHaveValue("evening");
  expect(scheduled.count + sameDay.count).toBe(0);
});

test("one same-day request opens the order waiting for a rider, then shows it accepted", async ({
  page,
  api,
}) => {
  test.skip(!enabled, "Same-day booking is turned off (TEST_INTRADAY_V1=false).");
  await page.clock.install();
  let accepted = false;
  const requests = expectRequests(page, "POST", "/api/customer/bookings/intraday");
  const capacityReads = expectRequests(page, "GET", "/api/customer/ai/capacity/:date");
  api.set({
    "POST /api/customer/bookings/intraday": backendBooking({ json: createdOrder }),
    "GET /api/customer/bookings/same-day-1": () => ({
      json: accepted
        ? {
            ...order,
            currentStatus: "confirmed",
            intradayExpiresAt: null,
            history: [
              {
                id: "accepted",
                toStatus: "confirmed",
                createdAt: "2030-10-01T08:02:00Z",
                remarks: "Intra-day insertion accepted by rider",
              },
            ],
          }
        : { ...order, intradayExpiresAt: new Date(Date.now() + 600_000).toISOString() },
    }),
  });
  await prepare(page);
  // The form reads capacity for the scheduled dates; sending same-day does not.
  const readsBefore = capacityReads.count;
  await page.getByRole("button", { name: "Send pickup request" }).click();
  await expect(page).toHaveURL(/\/member\/bookings\/same-day-1$/);
  await expect(page.getByRole("heading", { name: "Waiting for a rider", level: 1 })).toBeVisible();
  await expect(page.getByText(/The rider has until/)).toBeVisible();
  accepted = true;
  // The waiting order is read every 10 seconds.
  await page.clock.fastForward(11000);
  await expect(page.getByText("A rider accepted your same-day pickup.")).toBeVisible();
  await requests.toHaveBodies([
    {
      pickupAddress: pickup.formattedAddress,
      pickupLatitude: 14.55,
      pickupLongitude: 121.02,
      dropoffAddress: recipient.formattedAddress,
      dropoffLatitude: 14.553,
      dropoffLongitude: 121.022,
      recipientName: "Recipient",
      recipientContact: "09123456789",
      // The delivery date the member chose is kept, as in the app.
      preferredDeliveryDate: fixtureDay(2),
      itemDescription: "Parcel",
      ...SENT_PARCEL,
      paymentOnDelivery: false,
      codAmount: 0,
    },
  ]);
  expect(capacityReads.count).toBe(readsBefore);
});

test("a same-day request needs the parcel size and weight, within the limits", async ({
  page,
  api,
}) => {
  test.skip(!enabled, "Same-day booking is turned off (TEST_INTRADAY_V1=false).");
  const requests = expectRequests(page, "POST", "/api/customer/bookings/intraday");
  api.set({
    "POST /api/customer/bookings/intraday": backendBooking({ json: createdOrder }),
    "GET /api/customer/bookings/same-day-1": { json: order },
  });
  await prepare(page);
  await page.getByRole("button", { name: "Edit parcel" }).click();
  await page.getByLabel("Length (cm)").fill("");
  await page.getByLabel("Weight (kg)").fill("2.5");
  await nextStep(page);
  await expectStep(page, "Parcel");
  await expect(page.getByText("Length is required.")).toBeVisible();
  await expect(page.getByText("Weight is 2.5 kg. The maximum is 2 kg.")).toBeVisible();
  await expect(page.getByLabel("Length (cm)")).toBeFocused();
  expect(requests.count).toBe(0);
  await fillParcel(page);
  await nextStep(page);
  await page.getByRole("button", { name: "Send pickup request" }).click();
  await expect(page).toHaveURL(/\/member\/bookings\/same-day-1$/);
  await requests.toHaveCount(1);
  expect(requests.bodies()[0]).toMatchObject(SENT_PARCEL);
});

for (const reason of ["declined: Route full", "timed out; queued for next-day batching"]) {
  test(`a request that was ${reason.split(/[:;]/)[0]} says the pickup moved`, async ({
    page,
    api,
  }) => {
    test.skip(!enabled, "Same-day booking is turned off (TEST_INTRADAY_V1=false).");
    api.set({
      "GET /api/customer/bookings/same-day-1": {
        json: {
          ...order,
          intradayExpiresAt: null,
          currentStatus: "confirmed",
          preferredPickupDate: fixtureDay(2),
          preferredDeliveryDate: fixtureDay(2),
          history: [
            {
              id: "fallback",
              toStatus: "confirmed",
              createdAt: "2030-10-01T08:11:00Z",
              remarks: `Intra-day insertion ${reason}`,
            },
          ],
        },
      },
    });
    await page.goto("/member/bookings/same-day-1");
    await expect(page.getByText("No rider accepted in time.")).toBeVisible();
    await expect(page.getByText(`Pickup moved to ${fixtureLongDate(2)}.`)).toBeVisible();
  });
}

test("a no-rider refusal keeps the form and switches to a scheduled pickup to book", async ({
  page,
  api,
}) => {
  test.skip(!enabled, "Same-day booking is turned off (TEST_INTRADAY_V1=false).");
  const requests = expectRequests(page, "POST", "/api/customer/bookings/intraday");
  api.set({
    "POST /api/customer/bookings/intraday": {
      status: 409,
      // renier-express intraday.service.ts refusal when no rider is close enough.
      json: {
        message:
          "Riders are out today, but none is close enough to your pickup address right now. Please try again in a few minutes or book a pickup for tomorrow.",
      },
    },
  });
  await prepare(page);
  await page.getByRole("button", { name: "Send pickup request" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "Riders are out today, but none is close enough",
  );
  await expect(page.getByLabel("Scheduled pickup", { exact: true })).toBeChecked();
  await expect(page.getByLabel("Scheduled pickup", { exact: true })).toBeFocused();
  await expectStep(page, "Addresses");
  await nextStep(page);
  await expectStep(page, "Review");
  await expect(page.getByRole("region", { name: "Addresses" })).toContainText(
    "Same-day pickupRiders are out today",
  );
  await expect(page.getByRole("region", { name: "Parcel" })).toContainText("ItemParcel");
  await expect(page.getByRole("region", { name: "Schedule" })).toContainText(
    `Pickup${fixtureLongDate(1)}`,
  );
  await expect(page.getByRole("button", { name: "Book delivery" })).toBeEnabled();
  await requests.toHaveCount(1);
});

test("a lost same-day response is never resent", async ({ page, api }) => {
  test.skip(!enabled, "Same-day booking is turned off (TEST_INTRADAY_V1=false).");
  const requests = expectRequests(page, "POST", "/api/customer/bookings/intraday");
  api.set({ "POST /api/customer/bookings/intraday": { abort: "failed" } });
  await prepare(page);
  await page.getByRole("button", { name: "Send pickup request" }).click();
  await expect(
    page.getByText("We couldn't confirm whether your booking went through."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Send pickup request" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "Edit addresses" })).toBeDisabled();
  await requests.toHaveCount(1);
});

test("same-day pickup is closed after the daily cutoff", async ({ page, api }) => {
  test.skip(!enabled, "Same-day booking is turned off (TEST_INTRADAY_V1=false).");
  api.set({
    "GET /api/customer/settings": {
      json: factories.settings({
        ...settings,
        isPastCutoff: true,
        earliestBookablePickupDate: fixtureDay(2),
      }),
    },
  });
  await page.goto("/member/bookings/new");
  await expect(page.getByLabel("Same-day pickup", { exact: true })).toBeDisabled();
  await expect(
    page.getByText("Same-day pickup closes at 8:00 PM (Philippine time). Book a scheduled pickup."),
  ).toBeVisible();
  await expect(page.getByLabel("Scheduled pickup", { exact: true })).toBeChecked();
});
