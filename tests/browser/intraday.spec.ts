import { test, expect, type Page } from "@playwright/test";

const enabled = process.env.TEST_INTRADAY_V1 !== "false";
const settings = {
  deliveryFeePhp: 175.5,
  cutoffTime: "20:00",
  isPastCutoff: false,
  earliestBookablePickupDate: "2030-10-01",
  coverageAreas: [{ name: "Test area", latitude: 14.55, longitude: 121.02, radiusKm: 10 }],
};
const pickup = {
  id: "pickup",
  label: "Home",
  formattedAddress: "Pickup address",
  latitude: 14.55,
  longitude: 121.02,
  addressType: "sender",
};
const recipient = {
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
};
const order = {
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
  preferredPickupDate: "2030-10-01",
  preferredDeliveryDate: "2030-10-02",
  createdAt: "2030-10-01T08:00:00Z",
  itemDescription: "Parcel",
  history: [],
};

test.beforeEach(async ({ page, context }) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-intraday",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.route("**/api/customer/addresses", (route) =>
    route.fulfill({ json: [pickup, recipient] }),
  );
  await page.route("**/api/customer/settings", (route) => route.fulfill({ json: settings }));
});
async function review(page: Page) {
  await page.goto("/member/bookings/new");
  await page.getByLabel("Request same-day pickup", { exact: true }).check();
  await page.getByLabel("Saved pickup address").selectOption("pickup");
  await page.getByLabel("Saved recipient address").selectOption("recipient");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("What are you sending?").fill("Parcel");
  await expect(page.getByLabel("Pickup date", { exact: true })).toHaveCount(0);
  await page.getByLabel("Delivery date", { exact: true }).fill("2030-10-02");
  await page.getByRole("button", { name: "Review booking" }).click();
}

test("same-day option is gated while scheduled booking remains available", async ({ page }) => {
  await page.goto("/member/bookings/new");
  await expect(page.getByLabel("Request same-day pickup", { exact: true })).toHaveCount(
    enabled ? 1 : 0,
  );
  await expect(page.getByRole("button", { name: "Continue", exact: true })).toBeVisible();
});

