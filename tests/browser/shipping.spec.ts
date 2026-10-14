import {
  test,
  expect,
  expectNoHorizontalScroll,
  expectRequests,
  factories,
  pressEnterOn,
  signInAs,
  type Reply,
} from "./support";
import type { Page } from "@playwright/test";

const settings = factories.settings({ deliveryFeePhp: 125 });
const pickup = factories.address();
const recipient = factories.address({
  id: "recipient-1",
  label: "Office",
  formattedAddress: "Test recipient address",
  // About 400 m from the pickup: the backend rejects the same place.
  latitude: 14.553,
  longitude: 121.022,
  addressType: "recipient",
  personName: "Test Recipient",
  contactNumber: "09123456789",
  placeId: "place-office",
});
type Address = typeof pickup;

const created = (overrides: Parameters<typeof factories.bookingCreatedOf>[0] = {}): Reply => ({
  json: factories.bookingCreatedOf(overrides),
});

test.beforeEach(async ({ context, api }) => {
  await signInAs(context);
  api.set({
    "GET /api/customer/addresses": { json: [pickup, recipient] },
    "GET /api/customer/settings": { json: settings },
    "GET /api/customer/ai/capacity/:date": ({ params }) => ({
      json: factories.capacity({ date: params.date, remainingCapacity: 10 }),
    }),
  });
});

async function fillBooking(page: Page, cod = false) {
  await page.goto("/member/bookings/new");
  await page.getByLabel("Saved pickup address").selectOption("pickup-1");
  await page.getByLabel("Saved recipient address").selectOption("recipient-1");
  await expect(page.getByLabel("Recipient name", { exact: true })).toHaveValue("Test Recipient");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("What are you sending?").fill("Test parcel");
  if (cod) {
    await page.getByLabel("Collect payment for the item on delivery").check();
    await page.getByLabel("Item amount (PHP)").fill("250.50");
  }
  await page.getByLabel("Pickup date", { exact: true }).fill("2030-10-01");
  await page.getByLabel("Delivery date", { exact: true }).fill("2030-10-02");
  await page.getByRole("button", { name: "Review booking" }).click();
  await expect(page.getByRole("heading", { name: "Review your booking" })).toBeVisible();
}

