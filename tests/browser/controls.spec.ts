// Controls the feature specs did not exercise yet, found with the interaction
// inventory (tests/browser/inventory/coverage.json). Each test follows the
// control checklists in docs/FRONTEND-TEST-PLAN.md section 6.
import {
  test,
  expect,
  expectRequests,
  factories,
  pressEnterOn,
  sessionCookie,
  signInAs,
  tab,
} from "./support";
import type { Locator, Page } from "@playwright/test";

async function expectPasswordToggle(page: Page, label: string, scope: Page | Locator = page) {
  const field = scope.getByLabel(label, { exact: true });
  const show = scope.getByRole("button", { name: `Show ${label.toLowerCase()}`, exact: true });
  await expect(field).toHaveAttribute("type", "password");
  await expect(show).toHaveAttribute("aria-pressed", "false");
  await show.click();
  await expect(field).toHaveAttribute("type", "text");
  const hide = scope.getByRole("button", { name: `Hide ${label.toLowerCase()}`, exact: true });
  await expect(hide).toHaveAttribute("aria-pressed", "true");
  await hide.focus();
  await page.keyboard.press("Space");
  await expect(field).toHaveAttribute("type", "password");
  await expect(show).toHaveAttribute("aria-pressed", "false");
}

test("Skip to content moves keyboard focus into the main content", async ({ page }) => {
  await page.goto("/login");
  await tab(page);
  await expect(page.getByRole("link", { name: "Skip to content" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main-content$/);
  await tab(page);
  expect(await page.evaluate(() => document.activeElement?.closest("main") !== null)).toBe(true);
});

test("every password field's Show button reveals and hides the password", async ({
  page,
  context,
  api,
}) => {
  await page.goto("/login");
  await expectPasswordToggle(page, "Password");
  await page.goto("/register");
  await expectPasswordToggle(page, "Password");
  await expectPasswordToggle(page, "Confirm password");
  api.set({ "POST /api/auth/forgot-password": { json: { message: "We sent a code." } } });
  await page.goto("/forgot-password");
  await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
  await page.getByRole("button", { name: "Send code" }).click();
  await expectPasswordToggle(page, "New password");
  await expectPasswordToggle(page, "Confirm new password");
  await signInAs(context);
  await page.goto("/member/profile");
  const emailCard = page.locator("form").filter({ has: page.locator("#email-password") });
  await expectPasswordToggle(page, "Current password", emailCard);
  const passwordCard = page.locator("form").filter({ has: page.locator("#current-password") });
  await expectPasswordToggle(page, "Current password", passwordCard);
  await expectPasswordToggle(page, "New password", passwordCard);
  await expectPasswordToggle(page, "Confirm new password", passwordCard);
});

test("sign-in, registration and password reset link to each other", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await expect(page).toHaveURL(/\/forgot-password$/);
  await page.getByRole("link", { name: "Back to sign in" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL(/\/register$/);
  await page.getByRole("radio", { name: "DCPH ID photo", exact: true }).check();
  // "Take a photo" opens the camera on phones; the chosen image follows the same checks.
  const camera = page.locator("#id-camera");
  await expect(page.getByText("Take a photo", { exact: true })).toHaveAttribute("for", "id-camera");
  await expect(camera).toHaveAttribute("capture", "environment");
  await expect(camera).toHaveAttribute("accept", "image/jpeg,image/png,image/webp");
  await page.locator("form").getByRole("link", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("the missing page links back to the website", async ({ page, context }) => {
  await page.goto("/does-not-exist");
  await page.getByRole("link", { name: "Back to website" }).click();
  await expect(page).toHaveURL(/\/login(?:\?|$)/);
  await signInAs(context);
  await page.goto("/does-not-exist");
  await page.getByRole("link", { name: "Back to website" }).click();
  await expect(page).toHaveURL(/\/member$/);
});

test("the account menu and header Help keep the session", async ({ page, context }) => {
  const member = await signInAs(context);
  await page.goto("/member/orders");
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByRole("link", { name: "Your profile" }).click();
  await expect(page).toHaveURL(/\/member\/profile$/);
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.getByRole("banner").getByRole("link", { name: "Notification preferences" }).click();
  await expect(page).toHaveURL(/\/member\/notification-preferences$/);
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await page.locator("#account-links").getByRole("link", { name: "Help", exact: true }).click();
  await expect(page).toHaveURL(/\/help-faqs$/);
  // The header's own Help link is shown on wider screens.
  await page.goto("/member/orders");
  const headerHelp = page.locator(".header-help");
  if (await headerHelp.isVisible()) {
    await headerHelp.click();
    await expect(page).toHaveURL(/\/help-faqs$/);
  }
  expect((await sessionCookie(context))?.value).toBe(member.id);
});

test("order filters, paging and the order page's back link", async ({ page, context, api }) => {
  await signInAs(context);
  api.set({
    "GET /api/customer/bookings": ({ query }) => {
      const offset = Number(query.get("offset"));
      const limit = Number(query.get("limit"));
      const statuses = ["confirmed", "delivered", "cancelled"];
      return {
        json: factories.ordersPage(
          Array.from({ length: limit === 200 ? 30 : 20 }, (_, index) =>
            factories.orderSummaryOf({
              id: `order-${offset + index}`,
              referenceCode: `REF-${offset + index}`,
              currentStatus: statuses[index % 3],
            }),
          ),
          { total: limit === 200 ? 30 : 45, limit, offset, hasMore: offset < 40 && limit !== 200 },
        ),
      };
    },
    "GET /api/customer/bookings/:id": ({ params }) => ({
      json: factories.orderDetailOf({ id: params.id, referenceCode: `REF-${params.id}` }),
    }),
    "GET /api/customer/bookings/:id/tracking": {
      json: factories.tracking({ available: false, rider: null, location: null }),
    },
  });
  await page.goto("/member/orders");
  const previous = page.getByRole("button", { name: "Previous", exact: true });
  const next = page.getByRole("button", { name: "Next", exact: true });
  await expect(previous).toBeDisabled();
  await next.click();
  await expect(page).toHaveURL(/offset=20/);
  await expect(previous).toBeEnabled();
  await previous.click();
  await expect(page).toHaveURL(/offset=0/);
  await expect(previous).toBeDisabled();
  for (const [name, view, count] of [
    ["Ongoing", "active", "10 orders"],
    ["Delivered", "delivered", "10 orders"],
    ["Cancelled", "cancelled", "10 orders"],
    ["All", undefined, "45 orders"],
  ] as const) {
    const filter = page.getByRole("button", { name, exact: true });
    await filter.click();
    await expect(filter).toHaveAttribute("aria-pressed", "true");
    // "All" is the default view, so it leaves the view out of the address.
    if (view) await expect(page).toHaveURL(new RegExp(`view=${view}`));
    else await expect(page).not.toHaveURL(/view=/);
    await expect(page.getByText(count, { exact: true })).toBeVisible();
  }
  await page.getByRole("table", { name: "Orders" }).getByRole("link").first().click();
  await expect(page).toHaveURL(/\/member\/bookings\/order-0$/);
  await page.getByRole("link", { name: "← Orders" }).click();
  await expect(page).toHaveURL(/\/member\/orders$/);
});

test("Home's View all orders and Book a delivery links open their pages", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context);
  api.set({
    "GET /api/customer/bookings": {
      json: factories.ordersPage([
        factories.orderSummaryOf({ id: "order-1", currentStatus: "confirmed" }),
        factories.orderSummaryOf({ id: "order-2", currentStatus: "delivered" }),
      ]),
    },
  });
  await page.goto("/member");
  await page
    .getByRole("region", { name: "Ongoing orders" })
    .getByRole("link", { name: "View all orders" })
    .click();
  await expect(page).toHaveURL(/\/member\/orders\?view=active$/);
  await expect(page.getByRole("button", { name: "Ongoing", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.goto("/member");
  await page
    .getByRole("region", { name: "Recent orders" })
    .getByRole("link", { name: "View all orders" })
    .click();
  await expect(page).toHaveURL(/\/member\/orders$/);
  await page.goto("/member");
  await page.getByRole("main").getByRole("link", { name: "Book a delivery" }).click();
  await expect(page).toHaveURL(/\/member\/bookings\/new$/);
});

test("the delivery guide opens from Home later, and Book a delivery saves it first", async ({
  page,
  context,
}) => {
  await signInAs(context, "onboarding");
  const completions = expectRequests(page, "POST", "/api/customer/me/onboarding/complete");
  await page.goto("/member?onboarding=later");
  await page.getByRole("link", { name: "How to book and track a delivery" }).click();
  await expect(page).toHaveURL(/\/member\/onboarding$/);
  await page.getByRole("button", { name: "Book a delivery" }).click();
  await expect(page).toHaveURL(/\/member\/bookings\/new$/);
  await completions.toHaveCount(1);
});

test("inbox items mark as read and open their order; Preferences and Close work", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context);
  let read = false;
  const marks = expectRequests(page, "PATCH", "/api/customer/notifications/notice-1/read");
  api.set({
    "GET /api/customer/notifications": () => ({
      json: [
        factories.notification({
          id: "notice-1",
          title: "Out for delivery",
          isRead: read,
          data: { orderId: "order-2", type: "status" },
        }),
      ],
    }),
    "PATCH /api/customer/notifications/notice-1/read": () => {
      read = true;
      return { json: factories.notification({ id: "notice-1", isRead: true }) };
    },
    "GET /api/customer/bookings/order-2": {
      json: factories.orderDetailOf({ id: "order-2", referenceCode: "REF-002" }),
    },
  });
  await page.goto("/member/orders");
  const bell = page.getByRole("button", { name: /^Notifications/ });
  const panel = page.getByRole("region", { name: "Notification inbox" });
  await bell.click();
  await panel.getByRole("button", { name: "Mark as read" }).click();
  await expect(panel.getByRole("button", { name: "Mark as read" })).toHaveCount(0);
  await marks.toHaveCount(1);
  await expect(page.getByRole("button", { name: "Notifications", exact: true })).toBeVisible();
  await panel.getByRole("link", { name: "View order" }).click();
  await expect(page).toHaveURL(/\/member\/bookings\/order-2$/);
  await pressEnterOn(bell);
  await panel.getByRole("button", { name: "Close notifications" }).click();
  await expect(panel).toHaveCount(0);
  await expect(bell).toBeFocused();
  await bell.click();
  await panel.getByRole("link", { name: "Preferences" }).click();
  await expect(page).toHaveURL(/\/member\/notification-preferences$/);
});

test("each notification channel changes only itself, and Inbox opens the inbox", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context);
  let state = factories.preferences();
  const writes = expectRequests(page, "PATCH", "/api/customer/me/notification-preferences");
  api.set({
    "GET /api/customer/me/notification-preferences": () => ({ json: state }),
    "PATCH /api/customer/me/notification-preferences": ({ body }) => {
      const change = body as Record<keyof typeof state, Partial<(typeof state)["booking"]>>;
      const [group, channels] = Object.entries(change)[0] as [keyof typeof state, object];
      state = { ...state, [group]: { ...state[group], ...channels } };
      return { json: state };
    },
  });
  await page.goto("/member/notification-preferences");
  const groups = [
    ["Booking updates", "booking"],
    ["Delivery updates", "delivery"],
    ["Account and security", "account"],
    ["Promotions", "marketing"],
  ] as const;
  const expected: unknown[] = [];
  for (const [label, group] of groups)
    for (const [channelLabel, channel] of [
      ["In-app", "inApp"],
      ["Push", "push"],
    ] as const) {
      const checkbox = page.getByRole("checkbox", { name: `${label}: ${channelLabel}` });
      const before = state[group][channel];
      await checkbox.click();
      expected.push({ [group]: { [channel]: !before } });
      await writes.toHaveCount(expected.length);
      if (before) await expect(checkbox).not.toBeChecked();
      else await expect(checkbox).toBeChecked();
    }
  expect(writes.bodies()).toEqual(expected);
  await page.getByRole("main").getByRole("link", { name: "Inbox" }).click();
  await expect(page).toHaveURL(/\/member\?notifications=open$/);
  await expect(page.getByRole("region", { name: "Notification inbox" })).toBeVisible();
});

test("each proof image opens in the viewer, and Close image returns focus", async ({
  page,
  context,
  api,
  guards,
}) => {
  await signInAs(context);
  guards.allowHost("media.example.invalid");
  await context.route("https://media.example.invalid/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#f8dddd"/></svg>',
    }),
  );
  api.set({
    "GET /api/customer/bookings/order-3": {
      json: factories.orderDetailOf({
        id: "order-3",
        referenceCode: "REF-003",
        currentStatus: "delivered",
        pickupProof: factories.proof({ id: "pickup" }),
        pod: factories.proof({
          id: "delivery",
          signatureUrl: "https://media.example.invalid/signature.svg",
        }),
      }),
    },
  });
  await page.goto("/member/bookings/order-3");
  for (const [button, dialog] of [
    ["Enlarge pickup proof photo", "Pickup proof photo"],
    ["Enlarge delivery proof photo", "Delivery proof photo"],
    ["Enlarge recipient signature", "Recipient signature"],
  ]) {
    const opener = page.getByRole("button", { name: button });
    await pressEnterOn(opener);
    const viewer = page.getByRole("dialog", { name: dialog });
    await expect(viewer).toBeVisible();
    await viewer.getByRole("button", { name: "Close image" }).click();
    await expect(viewer).toBeHidden();
    await expect(opener).toBeFocused();
  }
});

test("every rating star can be chosen, and the chosen one is sent", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context);
  const ratings = expectRequests(page, "POST", "/api/customer/bookings/order-3/rating");
  api.set({
    "GET /api/customer/bookings/order-3": {
      json: factories.orderDetailOf({ id: "order-3", currentStatus: "delivered", canRate: true }),
    },
    "POST /api/customer/bookings/order-3/rating": {
      json: factories.rating({ orderId: "order-3", stars: 2, comment: null }),
    },
  });
  await page.goto("/member/bookings/order-3");
  await page.getByRole("button", { name: "Rate delivery" }).click();
  for (const name of ["1 star", "2 stars", "3 stars", "4 stars", "5 stars"]) {
    const star = page.getByRole("radio", { name });
    await star.check();
    await expect(star).toBeChecked();
  }
  // Arrow keys move between stars. WebKit does not focus a clicked radio.
  await page.getByRole("radio", { name: "5 stars" }).focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(page.getByRole("radio", { name: "2 stars" })).toBeChecked();
  await page.getByRole("button", { name: "Submit rating" }).click();
  await ratings.toHaveBodies([{ stars: 2 }]);
});

