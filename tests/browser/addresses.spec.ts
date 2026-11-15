// Saved addresses (account-and-addresses.md §3, Figma 15, 17 and 26). The
// fixture build has no Maps key, so a new address cannot get a place here;
// adding one is covered in tests/unit/address-form.test.tsx.
import {
  test,
  expect,
  expectNoHorizontalScroll,
  expectRequests,
  factories,
  pressEnterOn,
  signInAs,
} from "./support";

const pickup = factories.address();
const shop = factories.address({
  id: "shop-1",
  label: "Shop",
  formattedAddress: "Shop pickup address",
  latitude: 14.56,
  longitude: 121.03,
  notes: undefined,
  createdAt: "2026-09-02",
});
const recipient = factories.address({
  id: "recipient-1",
  label: "Office",
  formattedAddress: "Test recipient address",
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
    "GET /api/customer/addresses": { json: [pickup, shop, recipient] },
    "GET /api/customer/settings": { json: factories.settings() },
  });
});

test("the two lists are in the URL with counts, and cards show only mobile's fields", async ({
  page,
}, info) => {
  await page.goto("/member/saved-addresses");
  const lists = page.getByRole("group", { name: "Address lists" });
  await expect(lists.getByRole("link", { name: "Pickup addresses (2)" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  const home = page.getByRole("listitem").filter({ hasText: "Test pickup address" });
  await expect(home.getByRole("heading", { name: "Home" })).toBeVisible();
  await expect(home).toContainText("Pickup Contact · 0912 345 6780");
  await expect(home).toContainText("Keep these saved notes");
  // No Default badge and no search: neither exists in the app.
  await expect(page.getByText(/default/i)).toHaveCount(0);
  await expect(page.getByRole("searchbox", { name: /saved addresses/i })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Add pickup address" })).toHaveAttribute(
    "href",
    "/member/saved-addresses/new?type=pickup",
  );
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("addresses.png"), fullPage: true });
  await lists.getByRole("link", { name: "Recipients (1)" }).click();
  await expect(page).toHaveURL(/type=recipients/);
  await expect(page.getByRole("heading", { name: "Office" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Add recipient" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Office" })).toBeVisible();
});

test("a saved address does not repeat a contact name identical to its label", async ({
  page,
  api,
}) => {
  api.set({ "GET /api/customer/addresses": { json: [{ ...pickup, label: "Pickup Contact" }] } });
  await page.goto("/member/saved-addresses");
  const card = page.getByRole("listitem");
  await expect(card.getByRole("heading", { name: "Pickup Contact" })).toBeVisible();
  await expect(card.getByText("0912 345 6780", { exact: true })).toBeVisible();
});

test("an empty list has one Add button inside it", async ({ page, api }) => {
  api.set({ "GET /api/customer/addresses": { json: [recipient] } });
  await page.goto("/member/saved-addresses");
  await expect(page.getByRole("heading", { name: "No pickup addresses yet." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Add pickup address" })).toHaveCount(1);
});

test("delete asks first, as the app does; Cancel sends nothing", async ({ page }) => {
  const deletes = expectRequests(page, "DELETE", "/api/customer/addresses/pickup-1");
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Delete Home" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Delete Home?" });
  await expect(dialog).toContainText(
    "This removes the saved address. Bookings already made with it are not affected.",
  );
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
  expect(deletes.count).toBe(0);
});

test("a confirmed delete turns the card into a line naming what was removed", async ({
  page,
  api,
}) => {
  const deletes = expectRequests(page, "DELETE", "/api/customer/addresses/pickup-1");
  api.set({ "DELETE /api/customer/addresses/pickup-1": { json: { deleted: true } } });
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Delete Home" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  const line = page.getByRole("status").filter({ hasText: "Home deleted." });
  await expect(line).toBeFocused();
  await expect(page.getByRole("heading", { name: "Home", exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Shop" })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await deletes.toHaveCount(1);
});

test("a refused delete keeps the card with the backend message", async ({ page, api }) => {
  api.set({
    "DELETE /api/customer/addresses/pickup-1": {
      status: 404,
      json: { message: "Address not found" },
    },
  });
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Delete Home" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  const card = page.getByRole("listitem").filter({ hasText: "Test pickup address" });
  await expect(card.getByRole("alert")).toHaveText("Address not found");
  await expect(card.getByRole("button", { name: "Delete Home" })).toBeEnabled();
});

test("a lost delete is checked by reading the list, never resent", async ({ page, api }) => {
  let removed = false;
  const deletes = expectRequests(page, "DELETE", "/api/customer/addresses/pickup-1");
  api.set({
    "GET /api/customer/addresses": () => ({
      json: removed ? [shop, recipient] : [pickup, shop, recipient],
    }),
    "DELETE /api/customer/addresses/pickup-1": () => {
      removed = true;
      return { status: 503, json: { message: "Response lost" } };
    },
  });
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Delete Home" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("We couldn't confirm the delete.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Delete Shop" })).toBeDisabled();
  await page.getByRole("button", { name: "Check if it was deleted" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Home deleted." })).toBeFocused();
  await expect(page.getByRole("button", { name: "Delete Shop" })).toBeEnabled();
  expect(deletes.count).toBe(1);
});

test("edit keeps the place and type, sends no Default, and returns to the list", async ({
  page,
  api,
}) => {
  let current: Address = { ...pickup };
  const edits = expectRequests(page, "PATCH", "/api/customer/addresses/pickup-1");
  api.set({
    "GET /api/customer/addresses": () => ({ json: [current, shop, recipient] }),
    "PATCH /api/customer/addresses/pickup-1": ({ body }) => {
      current = { ...current, ...(body as Partial<Address>) };
      return { json: current };
    },
  });
  await page.goto("/member/saved-addresses");
  await page.getByRole("link", { name: "Edit Home" }).click();
  await expect(page).toHaveURL(/\/member\/saved-addresses\/pickup-1\/edit$/);
  await expect(page.getByRole("heading", { name: "Edit Home", level: 1 })).toBeVisible();
  await expect(page.getByRole("group", { name: "Address" })).toContainText("Test pickup address");
  // No address type select and no Default checkbox.
  await expect(page.getByRole("combobox", { name: /type/i })).toHaveCount(0);
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await page.getByLabel(/^Label/).fill("Main home");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page).toHaveURL(/\/member\/saved-addresses\?type=pickup$/);
  await expect(page.getByRole("status").filter({ hasText: "Main home updated." })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Main home" })).toBeVisible();
  await edits.toHaveCount(1);
  const sent = edits.bodies()[0];
  expect(sent).toMatchObject({
    label: "Main home",
    latitude: pickup.latitude,
    longitude: pickup.longitude,
    placeId: "place-home",
    notes: pickup.notes,
    isDefault: false,
    addressType: "sender",
    personName: pickup.personName,
    contactNumber: pickup.contactNumber,
  });
  expect(sent).not.toHaveProperty("id");
});

test("clearing the notes sends them empty so the old note does not stay", async ({ page, api }) => {
  const edits = expectRequests(page, "PATCH", "/api/customer/addresses/pickup-1");
  api.set({ "PATCH /api/customer/addresses/pickup-1": { json: { ...pickup, notes: "" } } });
  await page.goto("/member/saved-addresses/pickup-1/edit");
  await page.getByLabel(/^Notes for the rider/).fill("");
  await page.getByRole("button", { name: "Save address" }).click();
  await edits.toHaveCount(1);
  expect(edits.bodies()[0]).toMatchObject({ notes: "" });
});

test("a place outside the delivery area cannot be saved", async ({ page, api }) => {
  const edits = expectRequests(page, "PATCH", "/api/customer/addresses/pickup-1");
  api.set({
    "GET /api/customer/addresses": {
      json: [{ ...pickup, latitude: 10.3, longitude: 123.9 }, shop, recipient],
    },
  });
  await page.goto("/member/saved-addresses/pickup-1/edit");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(
    page.getByText(
      "The address selected is not covered by Renier Express. Please select an address inside the geographic scope of Renier Express.",
    ),
  ).toBeVisible();
  expect(edits.count).toBe(0);
});

test("label suggestions fill the label: places for pickup, the name for a recipient", async ({
  page,
}) => {
  await page.goto("/member/saved-addresses/new?type=pickup");
  const pickupSuggestions = page.getByRole("group", { name: "Suggested labels" });
  // Home and Shop are taken by saved pickup addresses.
  await expect(pickupSuggestions.getByRole("button")).toHaveText(["Office", "Warehouse"]);
  await pickupSuggestions.getByRole("button", { name: "Warehouse" }).click();
  await expect(page.getByLabel(/^Label/)).toHaveValue("Warehouse");
  await page.goto("/member/saved-addresses/new?type=recipients");
  await page.getByLabel(/^Contact name/).fill("Maria Santos");
  await expect(
    page.getByRole("group", { name: "Suggested labels" }).getByRole("button"),
  ).toHaveText(["Maria Santos"]);
});

test("problems show at their fields: a used label, a missing name and a bad number", async ({
  page,
}) => {
  const edits = expectRequests(page, "PATCH", "/api/customer/addresses/pickup-1");
  await page.goto("/member/saved-addresses/pickup-1/edit");
  await page.getByLabel(/^Label/).fill(" shop ");
  await page.getByLabel(/^Contact name/).fill("");
  await page.getByLabel(/^Contact mobile/).fill("0912");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(
    page.getByText(
      "You already have an address called Shop. Use a different name, such as Shop, Malolos.",
    ),
  ).toBeVisible();
  await expect(page.getByLabel(/^Label/)).toBeFocused();
  await expect(page.getByLabel(/^Contact name/)).toHaveAccessibleDescription(/Enter a name\./);
  await expect(page.getByLabel(/^Contact mobile/)).toHaveAccessibleDescription(
    /Enter an 11-digit mobile number starting with 09\./,
  );
  // The same label is fine in the other list.
  await page.getByLabel(/^Label/).fill("Office");
  await expect(page.getByText(/already have an address/)).toHaveCount(0);
  expect(edits.count).toBe(0);
});

test("a new pickup address starts with the member's details and needs a place", async ({
  page,
}) => {
  const creates = expectRequests(page, "POST", "/api/customer/addresses");
  await page.goto("/member/saved-addresses/new?type=pickup");
  await expect(page.getByRole("heading", { name: "Add pickup address", level: 1 })).toBeVisible();
  await expect(page.getByLabel(/^Contact name/)).toHaveValue("Test Member");
  await expect(page.getByLabel(/^Contact mobile/)).toHaveValue("09123456789");
  await page.getByLabel(/^Label/).fill("Warehouse");
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("Pick this address on the map before saving.")).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Address" })).toBeFocused();
  expect(creates.count).toBe(0);
  await page.goto("/member/saved-addresses/new?type=recipients");
  await expect(page.getByRole("heading", { name: "Add recipient", level: 1 })).toBeVisible();
  await expect(page.getByLabel(/^Contact name/)).toHaveValue("");
});

test("an address the app saved without a map point asks for one before saving", async ({
  page,
  api,
}) => {
  api.set({
    "GET /api/customer/addresses": { json: [{ ...pickup, latitude: 0, longitude: 0 }] },
  });
  await page.goto("/member/saved-addresses/pickup-1/edit");
  await expect(
    page.getByText("This address isn't on the map yet. Choose it on the map before saving."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save address" }).click();
  await expect(page.getByText("Pick this address on the map before saving.")).toBeVisible();
});

test("Cancel with changes asks first; Keep editing keeps them", async ({ page }) => {
  await page.goto("/member/saved-addresses/pickup-1/edit");
  await page.getByLabel(/^Label/).fill("Changed");
  await page.getByRole("link", { name: "Cancel" }).click();
  const dialog = page.getByRole("alertdialog", { name: "Discard your changes?" });
  await expect(dialog.getByRole("button", { name: "Keep editing" })).toBeFocused();
  await dialog.getByRole("button", { name: "Keep editing" }).click();
  await expect(page.getByLabel(/^Label/)).toHaveValue("Changed");
  await page.getByRole("link", { name: "Cancel" }).click();
  await dialog.getByRole("button", { name: "Discard" }).click();
  await expect(page).toHaveURL(/\/member\/saved-addresses\?type=pickup$/);
});

test("a lost edit is checked, not resent; a mismatch or failed read says so", async ({
  page,
  api,
}) => {
  let current: Address = { ...pickup };
  let applied = false;
  let readsFail = false;
  const edits = expectRequests(page, "PATCH", "/api/customer/addresses/pickup-1");
  api.set({
    "GET /api/customer/addresses": () =>
      readsFail
        ? { status: 503, json: { message: "Unavailable" } }
        : { json: [applied ? current : pickup, shop, recipient] },
    "PATCH /api/customer/addresses/pickup-1": ({ body }) => {
      current = { ...current, ...(body as Partial<Address>) };
      return { status: 503, json: { message: "Response lost" } };
    },
  });
  await page.goto("/member/saved-addresses/pickup-1/edit");
  await page.getByLabel(/^Label/).fill("Updated pickup");
  await page.getByRole("button", { name: "Save address" }).click();
  const notice = page.getByRole("alert").filter({ hasText: "We couldn't confirm" });
  await expect(notice).toBeFocused();
  await expect(page.getByRole("button", { name: "Save address" })).toBeDisabled();
  readsFail = true;
  await page.getByRole("button", { name: "Check if it was saved" }).click();
  await expect(
    page.getByText("We couldn't check. Try again when you're back online."),
  ).toBeVisible();
  readsFail = false;
  applied = true;
  await page.getByRole("button", { name: "Check if it was saved" }).click();
  await expect(page).toHaveURL(/\/member\/saved-addresses\?type=pickup$/);
  await expect(page.getByRole("heading", { name: "Updated pickup" })).toBeVisible();
  await edits.toHaveCount(1);
});

test("an unknown address id says it no longer exists", async ({ page }) => {
  await page.goto("/member/saved-addresses/missing-1/edit");
  await expect(page.getByRole("heading", { name: "This address no longer exists." })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to saved addresses" })).toHaveAttribute(
    "href",
    "/member/saved-addresses?type=pickup",
  );
});

test("Adjust on map and Change on the edit form keep the place when closed without a choice", async ({
  page,
}) => {
  await page.goto("/member/saved-addresses/pickup-1/edit");
  const place = page.getByRole("group", { name: "Address" });
  const adjust = place.getByRole("button", { name: "Adjust on map" });
  // WebKit does not focus a clicked button, so the keyboard opens it.
  await pressEnterOn(adjust);
  const dialog = page.getByRole("dialog", { name: "Choose pickup address" });
  await expect(dialog.getByText("The map couldn't load.")).toBeVisible();
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(adjust).toBeFocused();
  await place.getByRole("button", { name: "Change address" }).click();
  const search = page.getByRole("combobox", { name: "Address" });
  await expect(search).toBeFocused();
  await search.press("Escape");
  await expect(page.getByRole("group", { name: "Address" })).toContainText("Test pickup address");
});
