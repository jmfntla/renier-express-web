// Every page state from docs/FRONTEND-TEST-PLAN.md section 4, rendered with
// fixtures. Used by the interaction inventory, the accessibility scans and the
// visual comparisons. IDs are the section 4 row, with a suffix when a row has
// several states.
import { expect, type BrowserContext, type Page } from "@playwright/test";
import {
  expectInteractive,
  factories,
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

async function bookingStepTwo(state: StateContext) {
  const { page } = state;
  await memberPage(state, "/member/bookings/new", ["heading", { name: "Book a delivery" }]);
  await page.getByLabel("Saved pickup address").selectOption("pickup-1");
  await page.getByLabel("Saved recipient address").selectOption("recipient-1");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByLabel("What are you sending?")).toBeVisible();
}

async function bookingReview(state: StateContext) {
  const { page } = state;
  await bookingStepTwo(state);
  await page.getByLabel("What are you sending?").fill("Test parcel");
  await page.getByLabel("Pickup date", { exact: true }).fill("2030-10-01");
  await page.getByLabel("Delivery date", { exact: true }).fill("2030-10-02");
  await page.getByRole("button", { name: "Review booking" }).click();
  await expect(page.getByRole("heading", { name: "Review your booking" })).toBeVisible();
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
      await expect(page.locator('.notice[role="alert"]')).toContainText(
        "Invalid email or password.",
      );
    },
  },
  {
    id: "FE-PUB-03",
    title: "Register with an ID photo",
    setup: async ({ page }) => {
      await page.goto("/register");
      await page.getByRole("radio", { name: "DCPH ID photo", exact: true }).check();
      await expect(page.getByLabel("Choose your DCPH ID photo")).toBeVisible();
    },
  },
  {
    id: "FE-PUB-04",
    title: "Register with an invite code",
    setup: async ({ page }) => {
      await page.goto("/register?token=Abcdef1234");
      await expect(page.getByLabel("Invite code", { exact: true }).last()).toHaveValue(
        "Abcdef1234",
      );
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
      await page.goto("/register?token=Abcdef1234");
      await expectInteractive(page.getByLabel("Full name", { exact: true }));
      await page.getByLabel("Full name", { exact: true }).fill("Test Member");
      await page.getByLabel("Mobile number", { exact: true }).fill("09123456789");
      await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
      await page.getByLabel("Password", { exact: true }).fill("Testing123!");
      await page.getByLabel("Confirm password", { exact: true }).fill("Testing123!");
      await page.getByRole("checkbox").check();
      await page.getByRole("button", { name: "Create account", exact: true }).click();
      await expect(page.locator("form").getByRole("alert")).toContainText(
        "Your account may have been created",
      );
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
      await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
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
      await page.getByLabel("6-digit code").fill("123456");
      await page.getByLabel("New password", { exact: true }).fill("New-password1");
      await page.getByLabel("Confirm new password", { exact: true }).fill("New-password1");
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
  ...(
    [
      ["guidelines", "/delivery-guidelines", "Delivery guidelines"],
      ["privacy", "/privacy-policy", "Privacy Policy"],
      ["terms", "/terms-of-service", "Terms of Service"],
      ["contact", "/contact-support", "Contact support"],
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
      await memberPage(state, "/member", ["heading", { name: "Registration submitted" }]);
    },
  },
  {
    id: "FE-MEM-04",
    title: "Delivery guide",
    account: "onboarding",
    setup: async (state) => {
      await memberPage(state, "/member/onboarding", [
        "heading",
        { name: "How to book and track a delivery" },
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
        { name: "How to book and track a delivery" },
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
    title: "Book, step 1",
    account: "approved",
    setup: async (state) => {
      await memberPage(state, "/member/bookings/new", ["heading", { name: "Book a delivery" }]);
      await expect(state.page.getByLabel("Saved pickup address")).toBeVisible();
    },
  },
  {
    id: "FE-MEM-07",
    title: "Location picker",
    account: "approved",
    setup: async (state) => {
      await memberPage(state, "/member/bookings/new", ["heading", { name: "Book a delivery" }]);
      await state.page
        .getByRole("region", { name: "Pickup location" })
        .getByRole("button", { name: "Choose location", exact: true })
        .click();
      await expect(
        state.page.getByText(/Location search is currently unavailable|The map could not load/),
      ).toBeVisible();
    },
  },
  {
    id: "FE-MEM-08",
    title: "Book, step 2",
    account: "approved",
    setup: bookingStepTwo,
  },
  {
    id: "FE-MEM-09",
    title: "Book, review",
    account: "approved",
    setup: bookingReview,
  },
  {
    id: "FE-MEM-10",
    title: "Book, confirmation",
    account: "approved",
    setup: async (state) => {
      state.api.set({ "POST /api/customer/bookings": { json: factories.bookingCreatedOf() } });
      await bookingReview(state);
      await state.page.getByRole("button", { name: "Confirm booking" }).click();
      await expect(state.page.getByRole("heading", { name: "Booking confirmed" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-11",
    title: "Same-day progress",
    account: "approved",
    setup: async (state) => {
      const order = factories.orderDetailOf({
        id: "same-day-1",
        referenceCode: "RE-SAME-1",
        currentStatus: "order_placed",
        intradayExpiresAt: "2026-10-14T02:10:00Z",
        preferredPickupDate: "2026-10-14",
        preferredDeliveryDate: "2030-10-02",
      });
      state.api.set({
        "POST /api/customer/bookings/intraday": {
          json: factories.intradayCreatedOf({
            id: order.id,
            referenceCode: order.referenceCode,
            currentStatus: order.currentStatus,
            deliveryFeeAmount: 125,
            codAmount: 0,
            totalCollectionAmount: 125,
            intradayExpiresAt: "2026-10-14T02:10:00Z",
          }),
        },
        "GET /api/customer/bookings/same-day-1": { json: order },
      });
      const { page } = state;
      await memberPage(state, "/member/bookings/new", ["heading", { name: "Book a delivery" }]);
      await page.getByLabel("Request same-day pickup", { exact: true }).check();
      await page.getByLabel("Saved pickup address").selectOption("pickup-1");
      await page.getByLabel("Saved recipient address").selectOption("recipient-1");
      await page.getByRole("button", { name: "Continue", exact: true }).click();
      await page.getByLabel("What are you sending?").fill("Parcel");
      await page.getByLabel("Delivery date", { exact: true }).fill("2030-10-02");
      await page.getByRole("button", { name: "Review booking" }).click();
      await expect(page.getByRole("heading", { name: "Review your booking" })).toBeVisible();
      await page.getByRole("button", { name: "Send pickup request" }).click();
      await expect(page.getByRole("heading", { name: "Waiting for rider response" })).toBeVisible();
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
      // Due in the past, so the dialog suggests tomorrow (within the 60-day range).
      const due = {
        ...activeOrder,
        preferredPickupDate: "2026-10-01",
        preferredDeliveryDate: "2026-10-02",
      };
      state.api.set({
        "GET /api/customer/bookings/order-1": { json: due },
        "GET /api/customer/ai/capacity/:date": ({ params }) => ({
          json: factories.capacity({ date: params.date }),
        }),
      });
      await memberPage(state, "/member/bookings/order-1", [
        "heading",
        { name: "Confirmed", level: 1 },
      ]);
      await state.page.getByRole("button", { name: "Change date", exact: true }).click();
      await expect(state.page.getByText(/Space available on/)).toBeVisible();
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
    title: "Saved addresses",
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
      await memberPage(state, "/member/saved-addresses", ["button", { name: "Edit Home" }]);
      await state.page.getByRole("button", { name: "Edit Home" }).click();
      await expect(state.page.getByRole("heading", { name: "Edit address" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-15-new",
    title: "Saved addresses, new address form",
    account: "approved",
    setup: async (state) => {
      await memberPage(state, "/member/saved-addresses", ["button", { name: "Add address" }]);
      await state.page.getByRole("button", { name: "Add address" }).click();
      await expect(state.page.getByRole("heading", { name: "Add address" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-15-delete",
    title: "Saved addresses, delete dialog",
    account: "approved",
    setup: async (state) => {
      await memberPage(state, "/member/saved-addresses", ["button", { name: "Delete Home" }]);
      await state.page.getByRole("button", { name: "Delete Home" }).click();
      await expect(state.page.getByRole("dialog", { name: "Delete saved address?" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-16",
    title: "Profile",
    account: "approved",
    setup: async (state) => {
      state.api.set({ "GET /api/customer/bookings": { json: factories.ordersPage(orders) } });
      await memberPage(state, "/member/profile", ["heading", { name: "Profile" }]);
      await expect(state.page.getByRole("link", { name: "Total orders: 3" })).toBeVisible();
    },
  },
  {
    id: "FE-MEM-16-email-code",
    title: "Profile with an email change waiting for its code",
    account: "pendingEmail",
    setup: async (state) => {
      await memberPage(state, "/member/profile", ["heading", { name: "Confirm your new email" }]);
    },
  },
  {
    id: "FE-MEM-17",
    title: "Confirm email",
    account: "unconfirmed",
    setup: async (state) => {
      await memberPage(state, "/member/confirm-email", ["button", { name: "Confirm email" }]);
    },
  },
  {
    id: "FE-MEM-18",
    title: "Notification preferences",
    account: "approved",
    setup: async (state) => {
      await memberPage(state, "/member/notification-preferences", [
        "checkbox",
        { name: "Booking updates: Push" },
      ]);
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