test("saved address edit preserves coordinates, place, notes and default metadata", async ({
  page,
  api,
}, info) => {
  let current: Address = { ...pickup };
  const edits = expectRequests(page, "PATCH", "/api/customer/addresses/pickup-1");
  api.set({
    "GET /api/customer/addresses": () => ({ json: [current, recipient] }),
    "PATCH /api/customer/addresses/pickup-1": ({ body }) => {
      current = { ...current, ...(body as Partial<Address>) };
      return { json: current };
    },
  });
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Edit Home" }).click();
  await page.getByLabel("Label", { exact: true }).fill("Main home");
  await page.getByRole("button", { name: "Save address", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Main home" })).toBeVisible();
  await edits.toHaveCount(1);
  const sent = edits.bodies()[0];
  expect(sent).toMatchObject({
    latitude: pickup.latitude,
    longitude: pickup.longitude,
    placeId: "place-home",
    notes: pickup.notes,
    isDefault: true,
    addressType: "sender",
    personName: pickup.personName,
  });
  expect(sent).not.toHaveProperty("id");
  expect(sent).not.toHaveProperty("createdAt");
  await page.getByRole("button", { name: "Recipients", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Office" })).toBeVisible();
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("addresses.png"), fullPage: true });
});

test("a saved address does not repeat a contact name identical to its label", async ({
  page,
  api,
}) => {
  const duplicate = { ...pickup, label: "Pickup Contact" };
  api.set({ "GET /api/customer/addresses": { json: [duplicate] } });
  await page.goto("/member/saved-addresses");
  const card = page.locator("article.card");
  await expect(card.getByRole("heading", { name: "Pickup Contact" })).toBeVisible();
  await expect(card.getByText("Pickup Contact", { exact: true })).toHaveCount(1);
  await expect(card.getByText("09123456780", { exact: true })).toBeVisible();
});

test("changing a location invalidates saving until confirmation or cancellation", async ({
  page,
  guards,
}) => {
  // Google Maps is unavailable here, so the picker shows its fallback message.
  guards.allowHost("maps.googleapis.com");
  await page.route("https://maps.googleapis.com/**", (route) => route.abort());
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Edit Home" }).click();
  await page.getByRole("button", { name: "Change location" }).click();
  await expect(page.getByRole("button", { name: "Save address", exact: true })).toBeDisabled();
  await expect(
    page.getByText(/Location search is currently unavailable|The map could not load/),
  ).toBeVisible();
  await page
    .getByRole("region", { name: "Address", exact: true })
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await expect(page.getByRole("button", { name: "Save address", exact: true })).toBeEnabled();
  await expect(page.getByText("Test pickup address", { exact: true })).toBeVisible();
});

test("address deletion needs confirmation and keeps errors visible", async ({ page, api }) => {
  const deletes = expectRequests(page, "DELETE", "/api/customer/addresses/pickup-1");
  api.set({
    "DELETE /api/customer/addresses/pickup-1": {
      status: 404,
      json: { message: "Address not found" },
    },
  });
  await page.goto("/member/saved-addresses");
  const trigger = page.getByRole("button", { name: "Delete Home" });
  // Opened from the keyboard, as focus returns to the opener: WebKit does not
  // focus a button clicked with the mouse.
  await pressEnterOn(trigger);
  const dialog = page.getByRole("dialog", { name: "Delete saved address?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  expect(deletes.count).toBe(0);
  await trigger.click();
  await dialog.getByRole("button", { name: "Delete address", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Address not found");
  await deletes.toHaveCount(1);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
});

test("pending address deletion keeps its dialog open and preserves other addresses", async ({
  page,
  api,
}) => {
  let items = [pickup, recipient];
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  const deletes = expectRequests(page, "DELETE", "/api/customer/addresses/pickup-1");
  api.set({
    "GET /api/customer/addresses": () => ({ json: items }),
    "DELETE /api/customer/addresses/pickup-1": async () => {
      await held;
      items = [recipient];
      return { json: { deleted: true } };
    },
  });
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Delete Home" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(pickup.formattedAddress);
  try {
    await dialog.getByRole("button", { name: "Delete address", exact: true }).click();
    await deletes.toHaveCount(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
    release();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole("heading", { name: "Saved addresses", exact: true })).toBeFocused();
    await expect(page.getByText("No saved pickup addresses.")).toBeVisible();
    await page.getByRole("button", { name: "Recipients", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Office", exact: true })).toBeVisible();
    expect(deletes.count).toBe(1);
  } finally {
    release();
  }
});

for (const cod of [false, true])
  test(`scheduled booking ${cod ? "with" : "without"} COD submits once and shows returned totals`, async ({
    page,
    api,
  }, info) => {
    const bookings = expectRequests(page, "POST", "/api/customer/bookings");
    api.set({
      "POST /api/customer/bookings": async () => {
        await new Promise((resolve) => setTimeout(resolve, 150));
        return created({
          codAmount: cod ? 250.5 : 0,
          totalCollectionAmount: cod ? 375.5 : 125,
        });
      },
    });
    await fillBooking(page, cod);
    await expectNoHorizontalScroll(page);
    await page.screenshot({
      path: info.outputPath(`review-${cod ? "cod" : "fee"}.png`),
      fullPage: true,
    });
    await page.getByRole("button", { name: "Confirm booking" }).dblclick();
    await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
    await bookings.toHaveCount(1);
    const body = bookings.bodies()[0] as Record<string, unknown>;
    expect(body.codAmount).toBe(cod ? 250.5 : 0);
    expect(body.paymentOnDelivery).toBe(cod);
    expect(body).not.toHaveProperty("deliveryFeeAmount");
    expect(body).not.toHaveProperty("senderName");
    expect(body).not.toHaveProperty("remarks");
    await expect(page.getByRole("link", { name: "View booking", exact: true })).toHaveAttribute(
      "href",
      "/member/bookings/order-new",
    );
    // A separate address save failure must never turn a confirmed order into a retry.
    const addressWrites = expectRequests(page, "POST", "/api/customer/addresses");
    const unavailable: Reply = { status: 503, json: { message: "Address service unavailable" } };
    api.set({
      "GET /api/customer/addresses": unavailable,
      "POST /api/customer/addresses": unavailable,
    });
    await page.getByRole("button", { name: "Save address", exact: true }).first().click();
    await expect(page.getByText("Address service unavailable", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Save address", exact: true }).first(),
    ).toBeEnabled();
    expect(addressWrites.count).toBe(0);
    await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
    expect(bookings.count).toBe(1);
  });

test("quote changes require another review before creating an order", async ({ page, api }) => {
  let fee = 125;
  const bookings = expectRequests(page, "POST", "/api/customer/bookings");
  api.set({
    "GET /api/customer/settings": () => ({
      json: factories.settings({ ...settings, deliveryFeePhp: fee }),
    }),
    "POST /api/customer/bookings": created({ deliveryFeeAmount: 150, totalCollectionAmount: 150 }),
  });
  await fillBooking(page);
  fee = 150;
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByText(/Delivery settings changed/)).toBeVisible();
  expect(bookings.count).toBe(0);
  await expect(page.getByRole("complementary", { name: "Collection summary" })).toContainText(
    "150.00",
  );
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  await bookings.toHaveCount(1);
});

test("an uncertain response locks resubmission and preserves the check-orders action", async ({
  page,
  api,
}) => {
  const bookings = expectRequests(page, "POST", "/api/customer/bookings");
  api.set({
    "POST /api/customer/bookings": {
      status: 503,
      json: { message: "Connection lost", code: "UNAVAILABLE" },
    },
  });
  await fillBooking(page);
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(
    page.getByText("We could not confirm the result. Check your orders before trying again."),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Confirm booking" })).toBeDisabled();
  await expect(page.getByRole("link", { name: "Check your orders" })).toHaveAttribute(
    "href",
    "/member/orders",
  );
  await bookings.toHaveCount(1);
});

test("lost capacity blocks creation and Back preserves entered values", async ({ page, api }) => {
  await fillBooking(page, true);
  const bookings = expectRequests(page, "POST", "/api/customer/bookings");
  api.set({
    "GET /api/customer/ai/capacity/:date": {
      json: factories.capacity({
        date: "2030-10-02",
        remainingCapacity: 0,
        totalCapacity: 100,
        usedCapacity: 100,
      }),
    },
    "POST /api/customer/bookings": { abort: "failed" },
  });
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByText(/no available capacity/)).toBeVisible();
  expect(bookings.count).toBe(0);
  await page.getByRole("button", { name: "Back", exact: true }).click();
  await expect(page.getByLabel("What are you sending?")).toHaveValue("Test parcel");
  await expect(page.getByLabel("Item amount (PHP)")).toHaveValue("250.50");
});

test("address search matches contacts and notes within the selected category", async ({
  page,
}, info) => {
  await page.goto("/member/saved-addresses");
  await page.getByLabel("Search saved addresses").fill("KEEP THESE");
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  await page.getByLabel("Search saved addresses").fill("09123456789");
  await expect(page.getByText(/No addresses match/)).toBeVisible();
  await page.getByRole("button", { name: "Recipients", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Office", exact: true })).toBeVisible();
  await page.getByLabel("Search saved addresses").fill("");
  await expect(page.getByLabel("Search saved addresses")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Clear search", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Refresh", exact: true })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("address-search.png"), fullPage: true });
});

test("lost address edit response is reconciled without repeating the write", async ({
  page,
  api,
}, info) => {
  let current: Address = { ...pickup };
  const edits = expectRequests(page, "PATCH", "/api/customer/addresses/pickup-1");
  api.set({
    "GET /api/customer/addresses": () => ({ json: [current, recipient] }),
    "PATCH /api/customer/addresses/pickup-1": ({ body }) => {
      current = { ...current, ...(body as Partial<Address>) };
      return { status: 503, json: { message: "Response lost" } };
    },
  });
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Edit Home" }).click();
  await page.getByLabel("Label", { exact: true }).fill("Updated pickup");
  await page.getByRole("button", { name: "Save address", exact: true }).click();
  await expect(page.getByRole("button", { name: "Save address", exact: true })).toBeDisabled();
  await page.screenshot({ path: info.outputPath("address-recovery.png"), fullPage: true });
  await page.getByRole("button", { name: "Check saved result" }).click();
  await expect(page.getByRole("heading", { name: "Updated pickup" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Saved addresses", exact: true })).toBeFocused();
  await edits.toHaveCount(1);
});

test("mismatched or unavailable saved address results keep the write locked", async ({
  page,
  api,
}) => {
  let readsFail = false;
  const edits = expectRequests(page, "PATCH", "/api/customer/addresses/pickup-1");
  api.set({
    "GET /api/customer/addresses": () =>
      readsFail ? { status: 503, json: { message: "Unavailable" } } : { json: [pickup, recipient] },
    "PATCH /api/customer/addresses/pickup-1": { status: 503, json: { message: "Uncertain" } },
  });
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Edit Home" }).click();
  await page.getByLabel("Label", { exact: true }).fill("Not confirmed");
  await page.getByRole("button", { name: "Save address", exact: true }).click();
  await page.getByRole("button", { name: "Check saved result" }).click();
  await expect(page.locator(".address-editor").getByRole("alert")).toContainText(
    "does not yet match",
  );
  readsFail = true;
  await page.getByRole("button", { name: "Check saved result" }).click();
  await expect(page.locator(".address-editor").getByRole("alert")).toContainText(
    "could not be checked",
  );
  await expect(page.getByRole("button", { name: "Save address", exact: true })).toBeDisabled();
  expect(edits.count).toBe(1);
});

test("lost delete response checks absence and preserves other saved addresses", async ({
  page,
  api,
}) => {
  let removed = false;
  const deletes = expectRequests(page, "DELETE", "/api/customer/addresses/pickup-1");
  api.set({
    "GET /api/customer/addresses": () => ({ json: removed ? [recipient] : [pickup, recipient] }),
    "DELETE /api/customer/addresses/pickup-1": () => {
      removed = true;
      return { status: 503, json: { message: "Response lost" } };
    },
  });
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Delete Home" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Delete address", exact: true }).click();
  await expect(dialog.getByRole("button", { name: "Delete address", exact: true })).toBeDisabled();
  await dialog.getByRole("button", { name: "Check saved result" }).click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole("heading", { name: "Saved addresses", exact: true })).toBeFocused();
  await page.getByRole("button", { name: "Recipients", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Office" })).toBeVisible();
  expect(deletes.count).toBe(1);
});

test("saving a different address category opens the saved category", async ({ page, api }) => {
  let current: Address = { ...pickup };
  api.set({
    "GET /api/customer/addresses": () => ({ json: [current, recipient] }),
    "PATCH /api/customer/addresses/pickup-1": ({ body }) => {
      current = { ...current, ...(body as Partial<Address>) };
      return { json: current };
    },
  });
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Edit Home" }).click();
  await page.getByLabel("Address type").selectOption("recipient");
  await page.getByRole("button", { name: "Save address", exact: true }).click();
  await expect(page.getByRole("button", { name: "Recipients", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
});

test("post-booking address creation recovers a new record without creating a duplicate", async ({
  page,
  api,
}) => {
  let newAddress: Address | undefined;
  const addressWrites = expectRequests(page, "POST", "/api/customer/addresses");
  api.set({
    "GET /api/customer/addresses": () => ({
      json: [pickup, recipient, ...(newAddress ? [newAddress] : [])],
    }),
    "POST /api/customer/addresses": ({ body }) => {
      newAddress = factories.address({
        ...(body as Partial<Address>),
        id: "saved-new",
        createdAt: "2026-09-09",
      });
      return { status: 503, json: { message: "Lost response" } };
    },
    "POST /api/customer/bookings": created(),
  });
  await fillBooking(page);
  await page.getByRole("button", { name: "Confirm booking" }).click();
  const section = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Save pickup address", exact: true }) })
    .last();
  await section.getByRole("button", { name: "Save address", exact: true }).click();
  await expect(section.getByRole("button", { name: "Save address", exact: true })).toBeDisabled();
  await section.getByRole("button", { name: "Check saved result" }).click();
  await expect(section.getByRole("status")).toContainText("Address saved.");
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  expect(addressWrites.count).toBe(1);
});

test("the same place for pickup and delivery is stopped before review", async ({ page, api }) => {
  // About 20 m from the pickup, under the backend's 40 m same-place radius.
  const nextDoor = {
    ...recipient,
    id: "next-door",
    label: "Next door",
    latitude: 14.5502,
    longitude: 121.02,
  };
  const bookings = expectRequests(page, "POST", "/api/customer/bookings");
  api.set({ "GET /api/customer/addresses": { json: [pickup, nextDoor] } });
  await page.goto("/member/bookings/new");
  await page.getByLabel("Saved pickup address").selectOption("pickup-1");
  await page.getByLabel("Saved recipient address").selectOption("next-door");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByText("Pickup and delivery addresses must be different.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByLabel("What are you sending?")).toHaveCount(0);
  expect(bookings.count).toBe(0);
});

test("parcel details are optional, checked like the backend and sent with the booking", async ({
  page,
  api,
}, info) => {
  const bookings = expectRequests(page, "POST", "/api/customer/bookings");
  api.set({ "POST /api/customer/bookings": created() });
  await page.goto("/member/bookings/new");
  await page.getByLabel("Saved pickup address").selectOption("pickup-1");
  await page.getByLabel("Saved recipient address").selectOption("recipient-1");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("What are you sending?").fill("Glass vase");
  await page.getByLabel("Length (cm)").fill("30");
  await page.getByLabel("Pickup date", { exact: true }).fill("2030-10-01");
  await page.getByLabel("Delivery date", { exact: true }).fill("2030-10-02");
  await page.getByRole("button", { name: "Review booking" }).click();
  await expect(
    page.getByText("Parcel size: Enter all three parcel dimensions", { exact: false }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Review your booking" })).toHaveCount(0);

  await page.getByLabel("Width (cm)").fill("20");
  await page.getByLabel("Height (cm)").fill("15");
  await page.getByLabel("Weight (kg)").fill("2.5");
  await page.getByLabel("Fragile", { exact: true }).check();
  await page.getByLabel("Handling notes").fill("Glass inside");
  await page.getByRole("button", { name: "Review booking" }).click();
  await expect(page.getByRole("heading", { name: "Review your booking" })).toBeVisible();
  await expect(page.getByRole("main")).toContainText("30 × 20 × 15 cm · 2.5 kg");
  await expect(page.getByRole("main")).toContainText("Handling: Fragile");
  await page.screenshot({ path: info.outputPath("review-parcel.png"), fullPage: true });
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  await bookings.toHaveCount(1);
  const body = bookings.bodies()[0];
  expect(body).toMatchObject({
    itemDescription: "Glass vase",
    itemLengthCm: 30,
    itemWidthCm: 20,
    itemHeightCm: 15,
    itemWeightKg: 2.5,
    isFragile: true,
    handlingNotes: "Glass inside",
  });
  expect(body).not.toHaveProperty("keepUpright");
});