test("the location picker opens from the booking form and Cancel keeps the form", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context);
  api.set({ "GET /api/customer/addresses": { json: [] } });
  await page.goto("/member/bookings/new");
  const region = page.getByRole("region", { name: "Pickup location" });
  const choose = region.getByRole("button", { name: "Choose location", exact: true });
  await pressEnterOn(choose);
  // No Maps key in the fixture build: the picker explains and offers a retry.
  await expect(
    region.getByText(/Location search is currently unavailable|The map could not load/),
  ).toBeVisible();
  await expect(region.getByRole("button", { name: "Confirm location" })).toBeDisabled();
  await region.getByRole("button", { name: "Retry map" }).click();
  await expect(
    region.getByText(/Location search is currently unavailable|The map could not load/),
  ).toBeVisible();
  await region.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(choose).toBeFocused();
});

test("Keep upright and a changed recipient number are sent, and confirmation saves an address under a new label", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context);
  const pickup = factories.address();
  const recipient = factories.address({
    id: "recipient-1",
    label: "Office",
    formattedAddress: "Test recipient address",
    latitude: 14.553,
    longitude: 121.022,
    addressType: "recipient",
    personName: "Test Recipient",
    contactNumber: "09123456789",
  });
  const bookings = expectRequests(page, "POST", "/api/customer/bookings");
  const addresses = expectRequests(page, "POST", "/api/customer/addresses");
  let saved: unknown[] = [pickup, recipient];
  api.set({
    "GET /api/customer/addresses": () => ({ json: saved }),
    "POST /api/customer/bookings": { json: factories.bookingCreatedOf() },
    "POST /api/customer/addresses": ({ body }) => {
      const address = factories.address({
        ...(body as object),
        id: "saved-new",
        createdAt: "2026-10-14",
      });
      saved = [...saved, address];
      return { json: address };
    },
  });
  await page.goto("/member/bookings/new");
  await page.getByLabel("Saved pickup address").selectOption("pickup-1");
  await page.getByLabel("Saved recipient address").selectOption("recipient-1");
  await expect(page.getByLabel("Recipient mobile number")).toHaveValue("09123456789");
  await page.getByLabel("Recipient mobile number").fill("09170000001");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("What are you sending?").fill("Plant");
  await page.getByLabel("Keep upright", { exact: true }).check();
  await page.getByLabel("Pickup date", { exact: true }).fill("2030-10-01");
  await page.getByLabel("Delivery date", { exact: true }).fill("2030-10-02");
  await page.getByRole("button", { name: "Review booking" }).click();
  await expect(page.getByRole("main")).toContainText("Handling: Keep upright");
  await page.getByRole("button", { name: "Confirm booking" }).click();
  await expect(page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
  await bookings.toHaveCount(1);
  expect(bookings.bodies()[0]).toMatchObject({
    itemDescription: "Plant",
    keepUpright: true,
    recipientContact: "09170000001",
  });
  await expect(page.getByRole("link", { name: "Your orders" })).toHaveAttribute(
    "href",
    "/member/orders",
  );
  const section = page
    .locator("section")
    .filter({ has: page.getByRole("heading", { name: "Save pickup address", exact: true }) })
    .last();
  await section.getByLabel("Address label").fill("Mum's house");
  await section.getByRole("button", { name: "Save address", exact: true }).click();
  await expect(section.getByRole("status")).toContainText("Address saved.");
  await addresses.toHaveCount(1);
  expect(addresses.bodies()[0]).toMatchObject({ label: "Mum's house", addressType: "sender" });
});

