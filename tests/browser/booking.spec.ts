// Booking on one page (orders-and-booking.md §3, Figma screens 11 and 12).
// Addresses here come from saved addresses: the fixture build has no Maps key.
// Place search, the map picker and the save-address offer are covered in
// tests/unit/booking-form.test.tsx with a mocked Maps SDK.
import {
  test,
  expect,
  expectNoHorizontalScroll,
  expectRequests,
  factories,
  pressEnterOn,
  signInAs,
  backendBooking,
  fillParcel,
  SENT_PARCEL,
  type Handler,
} from "./support";
import type { Page } from "@playwright/test";

const settings = factories.settings({ deliveryFeePhp: 125 });
const office = factories.address({
  id: "pickup-office",
  label: "Office",
  formattedAddress: "Office pickup address",
  latitude: 14.56,
  longitude: 121.03,
  createdAt: "2026-08-01",
});
const home = factories.address({ id: "pickup-1", createdAt: "2026-09-01" });
const recipient = factories.address({
  id: "recipient-1",
  label: "Grace",
  formattedAddress: "Test recipient address",
  // About 400 m from the pickup: the backend rejects the same place.
  latitude: 14.553,
  longitude: 121.022,
  addressType: "recipient",
  personName: "Test Recipient",
  contactNumber: "09123456789",
  placeId: "place-office",
});
// Refuses a missing or oversized parcel with the backend's message, like the backend.
const created = (overrides: Parameters<typeof factories.bookingCreatedOf>[0] = {}): Handler =>
  backendBooking({ json: factories.bookingCreatedOf(overrides) });

test.beforeEach(async ({ context, api }) => {
  await signInAs(context);
  api.set({
    // Oldest first, as the backend returns them.
    "GET /api/customer/addresses": { json: [office, home, recipient] },
    "GET /api/customer/settings": { json: settings },
    "GET /api/customer/ai/capacity/:date": ({ params }) => ({
      json: factories.capacity({ date: params.date, remainingCapacity: 10 }),
    }),
    "GET /api/customer/bookings/:id": ({ params }) => ({
      json: factories.orderDetailOf({ id: params.id, referenceCode: "REF-NEW" }),
    }),
  });
});

async function chooseRecipient(page: Page) {
  await page.getByRole("combobox", { name: "Delivery address" }).click();
  await page.getByRole("option", { name: /^Grace/ }).click();
}

test("the saved Home pickup is preselected and a saved recipient fills the name and mobile", async ({
  page,
}) => {
  await page.goto("/member/bookings/new");
  const pickup = page.getByRole("group", { name: "Pickup address" });
  // Mobile's rule: a label with "home" or "default" wins over the oldest.
  await expect(pickup).toContainText("Home");
  await expect(pickup).toContainText("Test pickup address");
  await expect(page.getByText("Sender: Test Member · 0912 345 6789")).toBeVisible();
  await expect(page.locator("#pickup-date-hint")).toHaveText(
    "Bookings after 8:00 PM are picked up a day later.",
  );
  await expect(page.locator("#pickup-date")).toHaveAttribute("min", "2030-10-01");
  // Dates start from the settings: earliest pickup, delivery the day after.
  await expect(page.getByLabel(/^Pickup date/)).toHaveValue("2030-10-01");
  await expect(page.getByLabel(/^Delivery date/)).toHaveValue("2030-10-02");
  await expect(page.getByLabel("Delivery time (optional)")).toHaveValue("morning");
  await chooseRecipient(page);
  await expect(page.getByLabel("Recipient name")).toHaveValue("Test Recipient");
  await expect(page.getByLabel("Recipient mobile")).toHaveValue("09123456789");
  // Saved addresses get no save offer.
  await expect(page.getByLabel("Save recipient")).toHaveCount(0);
  await expect(page.getByLabel("Save pickup address")).toHaveCount(0);
  // Moving the pickup past the delivery moves the delivery to the next day.
  await page.getByLabel(/^Pickup date/).fill("2030-10-05");
  await expect(page.getByLabel(/^Delivery date/)).toHaveValue("2030-10-06");
  await expect(page.getByText("Space available.")).toBeVisible();
});

