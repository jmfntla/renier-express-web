import { test, expect } from "@playwright/test";
const original = {
  id: "tracking-order",
  referenceCode: "REF-TRACK",
  currentStatus: "out_for_delivery",
  recipientName: "Test Recipient",
  recipientContact: "09123456789",
  pickupAddress: "Test pickup",
  dropoffAddress: "Test delivery",
  preferredPickupDate: "2026-10-01",
  preferredDeliveryDate: "2026-10-02",
  createdAt: "2026-09-01T00:00:00Z",
  itemDescription: "Test parcel",
  history: [],
};
const tracking = {
  available: true,
  status: "out_for_delivery",
  rider: {
    firstName: "Test",
    fullName: "Test Rider",
    contactNumber: "09123456789",
    vehiclePlate: "TEST-123",
    ratingAverage: 4.5,
    ratingCount: 10,
  },
  location: {
    latitude: 14.55,
    longitude: 121.02,
    accuracy: 12,
    recordedAt: "2020-09-07T00:00:00Z",
  },
};
test.beforeEach(async ({ context, page }) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-tracking",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: 0 } }),
  );
  await page.route("**/api/customer/bookings/tracking-order", (route) =>
    route.fulfill({ json: original }),
  );
});
test("tracking shows scoped identity and stale time without automatically loading a map", async ({
  page,
}, info) => {
  await page.route("https://maps.googleapis.com/**", (route) => route.abort());
  let mapCalls = 0;
  page.on("request", (request) => {
    if (request.url().includes("maps.googleapis.com")) mapCalls++;
  });
  await page.route("**/api/customer/bookings/tracking-order/tracking", (route) =>
    route.fulfill({ json: tracking }),
  );
  await page.goto("/member/bookings/tracking-order");
  const section = page.getByRole("region", { name: "Rider tracking" });
  await expect(section).toContainText("Test Rider");
  await expect(section).toContainText("older or unverified location");
  await expect(section.getByRole("link", { name: "Call rider" })).toHaveAttribute(
    "href",
    "tel:09123456789",
  );
  await expect(section.getByRole("link", { name: "Open recorded location" })).toHaveAttribute(
    "href",
    "https://www.google.com/maps/search/?api=1&query=14.55,121.02",
  );
  expect(mapCalls).toBe(0);
  await page.screenshot({ path: info.outputPath("tracking.png"), fullPage: true });
  await section.getByRole("button", { name: "Show rider map" }).click();
  // Provider failure is isolated even when a developer has configured a real browser key.
  await expect(section.getByRole("alert")).toContainText("map is unavailable");
  await expect(section.getByRole("link", { name: "Open recorded location" })).toBeVisible();
});
test("tracking removes identity on lost ownership and on terminal order state", async ({
  page,
}) => {
  await page.clock.install();
  let denied = false;
  let delivered = false;
  let reads = 0;
  await page.route("**/api/customer/bookings/tracking-order", (route) =>
    route.fulfill({
      json: { ...original, currentStatus: delivered ? "delivered" : "out_for_delivery" },
    }),
  );
  await page.route("**/api/customer/bookings/tracking-order/tracking", (route) => {
    reads++;
    return denied
      ? route.fulfill({ status: 404, json: { message: "Not found" } })
      : route.fulfill({
          json: delivered
            ? { available: false, status: "delivered", rider: null, location: null }
            : tracking,
        });
  });
  await page.goto("/member/bookings/tracking-order");
  const section = page.getByRole("region", { name: "Rider tracking" });
  await expect(section).toContainText("Test Rider");
  denied = true;
  await section.getByRole("button", { name: "Refresh tracking" }).click();
  await expect(section.getByRole("alert")).toBeVisible();
  await expect(section.getByRole("link", { name: "Call rider" })).toHaveCount(0);
  denied = false;
  delivered = true;
  await section.getByRole("button", { name: "Refresh tracking" }).click();
  await expect(section).toHaveCount(0);
  const stopped = reads;
  await page.clock.fastForward(31000);
  expect(reads).toBe(stopped);
});
test("missing recorded location does not become a fabricated position", async ({ page }) => {
  await page.route("**/api/customer/bookings/tracking-order/tracking", (route) =>
    route.fulfill({ json: { ...tracking, location: null } }),
  );
  await page.goto("/member/bookings/tracking-order");
  const section = page.getByRole("region", { name: "Rider tracking" });
  await expect(section).toContainText("No rider location has been recorded");
  await expect(section.getByRole("button", { name: "Show rider map" })).toHaveCount(0);
});
