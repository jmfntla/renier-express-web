import { z } from "zod";
import { profileSchema } from "../../src/lib/api/contracts";
import { orderDetail, orderPage } from "../../src/lib/api/bookings";
import { isClosedOrder, matchesOrderView } from "../../src/lib/api/order-rules";
import { shippingSettings, capacitySchema, savedAddress } from "../../src/lib/api/shipping";
import { notice, preferences } from "../../src/lib/api/notifications";
import { trackingSchema } from "../../src/lib/api/order-evidence";
import {
  test,
  expect,
  accountCredentials,
  apiResponse,
  read,
  signIn,
  allOrders,
  manifest,
  settings,
  type AccountKind,
} from "./support";

const guardedPages = [
  "/member",
  "/member/orders",
  "/member/bookings/new",
  "/member/bookings/live-guard",
  "/member/saved-addresses",
  "/member/profile",
  "/member/notification-preferences",
  "/member/confirm-email",
  "/member/onboarding",
];

test("WEB-AUTH-03 signed-out guards preserve the exact return path", async ({ page }) => {
  for (const path of guardedPages) {
    await page.goto(path);
    const destination = new URL(page.url());
    expect(destination.pathname).toBe("/login");
    expect(destination.searchParams.get("returnTo")).toBe(path);
  }
});

test("WEB-SEC-03 public pages and APIs have security headers", async ({ request }) => {
  const response = await request.get("/login");
  expect(response.ok()).toBe(true);
  const headers = response.headers();
  expect(Boolean(headers["content-security-policy"]?.includes("frame-ancestors"))).toBe(true);
  expect(headers["x-content-type-options"]).toBe("nosniff");
  const session = await request.get("/api/auth/session");
  expect(session.status()).toBe(401);
  expect(Boolean(session.headers()["cache-control"]?.includes("no-store"))).toBe(true);
});

test("WEB-AUTH-01 WEB-SEC-04 approved session and browser storage", async ({ context, page }) => {
  test.skip(!accountCredentials("MEMBER_A"), "Provide designated QA_MEMBER_A credentials.");
  const auth = await signIn(context, "MEMBER_A");
  expect(auth.profile.registrationStatus === "approved" && auth.profile.isActive).toBe(true);
  const session = await read(
    context.request,
    "/api/auth/session",
    z.object({ profile: profileSchema }),
  );
  expect(session.profile.id === auth.profile.id).toBe(true);
  const cookies = await context.cookies();
  const cookie = cookies.find((entry) => entry.name === "renier-session-dev");
  expect(Boolean(cookie?.httpOnly && cookie.sameSite === "Lax" && cookie.path === "/")).toBe(true);
  // HTTP local preview cannot establish Secure-on-HTTPS acceptance.
  await page.goto("/member?onboarding=later");
  await expect(page.getByRole("heading", { name: "Your deliveries" })).toBeVisible();
  const storageSafe = await page.evaluate(() => {
    const forbidden = /token|password|email|profile|account|access.?token|eyJ/i;
    return [localStorage, sessionStorage].every((store) =>
      Object.keys(store).every((key) => !forbidden.test(key + store.getItem(key))),
    );
  });
  expect(storageSafe, "Browser storage must not carry credentials or account data").toBe(true);
  const originOnly = await page.evaluate(
    (origin) =>
      performance.getEntriesByType("resource").every((entry) => {
        const url = new URL(entry.name);
        return !url.pathname.startsWith("/api/") || url.origin === origin;
      }),
    settings.baseURL,
  );
  expect(originOnly).toBe(true);
});