for (const cod of [false, true])
  test(`booking ${cod ? "with" : "without"} an item amount is sent once and opens the new order`, async ({
    page,
    api,
  }, info) => {
    const writes = expectRequests(page, "POST", "/api/customer/bookings");
    api.set({
      "POST /api/customer/bookings": created(
        cod ? { codAmount: 250.5, totalCollectionAmount: 375.5 } : {},
      ),
    });
    await page.goto("/member/bookings/new");
    await chooseRecipient(page);
    await page.getByLabel("What are you sending?").fill("Test parcel");
    await fillParcel(page);
    if (cod) {
      await page.getByRole("switch", { name: "Collect item payment on delivery" }).check();
      await page.getByLabel("Item amount (₱)").fill("250.50");
    }
    const summary = page.getByRole("complementary", { name: "Summary" });
    await expect(summary).toContainText("Delivery fee₱125.00");
    await expect(summary).toContainText(cod ? "Recipient pays₱375.50" : "Recipient pays₱125.00");
    await expect(summary).toContainText("Test Recipient · Test recipient address");
    await page.screenshot({ path: info.outputPath("booking.png"), fullPage: true });
    await summary.getByRole("button", { name: "Book delivery" }).click();
    await expect(page).toHaveURL(/\/member\/bookings\/order-new$/);
    await expect(page.getByRole("status").filter({ hasText: "Booking created." })).toBeVisible();
    await writes.toHaveBodies([
      {
        pickupAddress: "Test pickup address",
        pickupLat: 14.55,
        pickupLng: 121.02,
        dropoffAddress: "Test recipient address",
        dropoffLat: 14.553,
        dropoffLng: 121.022,
        recipientName: "Test Recipient",
        recipientContact: "09123456789",
        itemDescription: "Test parcel",
        ...SENT_PARCEL,
        preferredPickupDate: "2030-10-01",
        preferredDeliveryDate: "2030-10-02",
        timeWindowPreference: "morning",
        paymentOnDelivery: cod,
        codAmount: cod ? 250.5 : 0,
      },
    ]);
  });

test("problems show at their fields and focus moves to the first one; nothing is sent", async ({
  page,
}) => {
  const writes = expectRequests(page, "POST", "/api/customer/bookings");
  await page.goto("/member/bookings/new");
  await page.getByRole("button", { name: "Book delivery" }).click();
  await expect(page.getByRole("combobox", { name: "Delivery address" })).toBeFocused();
  await expect(page.getByText("Choose the delivery address.")).toBeVisible();
  await expect(page.getByText("Enter the recipient's name.")).toBeVisible();
  await expect(page.getByText("Describe what you are sending.")).toBeVisible();
  await expect(page.getByText("Length is required.")).toBeVisible();
  await expect(page.getByText("Weight is required.")).toBeVisible();
  await expect(page.getByLabel("Recipient mobile")).toHaveAttribute("aria-invalid", "true");
  await chooseRecipient(page);
  await page.getByRole("switch", { name: "Collect item payment on delivery" }).check();
  await page.getByRole("button", { name: "Book delivery" }).click();
  await expect(page.getByLabel("What are you sending?")).toBeFocused();
  await page.getByLabel("What are you sending?").fill("Parcel");
  await page.getByRole("button", { name: "Book delivery" }).click();
  await expect(page.getByLabel("Length (cm)")).toBeFocused();
  await fillParcel(page);
  await page.getByRole("button", { name: "Book delivery" }).click();
  await expect(page.getByLabel("Item amount (₱)")).toBeFocused();
  await expect(
    page.getByText("Enter the item amount, with at most two decimal places."),
  ).toBeVisible();
  expect(writes.count).toBe(0);
  await expectNoHorizontalScroll(page);
});

