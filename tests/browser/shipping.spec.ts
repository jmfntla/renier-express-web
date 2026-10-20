import {
  test,
  expect,
  expectNoHorizontalScroll,
  expectRequests,
  factories,
  pressEnterOn,
  signInAs,
} from "./support";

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
