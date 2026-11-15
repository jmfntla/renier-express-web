// Every page state from docs/FRONTEND-TEST-PLAN.md section 4, rendered with
// fixtures. Used by the interaction inventory, the accessibility scans and the
// visual comparisons. IDs are the section 4 row, with a suffix when a row has
// several states.
import { expect, type BrowserContext, type Page } from "@playwright/test";
import {
  expectInteractive,
  factories,
  fillParcel,
  signInAs,
  type Account,
  type Guards,
  type MockApi,
} from "../support";

export type StateContext = { page: Page; context: BrowserContext; api: MockApi; guards: Guards };

/** A page state. Its priority (P1 or P2) is in coverage.json. */
export type PageState = {
  id: string;
  title: string;
  /** Signed-in account, or none for public pages. */
  account?: Account;
  setup: (state: StateContext) => Promise<void>;
};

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
  placeId: "place-office",
  isDefault: false,
  notes: null,
});
const orders = [
  factories.orderSummaryOf({ id: "order-1", referenceCode: "REF-001" }),
  factories.orderSummaryOf({
    id: "order-2",
    referenceCode: "REF-002",
    currentStatus: "out_for_delivery",
  }),
  factories.orderSummaryOf({ id: "order-3", referenceCode: "REF-003", currentStatus: "delivered" }),
];
const activeOrder = factories.orderDetailOf({
  id: "order-1",
  referenceCode: "REF-001",
  currentStatus: "confirmed",
  orderedByName: "Test Sender",
  orderedByContact: "09123456780",
  paymentOnDelivery: true,
  codAmount: 250,
  deliveryFeeAmount: 125,
  totalCollectionAmount: 375,
  history: [
    { id: "h1", toStatus: "order_placed", createdAt: "2026-09-01T00:00:00Z", remarks: null },
    { id: "h2", toStatus: "confirmed", createdAt: "2026-09-01T01:00:00Z", remarks: null },
  ],
});
const movingOrder = factories.orderDetailOf({
  ...activeOrder,
  id: "order-2",
  referenceCode: "REF-002",
  currentStatus: "out_for_delivery",
  editability: factories.editabilityFor("out_for_delivery"),
  estimatedDeliveryMinutes: 35,
  etaSource: "xgboost",
  etaComputedAt: "2026-10-14T01:50:00Z",
  pickupProof: factories.proof({ id: "pickup-proof" }),
});
const deliveredOrder = factories.orderDetailOf({
  ...activeOrder,
  id: "order-3",
  referenceCode: "REF-003",
  currentStatus: "delivered",
  editability: factories.editabilityFor("delivered"),
  canRate: true,
  pickupProof: factories.proof({ id: "pickup-proof" }),
  pod: factories.proof({
    id: "delivery-proof",
    signatureUrl: "https://media.example.invalid/signature.svg",
    amountCollected: 375,
    paymentStatus: "paid",
  }),
});
const notTracked = factories.tracking({ available: false, rider: null, location: null });

async function memberPage(
  { page, guards }: StateContext,
  path: string,
  ready: Parameters<Page["getByRole"]>,
) {
  guards.allowHost("media.example.invalid");
  await page.context().route("https://media.example.invalid/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="200"><rect width="300" height="200" fill="#f8dddd"/></svg>',
    }),
  );
  await page.goto(path);
  await expect(page.getByRole(...ready).first()).toBeVisible();
}

async function bookingFilled(state: StateContext) {
  const { page } = state;
  await memberPage(state, "/member/bookings/new", ["heading", { name: "Book a delivery" }]);
  await expect(page.getByRole("group", { name: "Pickup address" })).toBeVisible();
  await page.getByRole("combobox", { name: "Delivery address" }).click();
  await page.getByRole("option", { name: /^Office/ }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("What are you sending?").fill("Test parcel");
  await fillParcel(page);
}

/** The filled booking, on its Review step. */
async function bookingReview(state: StateContext) {
  const { page } = state;
  await bookingFilled(state);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByRole("heading", { name: "Step 4 of 4: Review" })).toBeVisible();
}