test("a changed fee stops the booking and says what changed", async ({ page, api }) => {
  const writes = expectRequests(page, "POST", "/api/customer/bookings");
  let fee = 125;
  api.set({
    "GET /api/customer/settings": () => ({ json: factories.settings({ deliveryFeePhp: fee }) }),
  });
  await page.goto("/member/bookings/new");
  await chooseRecipient(page);
  await page.getByLabel("What are you sending?").fill("Parcel");
  await fillParcel(page);
  await expect(page.getByText("₱125.00").first()).toBeVisible();
  fee = 150;
  await page.getByRole("button", { name: "Book delivery" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "The delivery fee changed.",
  );
  await expect(page.getByRole("complementary", { name: "Summary" })).toContainText("₱150.00");
  expect(writes.count).toBe(0);
});

test("a full delivery date is shown at the field and blocks sending", async ({ page, api }) => {
  const writes = expectRequests(page, "POST", "/api/customer/bookings");
  api.set({
    "GET /api/customer/ai/capacity/:date": ({ params }) => ({
      json: factories.capacity({ date: params.date, remainingCapacity: 0 }),
    }),
  });
  await page.goto("/member/bookings/new");
  await chooseRecipient(page);
  await page.getByLabel("What are you sending?").fill("Parcel");
  await fillParcel(page);
  await expect(page.getByText("Fully booked. Choose another date.")).toBeVisible();
  await page.getByRole("button", { name: "Book delivery" }).click();
  await expect(page.getByLabel(/^Delivery date/)).toBeFocused();
  expect(writes.count).toBe(0);
});

test("an unknown result is not resent and points to the Orders page", async ({ page, api }) => {
  const writes = expectRequests(page, "POST", "/api/customer/bookings");
  api.set({ "POST /api/customer/bookings": { status: 503, json: { message: "Lost" } } });
  await page.goto("/member/bookings/new");
  await chooseRecipient(page);
  await page.getByLabel("What are you sending?").fill("Parcel");
  await fillParcel(page);
  const book = page.getByRole("button", { name: "Book delivery" });
  await book.click();
  await expect(
    page.getByText("We couldn't confirm whether your booking went through."),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Orders page" })).toHaveAttribute(
    "href",
    "/member/orders",
  );
  await expect(book).toBeDisabled();
  await writes.toHaveCount(1);
});

test("the same place for pickup and delivery is stopped at the delivery address", async ({
  page,
  api,
}) => {
  const writes = expectRequests(page, "POST", "/api/customer/bookings");
  api.set({
    "GET /api/customer/addresses": {
      json: [home, { ...recipient, latitude: home.latitude, longitude: home.longitude }],
    },
  });
  await page.goto("/member/bookings/new");
  await chooseRecipient(page);
  await page.getByLabel("What are you sending?").fill("Parcel");
  await fillParcel(page);
  await page.getByRole("button", { name: "Book delivery" }).click();
  await expect(page.getByText(/Pickup and delivery addresses must be different/)).toBeVisible();
  expect(writes.count).toBe(0);
});

test("length, width, height and weight are required and checked like the backend", async ({
  page,
  api,
}) => {
  const writes = expectRequests(page, "POST", "/api/customer/bookings");
  api.set({ "POST /api/customer/bookings": created() });
  await page.goto("/member/bookings/new");
  await chooseRecipient(page);
  await page.getByLabel("What are you sending?").fill("Glassware");
  // The measurements are always on the form, marked required, with the limits.
  for (const label of ["Length (cm)", "Width (cm)", "Height (cm)", "Weight (kg)"])
    await expect(page.getByLabel(label)).toHaveAttribute("aria-required", "true");
  await expect(page.getByText("Max 100 x 100 x 100 cm, up to 2 kg.")).toBeVisible();
  const book = page.getByRole("button", { name: "Book delivery" });
  await book.click();
  for (const message of [
    "Length is required.",
    "Width is required.",
    "Height is required.",
    "Weight is required.",
  ])
    await expect(page.getByText(message)).toBeVisible();
  await expect(page.getByLabel("Length (cm)")).toBeFocused();
  // Over the limits, and three decimals: each field says what is wrong.
  await fillParcel(page, { length: "101", width: "20.125", height: "100", weight: "2.01" });
  await book.click();
  await expect(page.getByLabel("Length (cm)")).toBeFocused();
  await expect(page.getByText("Length is 101 cm. The maximum is 100 cm.")).toHaveCount(1);
  await expect(
    page.getByText("Width must be a number with at most 2 decimal places."),
  ).toBeVisible();
  await expect(page.getByText("Weight is 2.01 kg. The maximum is 2 kg.")).toBeVisible();
  await expect(page.getByLabel("Height (cm)")).toHaveAttribute("aria-invalid", "false");
  expect(writes.count).toBe(0);
  // The limits themselves are accepted.
  await fillParcel(page, { length: "100", width: "100", height: "100", weight: "2" });
  await page.getByText("Add handling instructions (optional)").click();
  await page.getByLabel("Fragile").check();
  await page.getByLabel("Handling notes (optional)").fill("Glass inside");
  await book.click();
  await expect(page).toHaveURL(/\/member\/bookings\/order-new$/);
  await writes.toHaveCount(1);
  expect(writes.bodies()[0]).toMatchObject({
    itemLengthCm: 100,
    itemWidthCm: 100,
    itemHeightCm: 100,
    itemWeightKg: 2,
    isFragile: true,
    handlingNotes: "Glass inside",
  });
});

test("the server refuses a booking without measurements before it reaches the backend", async ({
  page,
  api,
}) => {
  // The fixture backend (tests/fixtures/upstream.cjs) answers what gets through.
  api.set({ "POST /api/customer/bookings": "passthrough" });
  await page.goto("/member/bookings/new");
  const body = {
    pickupAddress: "Test pickup address",
    pickupLat: 14.55,
    pickupLng: 121.02,
    dropoffAddress: "Test recipient address",
    dropoffLat: 14.553,
    dropoffLng: 121.022,
    recipientName: "Test Recipient",
    recipientContact: "09123456789",
    itemDescription: "Parcel",
    preferredPickupDate: "2030-10-01",
    preferredDeliveryDate: "2030-10-02",
    paymentOnDelivery: false,
    codAmount: 0,
  };
  const send = (payload: object) =>
    page.evaluate(async (json) => {
      const response = await fetch("/api/customer/bookings", {
        method: "POST",
        headers: { "content-type": "application/json", "x-renier-request": "1" },
        body: JSON.stringify(json),
      });
      return { status: response.status, body: await response.json() };
    }, payload);
  const missing = await send(body);
  expect(missing.status).toBe(400);
  expect(missing.body.message).toContain("Length is required.");
  const tooHeavy = await send({ ...body, ...SENT_PARCEL, itemWeightKg: 2.01 });
  expect(tooHeavy.status).toBe(400);
  expect(tooHeavy.body.message).toBe("Weight is 2.01 kg. The maximum is 2 kg.");
  const valid = await send({ ...body, ...SENT_PARCEL });
  expect(valid.status).toBe(200);
  expect(valid.body).toMatchObject({ referenceCode: "REF-FIXTURE" });
});

test("without saved addresses the pickup starts empty and asks for an address", async ({
  page,
  api,
}) => {
  api.set({ "GET /api/customer/addresses": { json: [] } });
  await page.goto("/member/bookings/new");
  const pickup = page.getByRole("combobox", { name: "Pickup address" });
  await expect(pickup).toHaveAttribute("placeholder", "Search for an address");
  await pickup.click();
  // No Maps key in the fixture build: the list still offers the map and current location.
  await expect(page.getByRole("option", { name: "Choose on the map" })).toBeVisible();
  await expect(page.getByRole("option", { name: "Use my current location" })).toBeVisible();
  await page.getByRole("option", { name: "Choose on the map" }).click();
  const dialog = page.getByRole("dialog", { name: "Choose pickup address" });
  await expect(dialog.getByText("The map couldn't load.")).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Use this address" })).toBeDisabled();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
});

test("Adjust on map and Change keep the chosen address when closed without a choice", async ({
  page,
}) => {
  await page.goto("/member/bookings/new");
  await chooseRecipient(page);
  const delivery = page.getByRole("group", { name: "Delivery address" });
  const adjust = delivery.getByRole("button", { name: "Adjust on map" });
  // WebKit does not focus a clicked button, so the keyboard opens it.
  await pressEnterOn(adjust);
  const dialog = page.getByRole("dialog", { name: "Choose delivery address" });
  // No Maps key in the fixture build.
  await expect(dialog.getByText("The map couldn't load.")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(adjust).toBeFocused();
  await expect(delivery).toContainText("Test recipient address");
  await delivery.getByRole("button", { name: "Change delivery address" }).click();
  const search = page.getByRole("combobox", { name: "Delivery address" });
  await expect(search).toBeFocused();
  await search.press("Escape");
  await expect(page.getByRole("button", { name: "Change delivery address" })).toBeFocused();
  await expect(page.getByRole("group", { name: "Delivery address" })).toContainText("Grace");
});

test("summary separates pickup and delivery dates, including empty dates", async ({ page }) => {
  await page.goto("/member/bookings/new");
  const facts = page.locator(".summary-facts");
  await expect(
    facts.locator("div").filter({ has: page.getByText("Pickup", { exact: true }) }),
  ).toHaveText("PickupTue, Oct 1, 2030");
  await expect(
    facts.locator("div").filter({ has: page.getByText("Delivery", { exact: true }) }),
  ).toHaveText("DeliveryWed, Oct 2, 2030, morning");
  await page.locator("#pickup-date").fill("");
  await page.locator("#delivery-date").fill("");
  await expect(facts).toContainText("PickupNot chosen yet");
  await expect(facts).toContainText("DeliveryNot chosen yet");
  await expectNoHorizontalScroll(page);
});