test("switching modes preserves scheduled dates and does not send a booking", async ({ page }) => {
  test.skip(!enabled);
  let writes = 0;
  await page.route("**/api/customer/bookings**", (route) => {
    if (route.request().method() === "POST") writes++;
    return route.fulfill({ json: {} });
  });
  await page.route("**/api/customer/ai/capacity/*", (route) =>
    route.fulfill({
      json: {
        date: "2030-10-02",
        remainingCapacity: 10,
        totalCapacity: 10,
        usedCapacity: 0,
        source: "configured",
      },
    }),
  );
  await review(page);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByLabel("Schedule a delivery", { exact: true }).check();
  await page.getByLabel("Pickup date", { exact: true }).fill("2030-10-01");
  await page.getByLabel("Delivery date", { exact: true }).fill("2030-10-02");
  await page.getByLabel("Preferred time window").selectOption("morning");
  await page.getByLabel("Request same-day pickup", { exact: true }).check();
  await expect(page.getByLabel("Pickup date", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("Delivery date", { exact: true })).toHaveValue("2030-10-02");
  await page.getByLabel("Schedule a delivery", { exact: true }).check();
  await expect(page.getByLabel("Pickup date", { exact: true })).toHaveValue("2030-10-01");
  await expect(page.getByLabel("Delivery date", { exact: true })).toHaveValue("2030-10-02");
  await expect(page.getByLabel("Preferred time window")).toHaveValue("morning");
  expect(writes).toBe(0);
});

test("one same-day request shows pending then accepted status on the same order", async ({
  page,
}, info) => {
  test.skip(!enabled);
  let writes = 0,
    accepted = false,
    capacityReads = 0;
  await page.route("**/api/customer/ai/capacity/*", (route) => {
    capacityReads++;
    return route.abort();
  });
  await page.route("**/api/customer/bookings/intraday", (route) => {
    writes++;
    expect(route.request().postDataJSON()).toEqual({
      pickupAddress: pickup.formattedAddress,
      pickupLatitude: 14.55,
      pickupLongitude: 121.02,
      dropoffAddress: recipient.formattedAddress,
      dropoffLatitude: 14.553,
      dropoffLongitude: 121.022,
      recipientName: "Recipient",
      recipientContact: "09123456789",
      preferredDeliveryDate: "2030-10-02",
      itemDescription: "Parcel",
      paymentOnDelivery: false,
      codAmount: 0,
    });
    return route.fulfill({ json: { order } });
  });
  await page.route("**/api/customer/bookings/same-day-1", (route) =>
    route.fulfill({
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
        : order,
    }),
  );
  await review(page);
  await page.getByRole("button", { name: "Send pickup request" }).click();
  await expect(page.getByRole("heading", { name: "Pickup request sent" })).toBeFocused();
  await expect(page.getByText("Requested delivery", { exact: true }).locator("..")).toContainText(
    "2030-10-02",
  );
  await expect(page.getByRole("heading", { name: "Waiting for rider response" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("same-day-pending.png"), fullPage: true });
  accepted = true;
  await page.getByRole("button", { name: "Refresh request status" }).click();
  await expect(
    page.getByText("Your same-day pickup was accepted.", { exact: false }),
  ).toBeVisible();
  await page.getByRole("link", { name: "View booking" }).click();
  await expect(page).toHaveURL(/\/member\/bookings\/same-day-1$/);
  await expect(
    page.getByText("Your same-day pickup was accepted.", { exact: false }),
  ).toBeVisible();
  expect(writes).toBe(1);
  expect(capacityReads).toBe(0);
});

for (const reason of ["declined: Route full", "timed out; queued for next-day batching"]) {
  test(`saved request reflects ${reason} without a replacement booking`, async ({ page }) => {
    test.skip(!enabled);
    let fallback = false,
      writes = 0;
    await page.route("**/api/customer/bookings/intraday", (route) => {
      writes++;
      return route.fulfill({ json: { order } });
    });
    await page.route("**/api/customer/bookings/same-day-1", (route) =>
      route.fulfill({
        json: fallback
          ? {
              ...order,
              intradayExpiresAt: null,
              currentStatus: "confirmed",
              preferredPickupDate: "2030-10-02",
              preferredDeliveryDate: "2030-10-02",
              history: [
                {
                  id: "fallback",
                  toStatus: "confirmed",
                  createdAt: "2030-10-01T08:11:00Z",
                  remarks: `Intra-day insertion ${reason}`,
                },
              ],
            }
          : order,
      }),
    );
    await review(page);
    await page.getByRole("button", { name: "Send pickup request" }).click();
    await expect(page.getByRole("heading", { name: "Waiting for rider response" })).toBeVisible();
    fallback = true;
    await page.getByRole("button", { name: "Refresh request status" }).click();
    await expect(page.getByRole("heading", { name: "Pickup rescheduled" })).toBeVisible();
    await expect(page.getByText("Pickup: 2030-10-02.", { exact: false })).toBeVisible();
    expect(writes).toBe(1);
  });
}

test("no-rider response preserves the draft and allows an explicit scheduled choice", async ({
  page,
}) => {
  test.skip(!enabled);
  await page.route("**/api/customer/bookings/intraday", (route) =>
    route.fulfill({
      status: 409,
      // renier-express intraday.service.ts refusal when no rider is close enough.
      json: {
        message:
          "Riders are out today, but none is close enough to your pickup address right now. Please try again in a few minutes or book a pickup for tomorrow.",
      },
    }),
  );
  await review(page);
  await page.getByRole("button", { name: "Send pickup request" }).click();
  await expect(
    page.getByText("Riders are out today, but none is close enough", { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Pickup request sent" })).toHaveCount(0);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await page.getByLabel("Schedule a delivery", { exact: true }).check();
  await expect(page.getByLabel("What are you sending?")).toHaveValue("Parcel");
  await expect(page.getByLabel("Pickup date", { exact: true })).toBeVisible();
});

test("lost response cannot resend the same-day request", async ({ page }) => {
  test.skip(!enabled);
  let writes = 0;
  await page.route("**/api/customer/bookings/intraday", (route) => {
    writes++;
    return route.abort();
  });
  await review(page);
  await page.getByRole("button", { name: "Send pickup request" }).click();
  await expect(page.getByRole("link", { name: "Check your orders" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Send pickup request" })).toBeDisabled();
  await expect(page.getByLabel("Schedule a delivery", { exact: true })).toBeDisabled();
  expect(writes).toBe(1);
});

test("same-day pickup is closed after the daily cutoff", async ({ page }) => {
  test.skip(!enabled);
  await page.unroute("**/api/customer/settings");
  await page.route("**/api/customer/settings", (route) =>
    route.fulfill({
      json: { ...settings, isPastCutoff: true, earliestBookablePickupDate: "2030-10-02" },
    }),
  );
  await page.goto("/member/bookings/new");
  const sameDay = page.getByLabel("Request same-day pickup", { exact: true });
  await expect(sameDay).toBeDisabled();
  await expect(
    page.getByText("Same-day pickup closes at the daily 20:00 cutoff.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByLabel("Schedule a delivery", { exact: true })).toBeChecked();
});
