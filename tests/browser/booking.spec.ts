// Booking in the app's four steps: Addresses, Parcel, Schedule and Review
// (create_booking_screen.dart), with the summary beside them.
// Addresses here come from saved addresses: the fixture build has no Maps key.
// Place search, the map picker and the save-address offer are covered in
// tests/unit/booking-form.test.tsx with a mocked Maps SDK.
import { fixtureDay, fixtureLongDate } from "./support/dates";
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
  expectStep,
  nextStep,
  parcelToReview,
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
  await chooseRecipient(page);
  await expect(page.getByLabel("Recipient name")).toHaveValue("Test Recipient");
  await expect(page.getByLabel("Recipient mobile")).toHaveValue("09123456789");
  // Saved addresses get no save offer.
  await expect(page.getByLabel("Save recipient")).toHaveCount(0);
  await expect(page.getByLabel("Save pickup address")).toHaveCount(0);
  await nextStep(page);
  await page.getByLabel("What are you sending?").fill("Test parcel");
  await fillParcel(page);
  await nextStep(page);
  await expectStep(page, "Schedule");
  await expect(page.locator("#pickup-date-hint")).toHaveText(
    "Bookings after 8:00 PM are picked up a day later.",
  );
  await expect(page.locator("#pickup-date")).toHaveAttribute("min", fixtureDay(1));
  // Dates start from the settings: earliest pickup, delivery the day after.
  await expect(page.getByLabel(/^Pickup date/)).toHaveValue(fixtureDay(1));
  await expect(page.getByLabel(/^Delivery date/)).toHaveValue(fixtureDay(2));
  await expect(page.getByLabel("Delivery time (optional)")).toHaveValue("morning");
  // Moving the pickup past the delivery moves the delivery to the next day.
  await page.getByLabel(/^Pickup date/).fill(fixtureDay(5));
  await expect(page.getByLabel(/^Delivery date/)).toHaveValue(fixtureDay(6));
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
    await expectStep(page, "Addresses");
    await chooseRecipient(page);
    await nextStep(page);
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
    await nextStep(page);
    await nextStep(page);
    await expectStep(page, "Review");
    const payment = page.getByRole("region", { name: "Payment" });
    await expect(payment).toContainText("Delivery fee₱125.00");
    await expect(payment).toContainText(cod ? "Recipient pays₱375.50" : "Recipient pays₱125.00");
    const addresses = page.getByRole("region", { name: "Addresses" });
    await expect(addresses).toContainText("Delivery addressGrace · Test recipient address");
    await expect(page.getByRole("region", { name: "Parcel" })).toContainText("Weight1.5 kg");
    await page.screenshot({ path: info.outputPath("booking.png"), fullPage: true });
    await page.getByRole("button", { name: "Book delivery" }).click();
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
        preferredPickupDate: fixtureDay(1),
        preferredDeliveryDate: fixtureDay(2),
        timeWindowPreference: "morning",
        paymentOnDelivery: cod,
        codAmount: cod ? 250.5 : 0,
      },
    ]);
  });

test("each step shows its problems at their fields and Next stays; nothing is sent", async ({
  page,
}) => {
  const writes = expectRequests(page, "POST", "/api/customer/bookings");
  await page.goto("/member/bookings/new");
  await nextStep(page);
  await expectStep(page, "Addresses");
  await expect(page.getByRole("combobox", { name: "Delivery address" })).toBeFocused();
  await expect(page.getByText("Choose the delivery address.")).toBeVisible();
  await expect(page.getByText("Enter the recipient's name.")).toBeVisible();
  await expect(page.getByLabel("Recipient mobile")).toHaveAttribute("aria-invalid", "true");
  // Problems on later steps wait until the member gets there.
  await expect(page.getByText("Describe what you are sending.")).toHaveCount(0);
  await chooseRecipient(page);
  await nextStep(page);
  await expectStep(page, "Parcel");
  await expect(page.getByText("Length is required.")).toHaveCount(0);
  await page.getByRole("switch", { name: "Collect item payment on delivery" }).check();
  await nextStep(page);
  await expect(page.getByLabel("What are you sending?")).toBeFocused();
  await expect(page.getByText("Describe what you are sending.")).toBeVisible();
  await expect(page.getByText("Length is required.")).toBeVisible();
  await expect(page.getByText("Weight is required.")).toBeVisible();
  await page.getByLabel("What are you sending?").fill("Parcel");
  await nextStep(page);
  await expect(page.getByLabel("Length (cm)")).toBeFocused();
  await fillParcel(page);
  await nextStep(page);
  await expect(page.getByLabel("Item amount (₱)")).toBeFocused();
  await expect(
    page.getByText("Enter the item amount, with at most two decimal places."),
  ).toBeVisible();
  expect(writes.count).toBe(0);
  await expectNoHorizontalScroll(page);
});