test("the address form edits contact, mobile, notes and default, and a new address needs a location", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context);
  let current = factories.address();
  const edits = expectRequests(page, "PATCH", "/api/customer/addresses/pickup-1");
  api.set({
    "GET /api/customer/addresses": () => ({ json: [current] }),
    "PATCH /api/customer/addresses/pickup-1": ({ body }) => {
      current = factories.address({ ...current, ...(body as object) });
      return { json: current };
    },
  });
  await page.goto("/member/saved-addresses");
  await page.getByRole("button", { name: "Recipients", exact: true }).click();
  await page.getByRole("button", { name: "Pickup", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pickup", exact: true })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  // Cancel leaves an edit without saving.
  await page.getByRole("button", { name: "Edit Home" }).click();
  await page.getByLabel("Contact name").fill("Someone else");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Saved addresses", exact: true })).toBeVisible();
  expect(edits.count).toBe(0);
  await page.getByRole("button", { name: "Edit Home" }).click();
  await page.getByLabel("Contact name").fill("Maria Santos");
  await page.getByLabel("Mobile number", { exact: true }).fill("09171234567");
  await page.getByLabel("Address notes").fill("Blue gate");
  await page.getByLabel("Mark as a default address").uncheck();
  await page.getByRole("button", { name: "Save address", exact: true }).click();
  await edits.toHaveCount(1);
  expect(edits.bodies()[0]).toMatchObject({
    personName: "Maria Santos",
    contactNumber: "09171234567",
    notes: "Blue gate",
    isDefault: false,
  });
  // A new address cannot be saved until a location is chosen on the map.
  await page.getByRole("button", { name: "Add address" }).click();
  await expect(page.getByRole("heading", { name: "Add address" })).toBeVisible();
  await page.getByLabel("Label", { exact: true }).fill("Warehouse");
  await expect(page.getByRole("button", { name: "Save address", exact: true })).toBeDisabled();
  const address = page.getByRole("region", { name: "Address", exact: true });
  await address.getByRole("button", { name: "Choose location", exact: true }).click();
  await expect(
    address.getByText(/Location search is currently unavailable|The map could not load/),
  ).toBeVisible();
  await address.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: "Cancel", exact: true }).last().click();
  await expect(page.getByRole("heading", { name: "Saved addresses", exact: true })).toBeVisible();
});