test("WEB-ORD-01/02/03 WEB-ACC-06 WEB-NOTIF-04 live reads and page rendering", async ({
  context,
  page,
}) => {
  test.skip(!accountCredentials("MEMBER_A"), "Provide designated QA_MEMBER_A credentials.");
  await signIn(context, "MEMBER_A");
  test.setTimeout(120000);
  const orders = await allOrders(context.request);
  const addresses = await read(context.request, "/api/customer/addresses", z.array(savedAddress));
  expect(new Set(addresses.map((address) => address.id)).size === addresses.length).toBe(true);
  await read(context.request, "/api/customer/notifications?limit=200&offset=0", z.array(notice));
  await read(context.request, "/api/customer/me/notification-preferences", preferences);
  const settings = await read(context.request, "/api/customer/settings", shippingSettings);
  const capacity = await read(
    context.request,
    `/api/customer/ai/capacity/${settings.earliestBookablePickupDate}`,
    capacitySchema,
  );
  expect(capacity.date === settings.earliestBookablePickupDate).toBe(true);
  for (const [path, heading] of [
    ["/member/orders", "Orders"],
    ["/member/saved-addresses", "Saved addresses"],
    ["/member/profile", "Profile"],
    ["/member/bookings/new", "Book a delivery"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
  }
  if (orders.length) {
    const sample = orders[0];
    const search = await read(
      context.request,
      `/api/customer/bookings?limit=200&offset=0&search=${encodeURIComponent(sample.referenceCode)}`,
      orderPage,
    );
    expect(
      search.items.some((order) => order.id === sample.id),
      "Reference search must find an owned order",
    ).toBe(true);
  }
  const recent = orders.slice(0, 200);
  await page.goto("/member/profile");
  for (const [label, count] of [
    ["Total orders", orders.length],
    ["Ongoing orders", recent.filter((order) => !isClosedOrder(order.currentStatus)).length],
    ["Delivered orders", recent.filter((order) => order.currentStatus === "delivered").length],
    ["Cancelled orders", recent.filter((order) => order.currentStatus === "cancelled").length],
  ] as const) {
    await expect(page.getByRole("link", { name: `${label}: ${count}`, exact: true })).toBeVisible();
  }
  await page.goto("/member?onboarding=later");
  await expect(page.getByRole("heading", { name: "Your deliveries" })).toBeVisible();
  if (!orders.length) {
    await expect(page.getByRole("heading", { name: "No orders yet" })).toBeVisible();
  } else {
    for (const [label, expected] of [
      ["Ongoing orders", recent.filter((order) => !isClosedOrder(order.currentStatus))],
      ["Recent orders", recent.filter((order) => isClosedOrder(order.currentStatus))],
    ] as const) {
      const region = page.getByRole("region", { name: label, exact: true });
      await expect(region).toBeVisible();
      await expect
        .poll(
          async () => {
            const links = await region
              .locator('a[href^="/member/bookings/"]')
              .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")));
            return (
              JSON.stringify(links) ===
              JSON.stringify(expected.slice(0, 5).map((order) => `/member/bookings/${order.id}`))
            );
          },
          { message: "Home must group real recent orders by terminal status" },
        )
        .toBe(true);
    }
  }
  for (const view of ["active", "delivered", "cancelled"] as const) {
    await page.goto(`/member/orders?view=${view}`);
    const expected = recent.filter((order) => matchesOrderView(order.currentStatus, view));
    if (!expected.length) {
      await expect(page.getByRole("heading", { name: "No matching orders" })).toBeVisible();
    } else {
      const table = page.getByRole("table", { name: "Orders", exact: true });
      await expect(table).toBeVisible();
      await expect
        .poll(
          async () => {
            const links = await table
              .locator('a[href^="/member/bookings/"]')
              .evaluateAll((nodes) => nodes.map((node) => node.getAttribute("href")));
            return (
              JSON.stringify(links) ===
              JSON.stringify(expected.slice(0, 20).map((order) => `/member/bookings/${order.id}`))
            );
          },
          { message: "Order filters must show the matching live order page" },
        )
        .toBe(true);
    }
  }
  // Cross-client parity still requires the explicit owner acceptance worksheet.
});

test("WEB-DET-01/02/03/04/07 manifest order evidence matches live contracts and UI", async ({
  context,
  page,
}) => {
  test.skip(!accountCredentials("MEMBER_A"), "Provide designated QA_MEMBER_A credentials.");
  const data = await manifest();
  test.skip(
    data.memberAOrders.length === 0,
    "Provide QA_ORDER_DATA_FILE for existing state/evidence orders.",
  );
  await signIn(context, "MEMBER_A");
  const owned = await allOrders(context.request);
  for (const expected of data.memberAOrders) {
    expect(
      owned.some((order) => order.id === expected.id),
      "Manifest order must belong to Member A",
    ).toBe(true);
    const detail = await read(
      context.request,
      `/api/customer/bookings/${expected.id}`,
      orderDetail,
    );
    if (expected.expectedStatus)
      expect(detail.currentStatus === expected.expectedStatus, "Manifest order status").toBe(true);
    if (expected.pickupProof !== undefined)
      expect(
        Boolean(detail.pickupProof) === expected.pickupProof,
        "Pickup proof availability",
      ).toBe(true);
    if (expected.deliveryProof !== undefined)
      expect(Boolean(detail.pod) === expected.deliveryProof, "Delivery proof availability").toBe(
        true,
      );
    if (expected.canRate !== undefined)
      expect(detail.canRate === expected.canRate, "Rating permission").toBe(true);
    if (expected.tracking !== undefined) {
      const tracking = await read(
        context.request,
        `/api/customer/bookings/${expected.id}/tracking`,
        trackingSchema,
      );
      expect(tracking.available === expected.tracking, "Tracking permission").toBe(true);
      if (!tracking.available)
        expect(
          tracking.rider === null && tracking.location === null,
          "Unavailable tracking must not reveal rider data",
        ).toBe(true);
    }
    await page.goto(`/member/bookings/${expected.id}`);
    await expect(
      page.getByRole("heading", { name: detail.referenceCode, exact: true }),
    ).toBeVisible();
    const accurate = await page.getByRole("main").innerText();
    expect(
      accurate.includes(detail.recipientName) &&
        accurate.includes(detail.pickupAddress) &&
        accurate.includes(detail.dropoffAddress),
      "Order details rendered from live response",
    ).toBe(true);
  }
});

test("WEB-DET-08 WEB-SEC-06 two members cannot read each other's orders or address lists", async ({
  context,
  browser,
  page,
}) => {
  test.skip(
    !accountCredentials("MEMBER_A") || !accountCredentials("MEMBER_B"),
    "Provide both designated ownership accounts.",
  );
  const other = await browser.newContext({ baseURL: settings.baseURL });
  try {
    const memberA = await signIn(context, "MEMBER_A");
    const memberB = await signIn(other, "MEMBER_B");
    expect(memberA.profile.id !== memberB.profile.id, "Ownership accounts must be distinct").toBe(
      true,
    );
    const aOrders = await allOrders(context.request);
    const bOrders = await allOrders(other.request);
    const aAddresses = await read(
      context.request,
      "/api/customer/addresses",
      z.array(savedAddress),
    );
    const bAddresses = await read(other.request, "/api/customer/addresses", z.array(savedAddress));
    expect(
      !aOrders.some((a) => bOrders.some((b) => a.id === b.id)),
      "Order lists must be isolated",
    ).toBe(true);
    expect(
      !aAddresses.some((a) => bAddresses.some((b) => a.id === b.id)),
      "Address lists must be isolated",
    ).toBe(true);
    const data = await manifest();
    const foreignId = data.memberBOrderId || bOrders[0]?.id;
    test.skip(
      !foreignId || !aOrders[0],
      "Both members need an existing order for two-way ownership evidence.",
    );
    for (const [request, id] of [
      [context.request, foreignId!],
      [other.request, aOrders[0].id],
    ] as const) {
      for (const suffix of ["", "/tracking"]) {
        const response = await apiResponse(request, `/api/customer/bookings/${id}${suffix}`);
        expect(
          [403, 404].includes(response.status()),
          "Foreign detail and tracking must be denied",
        ).toBe(true);
        const body = await response.json();
        expect(
          !("referenceCode" in body || "rider" in body || "recipientName" in body),
          "Denied response must reveal no order data",
        ).toBe(true);
      }
    }
    await page.goto(`/member/bookings/${foreignId}`);
    await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
    expect(await page.getByRole("heading", { level: 1 }).count()).toBe(0);
  } finally {
    await other.close();
  }
});

for (const kind of ["MEMBER_C", "MEMBER_D", "MEMBER_E", "RIDER", "ADMIN"] as AccountKind[]) {
  test(`WEB-AUTH-02/08/09 designated ${kind} state is guarded`, async ({ context, page }) => {
    test.skip(!accountCredentials(kind), `Provide designated QA_${kind} credentials.`);
    if (["MEMBER_E", "RIDER", "ADMIN"].includes(kind)) {
      const response = await apiResponse(
        context.request,
        "/api/auth/login",
        "POST",
        accountCredentials(kind),
      );
      expect(response.status()).toBe(403);
      const body = await response.json();
      expect(typeof body.message === "string").toBe(true);
      expect(!("accessToken" in body || "profile" in body)).toBe(true);
      if (kind !== "MEMBER_E") expect(body.message.includes("mobile app")).toBe(true);
      expect(
        !(await context.cookies()).some((cookie) => cookie.name.includes("renier-session")),
      ).toBe(true);
      return;
    }
    const auth = await signIn(context, kind);
    expect(auth.profile.registrationStatus === (kind === "MEMBER_C" ? "pending" : "rejected")).toBe(
      true,
    );
    await page.goto("/member/orders");
    if (kind === "MEMBER_C") {
      await expect(
        page.getByRole("heading", { name: "We're checking your membership" }),
      ).toBeVisible();
      // Pending members get no page links; the bell and account menu stay.
      await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
      await page.goto("/member/profile");
      await expect(page.getByRole("heading", { name: "Profile", exact: true })).toBeVisible();
      const denied = await apiResponse(context.request, "/api/customer/bookings");
      expect(denied.status()).toBe(403);
    } else {
      expect(new URL(page.url()).pathname).toBe("/account-status/rejected");
      await expect(page.getByRole("heading", { name: "Registration not approved" })).toBeVisible();
      if (auth.profile.rejectionReason)
        expect(
          (await page.getByRole("main").innerText()).includes(auth.profile.rejectionReason),
        ).toBe(true);
    }
  });
}