test("Back keeps every value, and Edit on the review comes back with Save and review", async ({
  page,
}) => {
  await page.goto("/member/bookings/new");
  await expect(page.getByRole("button", { name: "Back" })).toHaveCount(0);
  await chooseRecipient(page);
  await nextStep(page);
  await expect(page.locator("#booking-step-title")).toBeFocused();
  await parcelToReview(page);
  await expect(page.locator(".booking-step-list [aria-current='step']")).toHaveText("4. Review");
  await page.getByRole("button", { name: "Back" }).click();
  await expectStep(page, "Schedule");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByLabel("What are you sending?")).toHaveValue("Test parcel");
  await expect(page.getByLabel("Weight (kg)")).toHaveValue("1.5");
  await page.getByRole("button", { name: "Back" }).click();
  await expect(page.getByLabel("Recipient name")).toHaveValue("Test Recipient");
  await nextStep(page);
  await nextStep(page);
  await nextStep(page);
  await expectStep(page, "Review");
  await page.getByRole("button", { name: "Edit schedule" }).click();
  await expectStep(page, "Schedule");
  await page.getByLabel("Delivery time (optional)").selectOption("evening");
  await page.getByRole("button", { name: "Save and review" }).click();
  await expectStep(page, "Review");
  await expect(page.getByRole("region", { name: "Schedule" })).toContainText(
    "Delivery timeEvening",
  );
  await expectNoHorizontalScroll(page);
});

