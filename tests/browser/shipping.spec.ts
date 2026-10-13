import { test, expect, type Page } from "@playwright/test";

const settings = {
  deliveryFeePhp: 125,
  cutoffTime: "20:00",
  isPastCutoff: false,
  earliestBookablePickupDate: "2030-10-01",
  coverageAreas: [{ name: "Test area", latitude: 14.55, longitude: 121.02, radiusKm: 10 }],
};
const pickup = {
  id: "pickup-1",
  label: "Home",
  formattedAddress: "Test pickup address",
  latitude: 14.55,
  longitude: 121.02,
  addressType: "sender",
  placeId: "place-home",
  personName: "Pickup Contact",
  contactNumber: "09123456780",
  isDefault: true,
  notes: "Keep these saved notes",
  createdAt: "2026-09-01",
};
const recipient = {
  ...pickup,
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
};
test.beforeEach(async ({ context, page }) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-shipping",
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
  await page.route("**/api/customer/ai/capacity/*", (route) =>
    route.fulfill({
      json: {
        date: route.request().url().split("/").pop(),
        remainingCapacity: 10,
        totalCapacity: 100,
        usedCapacity: 90,
        source: "configured",
      },
    }),
  );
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
}, info) => {
  let current = { ...pickup };
  let sent: Record<string, unknown> | undefined;
  await page.route("**/api/customer/addresses", (route) =>
    route.fulfill({ json: [current, recipient] }),
  );
  await page.route("**/api/customer/addresses/pickup-1", (route) => {
    sent = route.request().postDataJSON();
    current = { ...current, ...sent };
    return route.fulfill({ json: current });
  });
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Edit Home" }).click();
  await page.getByLabel("Label", { exact: true }).fill("Main home");
  await page.getByRole("button", { name: "Save address", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Main home" })).toBeVisible();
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
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("addresses.png"), fullPage: true });
});

test("a saved address does not repeat a contact name identical to its label", async ({ page }) => {
  const duplicate = { ...pickup, label: "Pickup Contact" };
  await page.route("**/api/customer/addresses", (route) => route.fulfill({ json: [duplicate] }));
  await page.goto("/member/saved-addresses");
  const card = page.locator("article.card");
  await expect(card.getByRole("heading", { name: "Pickup Contact" })).toBeVisible();
  await expect(card.getByText("Pickup Contact", { exact: true })).toHaveCount(1);
  await expect(card.getByText("09123456780", { exact: true })).toBeVisible();
});

test("changing a location invalidates saving until confirmation or cancellation", async ({
  page,
}) => {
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

test("address deletion needs confirmation and keeps errors visible", async ({ page }) => {
  let deletes = 0;
  await page.route("**/api/customer/addresses/pickup-1", (route) => {
    deletes++;
    return route.fulfill({ status: 404, json: { message: "Address not found" } });
  });
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Delete Home" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete saved address?" });
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: "Delete Home" })).toBeFocused();
  expect(deletes).toBe(0);
  await page.getByRole("button", { name: "Delete Home" }).click();
  await dialog.getByRole("button", { name: "Delete address", exact: true }).click();
  await expect(dialog.getByRole("alert")).toContainText("Address not found");
  expect(deletes).toBe(1);
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
});