async function registrationDetails(page: Page, path = "/register") {
  await page.goto(path);
  await expectInteractive(page.getByLabel(/^First name/));
  await page.getByLabel(/^First name/).fill("Test");
  await page.getByLabel(/^Last name/).fill("Member");
  await page.getByLabel(/^Mobile number/).fill("09123456789");
  await page.getByLabel(/^Email/).fill("member@example.invalid");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Choose a password" })).toBeVisible();
}

async function registrationReview(page: Page) {
  await registrationDetails(page, "/register?token=Abcdef1234");
  await page.locator("#password").fill("Testing123!");
  await page.locator("#confirm-password").fill("Testing123!");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Check your details" })).toBeVisible();
}

async function openDialog(page: Page, button: string, dialog: string) {
  await page.getByRole("button", { name: button, exact: true }).click();
  await expect(page.getByRole("dialog", { name: dialog })).toBeVisible();
}

export const pageStates: PageState[] = [
  // Public pages (section 4.1)
  {
    id: "FE-PUB-01",
    title: "Sign in",
    setup: async ({ page }) => {
      await page.goto("/login");
      await expect(page.getByRole("heading", { name: "Sign in", exact: true })).toBeVisible();
    },
  },
  {
    id: "FE-PUB-02-fields",
    title: "Sign in with field errors",
    setup: async ({ page }) => {
      await page.goto("/login");
      await expectInteractive(page.getByRole("button", { name: "Sign in", exact: true }));
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page.getByText("Enter a valid email address.")).toBeVisible();
    },
  },
  {
    id: "FE-PUB-02-backend",
    title: "Sign in with a backend error",
    setup: async ({ page }) => {
      await page.goto("/login");
      await expectInteractive(page.getByLabel("Email", { exact: true }));
      await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
      await page.getByLabel("Password", { exact: true }).fill("not-the-password");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page.getByRole("main").getByRole("alert")).toContainText(
        "Invalid email or password.",
      );
    },
  },
  {
    id: "FE-PUB-03",
    title: "Register, your details",
    setup: async ({ page }) => {
      await page.goto("/register");
      await expect(page.getByRole("heading", { name: "Create your account" })).toBeVisible();
    },
  },
  {
    id: "FE-PUB-03-password",
    title: "Register, password with the checklist",
    setup: async ({ page }) => {
      await registrationDetails(page);
      await page.locator("#password").fill("Testing123!");
    },
  },
  {
    id: "FE-PUB-04",
    title: "Register, membership with an invite code",
    setup: async ({ page }) => {
      await registrationDetails(page, "/register?token=Abcdef1234");
      await page.locator("#password").fill("Testing123!");
      await page.locator("#confirm-password").fill("Testing123!");
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(page.getByLabel(/^Or an invite code/)).toHaveValue("Abcdef1234");
    },
  },
  {
    id: "FE-PUB-04-review",
    title: "Register, review",
    setup: async ({ page, api }) => {
      api.set({ "GET /api/auth/invite": { json: { valid: true, message: "Valid" } } });
      await registrationReview(page);
    },
  },
  {
    id: "FE-PUB-05",
    title: "Register with an uncertain result",
    setup: async ({ page, api }) => {
      api.set({
        "GET /api/auth/invite": { json: { valid: true, message: "Valid" } },
        "POST /api/auth/register": { abort: "failed" },
      });
      await registrationReview(page);
      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: "Create account", exact: true }).click();
      await expect(
        page.getByRole("heading", { name: "We couldn't confirm your registration" }),
      ).toBeVisible();
    },
  },
  {
    id: "FE-PUB-06",
    title: "Reset password, email step",
    setup: async ({ page }) => {
      await page.goto("/forgot-password");
      await expect(page.getByRole("button", { name: "Send code" })).toBeVisible();
    },
  },
  {
    id: "FE-PUB-07",
    title: "Reset password, code step",
    setup: async ({ page, api }) => {
      api.set({
        "POST /api/auth/forgot-password": { json: { message: "We sent a 6-digit code." } },
      });
      await page.goto("/forgot-password");
      await expectInteractive(page.getByLabel("Email", { exact: true }));
      await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
      await page.getByRole("button", { name: "Send code" }).click();
      await expect(page.getByRole("heading", { name: "Enter the code" })).toBeVisible();
    },
  },
  {
    id: "FE-PUB-08",
    title: "Reset password, done",
    setup: async ({ page, api }) => {
      api.set({
        "POST /api/auth/forgot-password": { json: { message: "We sent a 6-digit code." } },
        "POST /api/auth/reset-password": { json: { message: "Password updated." } },
      });
      await page.goto("/forgot-password");
      await expectInteractive(page.getByLabel("Email", { exact: true }));
      await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
      await page.getByRole("button", { name: "Send code" }).click();
      await page.getByLabel(/^6-digit code/).fill("123456");
      await page.locator("#reset-new-password").fill("New-password1");
      await page.locator("#reset-confirm-password").fill("New-password1");
      await page.getByRole("button", { name: "Set new password" }).click();
      await expect(page.getByRole("heading", { name: "Password updated" })).toBeVisible();
    },
  },
  {
    id: "FE-PUB-09",
    title: "Help",
    setup: async ({ page }) => {
      await page.goto("/help-faqs");
      await expect(page.getByRole("heading", { name: "Help", level: 1 })).toBeVisible();
    },
  },
  {
    id: "FE-PUB-09-download",
    title: "Android app",
    setup: async ({ page }) => {
      await page.goto("/download");
      await expect(
        page.getByRole("heading", { name: "Renier Express for Android", level: 1 }),
      ).toBeVisible();
    },
  },
  ...(
    [
      ["guidelines", "/delivery-guidelines", "Delivery guidelines"],
      ["privacy", "/privacy-policy", "Privacy Policy"],
      ["terms", "/terms-of-service", "Terms of Service"],
      ["contact", "/contact-support", "Support"],
    ] as const
  ).map(([suffix, path, title]): PageState => ({
    id: `FE-PUB-10-${suffix}`,
    title,
    setup: async ({ page }) => {
      await page.goto(path);
      await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    },
  })),
  {
    id: "FE-PUB-11",
    title: "Account status, rejected",
    account: "rejected",
    setup: async ({ page }) => {
      await page.goto("/account-status/rejected");
      await expect(page.getByRole("heading", { name: "Registration not approved" })).toBeVisible();
    },
  },
  {
    id: "FE-PUB-11-suspended",
    title: "Account suspended",
    setup: async ({ page }) => {
      await page.goto("/account-status/suspended");
      await expect(page.getByRole("heading", { name: "Account suspended" })).toBeVisible();
    },
  },
  {
    id: "FE-PUB-12-missing",
    title: "Missing page",
    setup: async ({ page }) => {
      await page.goto("/does-not-exist");
      await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
    },
  },
  {
    id: "FE-PUB-12-error",
    title: "Route error",
    setup: async ({ page, context, guards }) => {
      // React logs the omitted server render error before the error page takes over.
      guards.allowConsoleError(/Minified React error #441;/);
      await signInAs(context, "approved", { id: "fixture-service-outage" });
      await page.goto("/member/orders");
      await expect(
        page.getByRole("heading", { name: "This page could not be loaded" }),
      ).toBeVisible();
    },
  },

  // Member shell (section 4.2). The navbar (FE-SHELL-01) is in every member state.
  {
    id: "FE-SHELL-02",
    title: "Account menu",
    account: "approved",
    setup: async (state) => {
      await memberPage(state, "/member/orders", ["heading", { name: "Orders", exact: true }]);
      await state.page.getByRole("button", { name: "Account", exact: true }).click();
      await expect(state.page.getByRole("link", { name: "Profile" })).toBeVisible();
    },
  },
  {
    id: "FE-SHELL-03",
    title: "Sign-out dialog",
    account: "approved",
    setup: async (state) => {
      await memberPage(state, "/member/orders", ["heading", { name: "Orders", exact: true }]);
      await state.page.getByRole("button", { name: "Account", exact: true }).click();
      await openDialog(state.page, "Sign out", "Sign out?");
    },
  },
  {
    id: "FE-SHELL-04",
    title: "Notification inbox",
    account: "approved",
    setup: async (state) => {
      state.api.set({
        "GET /api/customer/notifications": {
          json: [
            factories.notification({
              id: "notice-1",
              title: "Out for delivery",
              data: { orderId: "order-2", type: "status" },
            }),
            factories.notification({ id: "notice-2", title: "Booking confirmed", isRead: true }),
          ],
        },
      });
      await memberPage(state, "/member/orders", ["heading", { name: "Orders", exact: true }]);
      await state.page.getByRole("button", { name: /^Notifications/ }).click();
      await expect(state.page.getByText("Out for delivery", { exact: true })).toBeVisible();
    },
  },
  {
    id: "FE-SHELL-04-paged",
    title: "Notification inbox with more pages",
    account: "approved",
    setup: async (state) => {
      state.api.set({
        "GET /api/customer/notifications": {
          json: Array.from({ length: 20 }, (_, index) =>
            factories.notification({ id: `notice-${index}`, title: `Delivery update ${index}` }),
          ),
        },
      });
      await memberPage(state, "/member/orders", ["heading", { name: "Orders", exact: true }]);
      await state.page.getByRole("button", { name: /^Notifications/ }).click();
      await expect(state.page.getByRole("button", { name: "Load more" })).toBeVisible();
    },
  },
  {
    id: "FE-SHELL-05",
    title: "Inbox Clear all dialog",
    account: "approved",
    setup: async (state) => {
      state.api.set({
        "GET /api/customer/notifications": {
          json: [factories.notification({ id: "notice-1", title: "Out for delivery" })],
        },
      });
      await memberPage(state, "/member/orders", ["heading", { name: "Orders", exact: true }]);
      await state.page.getByRole("button", { name: /^Notifications/ }).click();
      await state.page.getByRole("button", { name: "Clear all", exact: true }).click();
      await expect(
        state.page.getByRole("alertdialog", { name: "Clear all notifications?" }),
      ).toBeVisible();
    },
  },
  {
    id: "FE-SHELL-06",
    title: "Offline notice",
    account: "approved",
    setup: async (state) => {
      // Going offline makes the page's route prefetches fail.
      state.guards.allowConsoleError(
        /^Failed to load resource: .*\(http:\/\/localhost:3002\/\S*[?&]_rsc=/,
      );
      await memberPage(state, "/member/orders", ["heading", { name: "Orders", exact: true }]);
      // Let the order list load before the connection drops.
      await expect(state.page.getByRole("heading", { name: "No orders yet" })).toBeVisible();
      await state.context.setOffline(true);
      await expect(state.page.getByText("You're offline.", { exact: false })).toBeVisible();
    },
  },

  // Member pages (section 4.3)
  {
    id: "FE-MEM-01",
    title: "Home with orders",
    account: "unconfirmed",
    setup: async (state) => {
      state.api.set({ "GET /api/customer/bookings": { json: factories.ordersPage(orders) } });
      await memberPage(state, "/member", ["heading", { name: "Your deliveries" }]);
      await expect(state.page.getByRole("region", { name: "Recent" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-01-guide",
    title: "Home after skipping the delivery guide",
    account: "onboarding",
    setup: async (state) => {
      await memberPage(state, "/member?onboarding=later", ["heading", { name: "Your deliveries" }]);
    },
  },
  {
    id: "FE-MEM-02-empty",
    title: "Home with no orders",
    account: "approved",
    setup: async (state) => {
      await memberPage(state, "/member", ["heading", { name: "Your deliveries" }]);
      await expect(state.page.getByText("Book your first delivery")).toBeVisible();
    },
  },
  {
    id: "FE-MEM-02-error",
    title: "Home when orders cannot load",
    account: "approved",
    setup: async (state) => {
      state.api.set({
        "GET /api/customer/bookings": { status: 503, json: { message: "Unavailable" } },
      });
      await memberPage(state, "/member", ["button", { name: "Try again" }]);
    },
  },
  {
    id: "FE-MEM-03",
    title: "Pending approval",
    account: "pending",
    setup: async (state) => {
      await memberPage(state, "/member", ["heading", { name: "We're checking your membership" }]);
    },
  },
  {
    id: "FE-MEM-04",
    title: "Delivery guide",
    account: "onboarding",
    setup: async (state) => {
      await memberPage(state, "/member/onboarding", [
        "heading",
        { name: "You're verified, Test." },
      ]);
    },
  },
  {
    id: "FE-MEM-04-failed",
    title: "Delivery guide when saving fails",
    account: "onboarding",
    setup: async (state) => {
      state.api.set({
        "POST /api/customer/me/onboarding/complete": {
          status: 503,
          json: { message: "The service is unavailable." },
        },
      });
      await memberPage(state, "/member/onboarding", [
        "heading",
        { name: "You're verified, Test." },
      ]);
      await state.page.getByRole("button", { name: "Go to Home", exact: true }).click();
      await expect(state.page.getByRole("link", { name: "Continue without saving" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-05",
    title: "Orders, all, second page",
    account: "approved",
    setup: async (state) => {
      state.api.set({
        "GET /api/customer/bookings": ({ query }) => {
          const offset = Number(query.get("offset"));
          return {
            json: factories.ordersPage(
              Array.from({ length: 3 }, (_, index) =>
                factories.orderSummaryOf({
                  id: `order-${offset + index}`,
                  referenceCode: `REF-${offset + index}`,
                }),
              ),
              { total: 45, limit: 20, offset, hasMore: offset < 40 },
            ),
          };
        },
      });
      await memberPage(state, "/member/orders?offset=20", [
        "heading",
        { name: "Orders", exact: true },
      ]);
      await expect(state.page.getByRole("button", { name: "Previous", exact: true })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-05-empty",
    title: "Orders, none yet",
    account: "approved",
    setup: async (state) => {
      await memberPage(state, "/member/orders", ["heading", { name: "No orders yet" }]);
    },
  },
  {
    id: "FE-MEM-06",
    title: "Book, saved pickup preselected",
    account: "approved",
    setup: async (state) => {
      await memberPage(state, "/member/bookings/new", ["heading", { name: "Book a delivery" }]);
      await expect(state.page.getByRole("group", { name: "Pickup address" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-07",
    title: "Map picker when the map cannot load",
    account: "approved",
    setup: async (state) => {
      const { page } = state;
      await memberPage(state, "/member/bookings/new", ["heading", { name: "Book a delivery" }]);
      await page.getByRole("combobox", { name: "Delivery address" }).click();
      await page.getByRole("option", { name: "Choose on the map" }).click();
      await expect(
        page
          .getByRole("dialog", { name: "Choose delivery address" })
          .getByText("The map couldn't load."),
      ).toBeVisible();
    },
  },
  {
    id: "FE-MEM-08",
    title: "Book, filled with item payment and parcel details",
    account: "approved",
    setup: async (state) => {
      const { page } = state;
      await bookingFilled(state);
      await page.getByRole("switch", { name: "Collect item payment on delivery" }).check();
      await page.getByLabel("Item amount (₱)").fill("250.50");
      await page.getByText("Add handling instructions (optional)").click();
      await expect(page.getByLabel("Keep upright", { exact: true })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-09",
    title: "Book, problems at the fields",
    account: "approved",
    setup: async (state) => {
      const { page } = state;
      state.api.set({ "GET /api/customer/addresses": { json: [] } });
      await memberPage(state, "/member/bookings/new", ["heading", { name: "Book a delivery" }]);
      await page.getByRole("button", { name: "Next" }).click();
      await expect(page.getByText("Choose the pickup address.")).toBeVisible();
    },
  },
  {
    id: "FE-MEM-10",
    title: "Book, result unknown",
    account: "approved",
    setup: async (state) => {
      const { page } = state;
      state.api.set({
        "POST /api/customer/bookings": {
          status: 503,
          json: { message: "The service is unavailable." },
        },
      });
      await bookingReview(state);
      await page.getByRole("button", { name: "Book delivery" }).click();
      await expect(page.getByRole("link", { name: "Orders page" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-11",
    title: "Book, same-day selected",
    account: "approved",
    setup: async (state) => {
      const { page } = state;
      await bookingReview(state);
      await page.getByRole("button", { name: "Edit addresses" }).click();
      await page.getByLabel("Same-day pickup", { exact: true }).check();
      await page.getByRole("button", { name: "Save and review" }).click();
      await expect(page.getByRole("button", { name: "Send pickup request" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-12-active",
    title: "Order detail, confirmed",
    account: "approved",
    setup: async (state) => {
      state.api.set({ "GET /api/customer/bookings/order-1": { json: activeOrder } });
      await memberPage(state, "/member/bookings/order-1", [
        "heading",
        { name: "Confirmed", level: 1 },
      ]);
    },
  },
  {
    id: "FE-MEM-12-moving",
    title: "Order detail, out for delivery with tracking",
    account: "approved",
    setup: async (state) => {
      state.api.set({
        "GET /api/customer/bookings/order-2": { json: movingOrder },
        "GET /api/customer/bookings/order-2/tracking": { json: factories.tracking() },
      });
      await memberPage(state, "/member/bookings/order-2", [
        "heading",
        { name: "Out for delivery", level: 1 },
      ]);
      await expect(state.page.getByRole("link", { name: "Call rider" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-12-delivered",
    title: "Order detail, delivered with proof",
    account: "approved",
    setup: async (state) => {
      state.api.set({ "GET /api/customer/bookings/order-3": { json: deliveredOrder } });
      await memberPage(state, "/member/bookings/order-3", [
        "heading",
        { name: "Delivered", level: 1 },
      ]);
      await expect(state.page.getByRole("region", { name: "Delivery proof" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-13-cancel",
    title: "Cancel dialog",
    account: "approved",
    setup: async (state) => {
      state.api.set({ "GET /api/customer/bookings/order-1": { json: activeOrder } });
      await memberPage(state, "/member/bookings/order-1", [
        "heading",
        { name: "Confirmed", level: 1 },
      ]);
      await state.page.getByRole("button", { name: "Cancel booking", exact: true }).click();
      await expect(state.page.getByRole("alertdialog", { name: "Cancel booking?" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-13-reschedule",
    title: "Reschedule dialog",
    account: "approved",
    setup: async (state) => {
      state.api.set({ "GET /api/customer/bookings/order-1": { json: activeOrder } });
      await memberPage(state, "/member/bookings/order-1", [
        "heading",
        { name: "Confirmed", level: 1 },
      ]);
      await state.page.getByRole("button", { name: "Reschedule", exact: true }).click();
      await expect(state.page.getByRole("dialog", { name: "Reschedule" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-13-rating",
    title: "Rating, inline",
    account: "approved",
    setup: async (state) => {
      state.api.set({ "GET /api/customer/bookings/order-3": { json: deliveredOrder } });
      await memberPage(state, "/member/bookings/order-3", [
        "heading",
        { name: "Delivered", level: 1 },
      ]);
      await state.page.getByRole("radio", { name: "4 of 5 stars" }).check();
      await expect(state.page.getByRole("button", { name: "Submit rating" })).toBeEnabled();
    },
  },
  {
    id: "FE-MEM-14",
    title: "Proof viewer",
    account: "approved",
    setup: async (state) => {
      state.api.set({ "GET /api/customer/bookings/order-3": { json: deliveredOrder } });
      await memberPage(state, "/member/bookings/order-3", [
        "heading",
        { name: "Delivered", level: 1 },
      ]);
      await state.page.getByRole("button", { name: "Enlarge delivery proof photo" }).click();
      await expect(state.page.getByRole("dialog", { name: "Delivery proof photo" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-15",
    title: "Saved addresses, pickup list",
    account: "approved",
    setup: async (state) => {
      await memberPage(state, "/member/saved-addresses", [
        "heading",
        { name: "Saved addresses", exact: true },
      ]);
      await expect(state.page.getByRole("heading", { name: "Home", exact: true })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-15-edit",
    title: "Saved addresses, edit form",
    account: "approved",
    setup: async (state) => {
      await memberPage(state, "/member/saved-addresses/pickup-1/edit", [
        "heading",
        { name: "Edit Home" },
      ]);
    },
  },
  {
    id: "FE-MEM-15-new",
    title: "Saved addresses, new address with problems",
    account: "approved",
    setup: async (state) => {
      const { page } = state;
      await memberPage(state, "/member/saved-addresses/new?type=pickup", [
        "heading",
        { name: "Add pickup address" },
      ]);
      await page.getByLabel(/^Label/).fill("Home");
      await page.getByRole("button", { name: "Save address" }).click();
      await expect(page.getByText("Pick this address on the map before saving.")).toBeVisible();
    },
  },
  {
    id: "FE-MEM-15-delete",
    title: "Saved addresses, after a delete",
    account: "approved",
    setup: async (state) => {
      state.api.set({ "DELETE /api/customer/addresses/pickup-1": { json: { deleted: true } } });
      await memberPage(state, "/member/saved-addresses", ["button", { name: "Delete Home" }]);
      await state.page.getByRole("button", { name: "Delete Home" }).click();
      await state.page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
      await expect(state.page.getByText("Home deleted.")).toBeVisible();
    },
  },
  {
    id: "FE-MEM-16",
    title: "Profile",
    account: "approved",
    setup: async (state) => {
      state.api.set({ "GET /api/customer/bookings": { json: factories.ordersPage(orders) } });
      await memberPage(state, "/member/profile", ["heading", { name: "Profile" }]);
      await expect(state.page.getByRole("switch", { name: "Booking updates: Push" })).toBeVisible();
      await expect(state.page.getByRole("term").first()).toHaveText("Total bookings");
    },
  },
  {
    id: "FE-MEM-16-email-code",
    title: "Profile with an email change waiting for its code",
    account: "pendingEmail",
    setup: async (state) => {
      await memberPage(state, "/member/profile", ["button", { name: "Confirm new email" }]);
    },
  },
  {
    id: "FE-MEM-17",
    title: "Profile with the email not confirmed",
    account: "unconfirmed",
    setup: async (state) => {
      await memberPage(state, "/member/profile", ["heading", { name: "Confirm your email" }]);
    },
  },
  {
    id: "FE-MEM-18",
    title: "Profile, change password open",
    account: "approved",
    setup: async (state) => {
      const { page } = state;
      await memberPage(state, "/member/profile", ["button", { name: "Change password" }]);
      await page.getByRole("button", { name: "Change password" }).click();
      await page.locator("#new-password").fill("Malolos2026#");
      await expect(page.getByRole("list", { name: "Password rules" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-19",
    title: "Delete account, no request yet",
    account: "approved",
    setup: async (state) => {
      state.api.set({
        "GET /api/customer/me/deletion-request": { body: "null", contentType: "application/json" },
      });
      await memberPage(state, "/member/delete-account", ["button", { name: "Request deletion" }]);
    },
  },
  {
    id: "FE-MEM-19-pending",
    title: "Delete account, request waiting for review",
    account: "approved",
    setup: async (state) => {
      state.api.set({
        "GET /api/customer/me/deletion-request": { json: factories.deletionRequest() },
      });
      await memberPage(state, "/member/delete-account", ["button", { name: "Cancel request" }]);
    },
  },
];

/**
 * Opens a page state as the state's account. The clock is real: pages render on
 * the server too, and a browser clock that disagrees would break hydration.
 * Fixture times are in the past, so "has passed" notes are stable; the Home
 * greeting is a pattern in the snapshots.
 */
export async function openState(state: PageState, context: StateContext) {
  // Defaults for member pages; a state's own answers, set in its setup, win.
  context.api.set({
    "GET /api/customer/bookings/:id/tracking": { json: notTracked },
    "GET /api/customer/addresses": { json: [pickup, recipient] },
  });
  if (state.account) await signInAs(context.context, state.account);
  await state.setup(context);
}