test("weight in grams is converted and sent in kilograms with 3 decimals", async ({
  page,
  api,
}) => {
  const writes = expectRequests(page, "POST", "/api/customer/bookings");
  api.set({ "POST /api/customer/bookings": created() });
  await page.goto("/member/bookings/new");
  await chooseRecipient(page);
  await nextStep(page);
  await page.getByLabel("What are you sending?").fill("Cards");
  await fillParcel(page, { weight: "0.5" });
  const unit = page.getByRole("group", { name: "Weight unit" });
  await unit.getByRole("button", { name: "g", exact: true }).click();
  await expect(unit.getByRole("button", { name: "g", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  const grams = page.getByLabel("Weight (g)");
  await expect(grams).toHaveValue("500");
  await expect(page.getByText("Max 100 x 100 x 100 cm, up to 2000 g.")).toBeVisible();
  for (const [typed, message] of [
    ["12.5", "Weight must be a whole number of grams."],
    ["9", "Weight must be at least 10 g."],
    ["2001", "Weight can be at most 2000 g."],
  ]) {
    await grams.fill(typed);
    await nextStep(page);
    await expect(grams).toBeFocused();
    await expect(page.locator("#parcel-weight-error")).toHaveText(message);
  }
  await grams.fill("125");
  await nextStep(page);
  await nextStep(page);
  await expect(page.getByRole("region", { name: "Parcel" })).toContainText("Weight125 g");
  await page.getByRole("button", { name: "Book delivery" }).click();
  await expect(page).toHaveURL(/\/member\/bookings\/order-new$/);
  await writes.toHaveCount(1);
  expect(writes.bodies()[0]).toMatchObject({ itemWeightKg: 0.125 });
});

test("a changed fee stops the booking and says what changed", async ({ page, api }) => {
  const writes = expectRequests(page, "POST", "/api/customer/bookings");
  let fee = 125;
  api.set({
    "GET /api/customer/settings": () => ({ json: factories.settings({ deliveryFeePhp: fee }) }),
  });
  await page.goto("/member/bookings/new");
  await chooseRecipient(page);
  await nextStep(page);
  await parcelToReview(page);
  await expect(page.getByText("₱125.00").first()).toBeVisible();
  fee = 150;
  await page.getByRole("button", { name: "Book delivery" }).click();
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "The delivery fee changed.",
  );
  await expect(page.getByRole("region", { name: "Payment" })).toContainText("₱150.00");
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
  await nextStep(page);
  await page.getByLabel("What are you sending?").fill("Parcel");
  await fillParcel(page);
  await nextStep(page);
  await expect(page.getByText("Fully booked. Choose another date.")).toBeVisible();
  await nextStep(page);
  await expectStep(page, "Schedule");
  await expect(page.getByLabel(/^Delivery date/)).toBeFocused();
  expect(writes.count).toBe(0);
});

test("an unknown result is not resent and points to the Orders page", async ({ page, api }) => {
  const writes = expectRequests(page, "POST", "/api/customer/bookings");
  api.set({ "POST /api/customer/bookings": { status: 503, json: { message: "Lost" } } });
  await page.goto("/member/bookings/new");
  await chooseRecipient(page);
  await nextStep(page);
  await parcelToReview(page);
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
  await nextStep(page);
  await expectStep(page, "Addresses");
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
  await nextStep(page);
  await page.getByLabel("What are you sending?").fill("Glassware");
  // The measurements are always on the form, marked required, with the limits.
  for (const label of ["Length (cm)", "Width (cm)", "Height (cm)", "Weight (kg)"])
    await expect(page.getByLabel(label)).toHaveAttribute("aria-required", "true");
  await expect(page.getByText("Max 100 x 100 x 100 cm, up to 2 kg.")).toBeVisible();
  const book = page.getByRole("button", { name: "Next" });
  await book.click();
  for (const message of [
    "Length is required.",
    "Width is required.",
    "Height is required.",
    "Weight is required.",
  ])
    await expect(page.getByText(message)).toBeVisible();
  await expect(page.getByLabel("Length (cm)")).toBeFocused();
  // Over the limits, and too many decimals: each field says what is wrong.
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
  await nextStep(page);
  await expect(page.getByRole("region", { name: "Parcel" })).toContainText("FragileYes");
  await page.getByRole("button", { name: "Book delivery" }).click();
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
    preferredPickupDate: fixtureDay(1),
    preferredDeliveryDate: fixtureDay(2),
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
  await chooseRecipient(page);
  await nextStep(page);
  await page.getByLabel("What are you sending?").fill("Parcel");
  await fillParcel(page);
  await nextStep(page);
  const facts = page.locator(".summary-facts");
  await expect(
    facts.locator("div").filter({ has: page.getByText("Pickup", { exact: true }) }),
  ).toHaveText(`Pickup${fixtureLongDate(1)}`);
  await expect(
    facts.locator("div").filter({ has: page.getByText("Delivery", { exact: true }) }),
  ).toHaveText(`Delivery${fixtureLongDate(2)}, morning`);
  await page.locator("#pickup-date").fill("");
  await page.locator("#delivery-date").fill("");
  await expect(facts).toContainText("PickupNot chosen yet");
  await expect(facts).toContainText("DeliveryNot chosen yet");
  await expectNoHorizontalScroll(page);
});

for (const theme of ["light", "dark"] as const)
  test(`non-empty fields validate on blur and update live in ${theme} theme`, async ({
    page,
  }, info) => {
    await page.emulateMedia({ colorScheme: theme });
    if (info.project.name === "mobile") await page.setViewportSize({ width: 375, height: 812 });
    await page.goto("/member/bookings/new");
    const name = page.locator("#recipient-name");
    await name.focus();
    await name.press("Tab");
    await expect(name).toHaveAttribute("aria-invalid", "false");
    await name.fill("A");
    await expect(name).toHaveAttribute("aria-invalid", "false");
    await name.press("Tab");
    await expect(page.locator("#recipient-contact")).toBeFocused();
    await expect(name).toHaveAttribute("aria-invalid", "true");
    await expect(name).toHaveAttribute("aria-describedby", "recipient-name-error");
    await expect(page.locator("#recipient-name-error")).toBeVisible();
    await name.fill("Grace Santos");
    await expect(name).toHaveAttribute("aria-invalid", "false");
    await expect(page.locator("#recipient-name-error")).toHaveCount(0);
    await chooseRecipient(page);
    await nextStep(page);
    const weight = page.locator("#parcel-weight");
    await weight.fill("3");
    await expect(weight).toHaveAttribute("aria-invalid", "false");
    await weight.press("Tab");
    await expect(weight).toHaveAttribute("aria-invalid", "true");
    await expect(page.locator("#parcel-weight-error")).toHaveText(
      "Weight is 3 kg. The maximum is 2 kg.",
    );
    await weight.fill("2");
    await expect(weight).toHaveAttribute("aria-invalid", "false");
    await expectNoHorizontalScroll(page);
  });

test("QA DEF-003: only the invalid measurement is styled, described and focused", async ({
  page,
}) => {
  await page.goto("/member/bookings/new");
  await chooseRecipient(page);
  await nextStep(page);
  await page.getByLabel("What are you sending?").fill("Parcel");
  const book = page.getByRole("button", { name: "Next" });
  for (const [id, invalid] of [
    ["parcel-weight", "101"],
    ["parcel-weight", "-1"],
    ["parcel-weight", "2.01"],
    ["parcel-length", "100.01"],
    ["parcel-width", "100.01"],
    ["parcel-height", "100.01"],
  ]) {
    await fillParcel(page, { length: "1", width: "1", height: "1", weight: "1" });
    const field = page.locator(`#${id}`);
    await field.fill(invalid);
    await book.click();
    await expect(field).toBeFocused();
    await expect(field).toHaveAttribute("aria-invalid", "true");
    await expect(field).toHaveAttribute("aria-describedby", new RegExp(`${id}-error`));
    await expect(page.locator(`#${id}-error`)).toBeVisible();
    const valid = page.locator(id === "parcel-length" ? "#parcel-width" : "#parcel-length");
    await expect(valid).toHaveAttribute("aria-invalid", "false");
    const border = await field.evaluate((element) => getComputedStyle(element).borderColor);
    expect(border).not.toBe(
      await valid.evaluate((element) => getComputedStyle(element).borderColor),
    );
    await field.fill("1");
    await expect(field).toHaveAttribute("aria-invalid", "false");
    await expect(page.locator(`#${id}-error`)).toHaveCount(0);
  }
});

test("QA DEF-002: guidelines and booking agree on the maximum parcel", async ({ page, api }) => {
  await page.goto("/delivery-guidelines");
  const main = page.getByRole("main");
  await expect(main).toContainText("2 kg");
  await expect(main).toContainText("100 cm");
  api.set({ "POST /api/customer/bookings": created() });
  const writes = expectRequests(page, "POST", "/api/customer/bookings");
  await page.goto("/member/bookings/new");
  await chooseRecipient(page);
  await nextStep(page);
  await parcelToReview(page, { length: "100", width: "100", height: "100", weight: "2" });
  await page.getByRole("button", { name: "Book delivery" }).click();
  await expect(page).toHaveURL(/\/member\/bookings\/order-new$/);
  await writes.toHaveCount(1);
  expect(writes.bodies()[0]).toMatchObject({
    itemLengthCm: 100,
    itemWidthCm: 100,
    itemHeightCm: 100,
    itemWeightKg: 2,
  });
});

test("inventory rows 6 to 10: required parcel limits and separate inline errors", async ({
  page,
}) => {
  await page.goto("/member/bookings/new");
  await chooseRecipient(page);
  await nextStep(page);
  await expect(page.getByText("Max 100 x 100 x 100 cm, up to 2 kg.")).toBeVisible();
  for (const label of ["Length (cm)", "Width (cm)", "Height (cm)", "Weight (kg)"]) {
    const field = page.getByRole("textbox", { name: label, exact: true });
    await expect(field).toHaveAttribute("aria-required", "true");
    const labelText = await field.evaluate(
      (element) => (element as HTMLInputElement).labels?.[0].textContent,
    );
    expect(labelText).not.toContain("optional");
  }
  await page.getByRole("button", { name: "Next" }).click();
  const messages = [
    "Length is required.",
    "Width is required.",
    "Height is required.",
    "Weight is required.",
  ];
  for (const message of messages)
    await expect(page.getByText(message, { exact: true })).toBeVisible();
  // Every field has its own error; no notice or alert combines field messages.
  for (const error of await page.locator("#booking-form .field-error").all()) {
    const text = await error.textContent();
    expect(messages.filter((message) => text?.includes(message)).length).toBeLessThanOrEqual(1);
  }
  await expect(page.locator("#booking-form .notice, #booking-form [role='alert']")).toHaveCount(0);
  await expectNoHorizontalScroll(page);
});

test("dates, COD and typed addresses validate on blur without submitting", async ({ page }) => {
  await page.goto("/member/bookings/new");
  const address = page.getByRole("combobox", { name: "Delivery address" });
  await address.fill("Unchosen address");
  await expect(page.getByText("Choose the delivery address.")).toHaveCount(0);
  await address.press("Tab");
  await expect(address).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByText("Choose the delivery address.")).toBeVisible();
  await address.fill("");
  await chooseRecipient(page);
  await expect(page.getByText("Choose the delivery address.")).toHaveCount(0);
  await nextStep(page);
  await page.getByLabel("What are you sending?").fill("Parcel");
  await fillParcel(page);
  await page.getByRole("switch", { name: "Collect item payment on delivery" }).check();
  const amount = page.locator("#item-amount");
  await amount.fill("0");
  await amount.press("Tab");
  await expect(amount).toHaveAttribute("aria-invalid", "true");
  await amount.fill("50");
  await expect(amount).toHaveAttribute("aria-invalid", "false");
  await nextStep(page);
  await expectStep(page, "Schedule");
  const pickup = page.locator("#pickup-date");
  await pickup.fill(fixtureDay(0));
  // Native date inputs tab through their date segments before leaving.
  await pickup.blur();
  await expect(pickup).not.toBeFocused();
  await expect(pickup).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#pickup-date-error")).toHaveText(
    `Choose ${fixtureLongDate(1)} or later.`,
  );
  await pickup.fill(fixtureDay(1));
  await expect(pickup).toHaveAttribute("aria-invalid", "false");
  const delivery = page.locator("#delivery-date");
  await delivery.fill(fixtureDay(0));
  await delivery.blur();
  await expect(delivery).not.toBeFocused();
  await expect(delivery).toHaveAttribute("aria-invalid", "true");
  await expect(delivery).toHaveAttribute(
    "aria-describedby",
    "delivery-date-hint delivery-date-error",
  );
  await expect(page.locator("#delivery-date-error")).toHaveText("Delivery can't be before pickup.");
  await delivery.fill(fixtureDay(2));
  await expect(delivery).toHaveAttribute("aria-invalid", "false");
});

