import { test, expect, expectRequests, factories, signInAs } from "./support";

const original = factories.orderDetailOf({
  id: "tracking-order",
  referenceCode: "REF-TRACK",
  currentStatus: "out_for_delivery",
  preferredPickupDate: "2026-10-01",
  preferredDeliveryDate: "2026-10-02",
});
const tracking = factories.tracking();
const trackingPath = "GET /api/customer/bookings/tracking-order/tracking";

test.beforeEach(async ({ context, api }) => {
  await signInAs(context);
  api.set({ "GET /api/customer/bookings/tracking-order": { json: original } });
});
test("tracking shows scoped identity and stale time without automatically loading a map", async ({
  page,
  api,
  guards,
}, info) => {
  // A developer's real Maps key may load the map; the test makes Google unreachable.
  guards.allowHost("maps.googleapis.com");
  await page.route("https://maps.googleapis.com/**", (route) => route.abort());
  let mapCalls = 0;
  page.on("request", (request) => {
    if (request.url().includes("maps.googleapis.com")) mapCalls++;
  });
  api.set({ [trackingPath]: { json: tracking } });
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
  api,
}) => {
  await page.clock.install();
  let denied = false;
  let delivered = false;
  const reads = expectRequests(page, "GET", "/api/customer/bookings/tracking-order/tracking");
  api.set({
    "GET /api/customer/bookings/tracking-order": () => ({
      json: { ...original, currentStatus: delivered ? "delivered" : "out_for_delivery" },
    }),
    [trackingPath]: () =>
      denied
        ? { status: 404, json: { message: "Not found" } }
        : {
            json: delivered
              ? factories.tracking({
                  available: false,
                  status: "delivered",
                  rider: null,
                  location: null,
                })
              : tracking,
          },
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
  const stopped = reads.count;
  await page.clock.fastForward(31000);
  expect(reads.count).toBe(stopped);
});
test("missing recorded location does not become a fabricated position", async ({ page, api }) => {
  api.set({ [trackingPath]: { json: factories.tracking({ location: null }) } });
  await page.goto("/member/bookings/tracking-order");
  const section = page.getByRole("region", { name: "Rider tracking" });
  await expect(section).toContainText("No rider location has been recorded");
  await expect(section.getByRole("button", { name: "Show rider map" })).toHaveCount(0);
});
