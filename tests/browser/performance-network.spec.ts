import { setTimeout as pause } from "node:timers/promises";
import type { BrowserContext } from "@playwright/test";
import {
  test,
  expect,
  factories,
  signInAs,
  expectRequests,
  backendBooking,
  fillParcel,
  nextStep,
  FIXTURE_PASSWORD,
  SENT_PARCEL,
} from "./support";

// Synthetic response-completion delays work in WebKit as well as Chromium.
// They model Fast 3G latency and per-response transfer time, not a native
// network emulator or aggregate link bandwidth (see docs/qa/performance.md).
const profile = {
  latencyMs: 562.5,
  downloadBitsPerSecond: 1_600_000,
  uploadBitsPerSecond: 750_000,
};
async function fast3G(context: BrowserContext) {
  await context.route("http://localhost:3002/**", async (route) => {
    const request = route.request();
    const uploadBytes = Buffer.byteLength(request.postData() ?? "");
    await pause(profile.latencyMs + (uploadBytes * 8000) / profile.uploadBitsPerSecond);
    if (new URL(request.url()).pathname.startsWith("/api/")) return route.fallback();
    const response = await route.fetch();
    const body = await response.body();
    await pause((body.length * 8000) / profile.downloadBitsPerSecond);
    try {
      await route.fulfill({ response, body });
    } catch (error) {
      // The browser dropped the request during the delay (a navigation cancels
      // a pending prefetch). Any other routing error still fails the test.
      if (!String(error).includes("Route is already handled")) throw error;
    }
  });
}

test.describe("WEB-PERF-02 synthetic Fast 3G", () => {
  test.setTimeout(60000);
  test.beforeEach(async ({ context }) => fast3G(context));
  test.afterEach(async ({ page, context }) => {
    // Let delayed prefetch and asset responses finish, then drop the route.
    // Each test has its own context, so a handler still running after the
    // test cannot reach the next one. Waiting for every handler could hang
    // until the test timeout when a prefetch fetch never returns (seen on
    // Linux WebKit); errors during the test itself still fail it.
    await page.waitForLoadState("networkidle", { timeout: 15000 });
    await context.unrouteAll({ behavior: "ignoreErrors" });
  });

  test("sign in shows progress and sends exactly one request", async ({ page }) => {
    const writes = expectRequests(page, "POST", "/api/auth/login");
    await page.goto("/login");
    await page.getByLabel("Email", { exact: true }).fill("member@example.invalid");
    await page.getByLabel("Password", { exact: true }).fill(FIXTURE_PASSWORD);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page.getByRole("button", { name: "Signing in…", exact: true })).toBeDisabled();
    await expect(page).toHaveURL(/\/member$/, { timeout: 20000 });
    await expect(page.getByRole("heading", { name: "Your deliveries" })).toBeVisible();
    await writes.toHaveCount(1);
  });

  test("Home displays loading activity then the navbar search opens the results", async ({
    page,
    context,
    api,
  }) => {
    await signInAs(context);
    api.set({
      "GET /api/customer/bookings": { json: factories.ordersPage([factories.orderSummaryOf()]) },
    });
    await page.goto("/member");
    await expect(page.getByRole("status", { name: "Loading your orders" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Test Recipient", exact: true })).toBeVisible();
    const search = page.getByRole("searchbox", { name: "Search orders" });
    await search.fill("REF-001");
    await search.press("Enter");
    await expect(page).toHaveURL(/\/member\/orders\?search=REF-001/, { timeout: 15000 });
    await expect(search).toHaveValue("REF-001");
    await expect(page.getByRole("link", { name: "Test Recipient", exact: true })).toBeVisible();
  });

  test("Orders loading, search and filters settle without losing input", async ({
    page,
    context,
    api,
  }) => {
    await signInAs(context);
    api.set({
      "GET /api/customer/bookings": ({ query }) => ({
        json: factories.ordersPage([factories.orderSummaryOf()], {
          limit: Number(query.get("limit") ?? 200),
        }),
      }),
    });
    await page.goto("/member/orders");
    await expect(page.getByRole("status", { name: "Loading orders" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Test Recipient", exact: true })).toBeVisible();
    const search = page.getByRole("searchbox", { name: "Search orders" });
    await search.fill("REF-001");
    await search.press("Enter");
    await expect(page).toHaveURL(/search=REF-001/, { timeout: 15000 });
    await page.getByRole("button", { name: "Ongoing", exact: true }).click();
    await expect(page).toHaveURL(/view=active/, { timeout: 15000 });
    await expect(search).toHaveValue("REF-001");
    await expect(page.getByRole("button", { name: "Ongoing", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByRole("link", { name: "Test Recipient", exact: true })).toBeVisible();
  });

  test("Book loads saved addresses, retains entered details and submits once", async ({
    page,
    context,
    api,
  }) => {
    await signInAs(context);
    const recipient = factories.address({
      id: "recipient-1",
      formattedAddress: "Test recipient address",
      latitude: 14.553,
      longitude: 121.022,
      addressType: "recipient",
      label: "Office",
      personName: "Test Recipient",
      contactNumber: "09123456789",
    });
    api.set({
      "GET /api/customer/addresses": { json: [factories.address(), recipient] },
      "POST /api/customer/bookings": backendBooking(async () => {
        await pause(1200);
        return { json: factories.bookingCreatedOf() };
      }),
      "GET /api/customer/bookings/:id": ({ params }) => ({
        json: factories.orderDetailOf({ id: params.id }),
      }),
    });
    const writes = expectRequests(page, "POST", "/api/customer/bookings");
    await page.goto("/member/bookings/new");
    await expect(page.getByRole("group", { name: "Pickup address" })).toContainText("Home");
    await page.getByRole("combobox", { name: "Delivery address" }).click();
    await page.getByRole("option", { name: /^Office/ }).click();
    await nextStep(page);
    await page.getByLabel("What are you sending?").fill("Slow connection parcel");
    await fillParcel(page);
    await nextStep(page);
    await page.getByLabel("Delivery time").selectOption("evening");
    await nextStep(page);
    await page.getByRole("button", { name: "Book delivery" }).click();
    // In flight: the button stays put, says so, and cannot send again.
    await expect(page.getByRole("button", { name: "Booking…" })).toBeDisabled();
    await expect(page.getByRole("region", { name: "Parcel" })).toContainText(
      "Slow connection parcel",
    );
    await expect(page).toHaveURL(/\/member\/bookings\/order-new$/, { timeout: 15000 });
    await writes.toHaveCount(1);
    expect(writes.bodies()[0]).toMatchObject({
      itemDescription: "Slow connection parcel",
      ...SENT_PARCEL,
      recipientName: "Test Recipient",
      timeWindowPreference: "evening",
    });
  });
});