test("mobile: one Next tap validates the step's errors without moving the button during the press", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "mobile", "Phone summary follows the form in document flow.");
  const writes = expectRequests(page, "POST", "/api/customer/bookings");
  await page.goto("/member/bookings/new");
  await chooseRecipient(page);
  await nextStep(page);
  await page.getByLabel("What are you sending?").fill("Parcel");
  await page.getByRole("switch", { name: "Collect item payment on delivery" }).check();
  await fillParcel(page);
  const form = page.locator("#booking-form");
  await form.evaluate((element) => {
    element.addEventListener("submit", () => {
      const form = element as HTMLFormElement;
      form.dataset.submitCount = String(Number(form.dataset.submitCount ?? 0) + 1);
    });
  });
  const weight = page.locator("#parcel-weight");
  await weight.fill("101");
  await expect(weight).toBeFocused();
  await expect(weight).toHaveAttribute("aria-invalid", "false");
  await page.getByRole("button", { name: "Next" }).tap();
  await expect(form).toHaveAttribute("data-submit-count", "1");
  await expect(weight).toBeFocused();
  await expect(page.locator("#parcel-weight-error")).toHaveText(
    "Weight is 101 kg. The maximum is 2 kg.",
  );
  await expect(page.locator("#item-amount-error")).toHaveText(
    "Enter the item amount, with at most two decimal places.",
  );
  await expect(weight).toHaveAttribute("aria-invalid", "true");
  await expect(page.locator("#item-amount")).toHaveAttribute("aria-invalid", "true");
  await writes.toHaveCount(0);
});