test("pending address deletion keeps its dialog open and preserves other addresses", async ({
  page,
}) => {
  let items = [pickup, recipient];
  let writes = 0;
  let release!: () => void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/customer/addresses", (route) => route.fulfill({ json: items }));
  await page.route("**/api/customer/addresses/pickup-1", async (route) => {
    expect(route.request().method()).toBe("DELETE");
    writes++;
    await held;
    items = [recipient];
    await route.fulfill({ json: { message: "Deleted" } });
  });
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Delete Home" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText(pickup.formattedAddress);
  try {
    await dialog.getByRole("button", { name: "Delete address", exact: true }).click();
    await expect.poll(() => writes).toBe(1);
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
    release();
    await expect(dialog).not.toBeVisible();
    await expect(page.getByRole("heading", { name: "Saved addresses", exact: true })).toBeFocused();
    await expect(page.getByText("No saved pickup addresses.")).toBeVisible();
    await page.getByRole("button", { name: "Recipients", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Office", exact: true })).toBeVisible();
    expect(writes).toBe(1);
  } finally {
    release();
  }
});

for (const cod of [false, true])
  test(`scheduled booking ${cod ? "with" : "without"} COD submits once and shows returned totals`, async ({
    page,
  }, info) => {
    let writes = 0;
    let body: Record<string, unknown> | undefined;
    await page.route("**/api/customer/bookings", async (route) => {
      writes++;
      body = route.request().postDataJSON();
      await new Promise((resolve) => setTimeout(resolve, 150));
      return route.fulfill({
        json: {
          id: "order-new",
          referenceCode: "REF-NEW",
          currentStatus: "confirmed",
          deliveryFeeAmount: 125,
          codAmount: cod ? 250.5 : 0,
          totalCollectionAmount: cod ? 375.5 : 125,
        },
      });
    });
    await fillBooking(page, cod);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({
      path: info.outputPath(`review-${cod ? "cod" : "fee"}.png`),
      fullPage: true,
    });
    await page.getByRole("button", { name: "Confirm booking" }).dblclick();
    await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
    expect(writes).toBe(1);
    expect(body?.codAmount).toBe(cod ? 250.5 : 0);
    expect(body?.paymentOnDelivery).toBe(cod);
    expect(body).not.toHaveProperty("deliveryFeeAmount");
    expect(body).not.toHaveProperty("senderName");
    expect(body).not.toHaveProperty("remarks");
    await expect(page.getByRole("link", { name: "View booking", exact: true })).toHaveAttribute(
      "href",
      "/member/bookings/order-new",
    );
    // A separate address save failure must never turn a confirmed order into a retry.
    let addressWrites = 0;
    await page.route("**/api/customer/addresses", (route) => {
      if (route.request().method() === "POST") addressWrites++;
      return route.fulfill({ status: 503, json: { message: "Address service unavailable" } });
    });
    await page.getByRole("button", { name: "Save address", exact: true }).first().click();
    await expect(page.getByText("Address service unavailable", { exact: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Save address", exact: true }).first(),
    ).toBeEnabled();
    expect(addressWrites).toBe(0);
    await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
    expect(writes).toBe(1);
  });

test("quote changes require another review before creating an order", async ({ page }) => {
  let fee = 125,
    writes = 0;
  await page.route("**/api/customer/settings", (route) =>
    route.fulfill({ json: { ...settings, deliveryFeePhp: fee } }),
  );
  await page.route("**/api/customer/bookings", (route) => {
    writes++;
    return route.fulfill({
      json: {
        id: "order-new",
        referenceCode: "REF-NEW",
        currentStatus: "confirmed",
        deliveryFeeAmount: 150,
        codAmount: 0,
        totalCollectionAmount: 150,
      },
    });
  });
  await fillBooking(page);
  fee = 150;
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByText(/Delivery settings changed/)).toBeVisible();
  expect(writes).toBe(0);
  await expect(page.getByRole("complementary", { name: "Collection summary" })).toContainText(
    "150.00",
  );
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  expect(writes).toBe(1);
});

test("an uncertain response locks resubmission and preserves the check-orders action", async ({
  page,
}) => {
  let writes = 0;
  await page.route("**/api/customer/bookings", (route) => {
    writes++;
    return route.fulfill({
      status: 503,
      json: { message: "Connection lost", code: "UNAVAILABLE" },
    });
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
  expect(writes).toBe(1);
});

test("lost capacity blocks creation and Back preserves entered values", async ({ page }) => {
  await fillBooking(page, true);
  await page.route("**/api/customer/ai/capacity/*", (route) =>
    route.fulfill({
      json: {
        date: "2030-10-02",
        remainingCapacity: 0,
        totalCapacity: 100,
        usedCapacity: 100,
        source: "configured",
      },
    }),
  );
  let writes = 0;
  await page.route("**/api/customer/bookings", (route) => {
    writes++;
    return route.abort();
  });
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByText(/no available capacity/)).toBeVisible();
  expect(writes).toBe(0);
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
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("address-search.png"), fullPage: true });
});

test("lost address edit response is reconciled without repeating the write", async ({
  page,
}, info) => {
  let current = { ...pickup },
    writes = 0;
  await page.route("**/api/customer/addresses", (route) =>
    route.fulfill({ json: [current, recipient] }),
  );
  await page.route("**/api/customer/addresses/pickup-1", (route) => {
    writes++;
    current = { ...current, ...route.request().postDataJSON() };
    return route.fulfill({ status: 503, json: { message: "Response lost" } });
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
  expect(writes).toBe(1);
});

test("mismatched or unavailable saved address results keep the write locked", async ({ page }) => {
  let readsFail = false,
    writes = 0;
  await page.route("**/api/customer/addresses", (route) =>
    readsFail
      ? route.fulfill({ status: 503, json: { message: "Unavailable" } })
      : route.fulfill({ json: [pickup, recipient] }),
  );
  await page.route("**/api/customer/addresses/pickup-1", (route) => {
    writes++;
    return route.fulfill({ status: 503, json: { message: "Uncertain" } });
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
  expect(writes).toBe(1);
});

test("lost delete response checks absence and preserves other saved addresses", async ({
  page,
}) => {
  let removed = false,
    writes = 0;
  await page.route("**/api/customer/addresses", (route) =>
    route.fulfill({ json: removed ? [recipient] : [pickup, recipient] }),
  );
  await page.route("**/api/customer/addresses/pickup-1", (route) => {
    writes++;
    removed = true;
    return route.fulfill({ status: 503, json: { message: "Response lost" } });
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
  expect(writes).toBe(1);
});

test("saving a different address category opens the saved category", async ({ page }) => {
  let current = { ...pickup };
  await page.route("**/api/customer/addresses", (route) =>
    route.fulfill({ json: [current, recipient] }),
  );
  await page.route("**/api/customer/addresses/pickup-1", (route) => {
    current = { ...current, ...route.request().postDataJSON() };
    return route.fulfill({ json: current });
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
}) => {
  let newAddress: Record<string, unknown> | undefined,
    writes = 0;
  await page.route("**/api/customer/addresses", (route) => {
    if (route.request().method() === "POST") {
      writes++;
      newAddress = { ...route.request().postDataJSON(), id: "saved-new", createdAt: "2026-09-09" };
      return route.fulfill({ status: 503, json: { message: "Lost response" } });
    }
    return route.fulfill({ json: [pickup, recipient, ...(newAddress ? [newAddress] : [])] });
  });
  await page.route("**/api/customer/bookings", (route) =>
    route.fulfill({
      json: {
        id: "order-new",
        referenceCode: "REF-NEW",
        currentStatus: "confirmed",
        deliveryFeeAmount: 125,
        codAmount: 0,
        totalCollectionAmount: 125,
      },
    }),
  );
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
  expect(writes).toBe(1);
});

test("the same place for pickup and delivery is stopped before review", async ({ page }) => {
  // About 20 m from the pickup, under the backend's 40 m same-place radius.
  const nextDoor = {
    ...recipient,
    id: "next-door",
    label: "Next door",
    latitude: 14.5502,
    longitude: 121.02,
  };
  await page.route("**/api/customer/addresses", (route) =>
    route.fulfill({ json: [pickup, nextDoor] }),
  );
  let writes = 0;
  await page.route("**/api/customer/bookings", (route) => {
    writes++;
    return route.abort();
  });
  await page.goto("/member/bookings/new");
  await page.getByLabel("Saved pickup address").selectOption("pickup-1");
  await page.getByLabel("Saved recipient address").selectOption("next-door");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByText("Pickup and delivery addresses must be different.", { exact: false }),
  ).toBeVisible();
  await expect(page.getByLabel("What are you sending?")).toHaveCount(0);
  expect(writes).toBe(0);
});

test("parcel details are optional, checked like the backend and sent with the booking", async ({
  page,
}, info) => {
  let body: Record<string, unknown> | undefined;
  await page.route("**/api/customer/bookings", (route) => {
    body = route.request().postDataJSON();
    return route.fulfill({
      json: {
        id: "order-new",
        referenceCode: "REF-NEW",
        currentStatus: "confirmed",
        deliveryFeeAmount: 125,
        codAmount: 0,
        totalCollectionAmount: 125,
      },
    });
  });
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