test("the reschedule and rating dialogs close with Close or Escape and send nothing", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context);
  const writes = expectRequests(page, "PATCH", "/api/customer/bookings/:id/reschedule");
  const ratings = expectRequests(page, "POST", "/api/customer/bookings/:id/rating");
  api.set({
    "GET /api/customer/bookings/order-1": {
      json: factories.orderDetailOf({ id: "order-1", currentStatus: "confirmed" }),
    },
    "GET /api/customer/bookings/order-3": {
      json: factories.orderDetailOf({ id: "order-3", currentStatus: "delivered", canRate: true }),
    },
    "GET /api/customer/bookings/:id/tracking": {
      json: factories.tracking({ available: false, rider: null, location: null }),
    },
  });
  for (const [path, opener] of [
    ["/member/bookings/order-1", "Reschedule"],
    ["/member/bookings/order-3", "Rate delivery"],
  ]) {
    await page.goto(path);
    const trigger = page.getByRole("button", { name: opener, exact: true });
    await pressEnterOn(trigger);
    await page.getByRole("dialog").getByRole("button", { name: "Close", exact: true }).click();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  expect(writes.count + ratings.count).toBe(0);
});

test("the public header and Legal footer open their pages", async ({ page }) => {
  for (const name of [
    "Delivery guidelines",
    "Terms of Service",
    "Privacy Policy",
    "Contact support",
  ]) {
    await page.goto("/login");
    await page
      .getByRole("contentinfo")
      .getByRole("navigation", { name: "Legal" })
      .getByRole("link", { name })
      .click();
    await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
  }
  await page.getByRole("banner").getByRole("link", { name: "Help", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Help", level: 1 })).toBeVisible();
  // The logo goes to member Home, which asks a signed-out visitor to sign in.
  await page.getByRole("link", { name: "Renier Express home" }).click();
  await expect(page).toHaveURL(/\/login\?returnTo=%2Fmember$/);
});
