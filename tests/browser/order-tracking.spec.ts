import { test, expect, expectRequests, factories, signInAs } from "./support";

const original = factories.orderDetailOf({
  id: "tracking-order",
  referenceCode: "REF-TRACK",
  currentStatus: "out_for_delivery",
  recipientName: "Maria Santos",
  dropoffAddress: "789 EDSA, Quezon City",
  preferredPickupDate: "2026-10-01",
  preferredDeliveryDate: "2026-10-02",
});
const tracking = factories.tracking();
const trackingPath = "GET /api/customer/bookings/tracking-order/tracking";

test.beforeEach(async ({ context, api }) => {
  await signInAs(context);
  api.set({ "GET /api/customer/bookings/tracking-order": { json: original } });
});

test("out for delivery leads with the rider and the live state, never coordinates", async ({
  page,
  api,
  guards,
}, info) => {
  // A developer's real Maps key may load the map; the test makes Google unreachable.
  guards.allowHost("maps.googleapis.com");
  await page.route("https://maps.googleapis.com/**", (route) => route.abort());
  api.set({ [trackingPath]: { json: tracking } });
  await page.goto("/member/bookings/tracking-order");
  const main = page.getByRole("main");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Out for delivery");
  await expect(main).toContainText("Test Rider");
  await expect(main).toContainText("Plate");
  await expect(main.getByRole("link", { name: "Call rider" })).toHaveAttribute(
    "href",
    "tel:09123456789",
  );
  // The fixture location is old, so the live line says the rider may have moved.
  await expect(page.getByRole("status").filter({ hasText: "Live · updated" })).toContainText(
    "The rider may have moved since then.",
  );
  await expect(main.getByRole("link", { name: "Open in Google Maps" })).toHaveAttribute(
    "href",
    "https://www.google.com/maps/search/?api=1&query=789%20EDSA%2C%20Quezon%20City",
  );
  await expect(main).not.toContainText("14.55");
  await expect(main).not.toContainText(/accuracy|Model estimate|Refresh/i);
  await page.screenshot({ path: info.outputPath("tracking.png"), fullPage: true });
});

test("tracking removes the rider on lost access and stops when the order is delivered", async ({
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
  const call = page.getByRole("link", { name: "Call rider" });
  await expect(call).toBeVisible();
  denied = true;
  await page.clock.fastForward(11000);
  await expect(call).toHaveCount(0);
  denied = false;
  delivered = true;
  await page.clock.fastForward(11000);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Delivered");
  const stopped = reads.count;
  await page.clock.fastForward(31000);
  expect(reads.count).toBe(stopped);
});

test("a missing location waits for GPS instead of inventing a position", async ({ page, api }) => {
  api.set({ [trackingPath]: { json: factories.tracking({ location: null }) } });
  await page.goto("/member/bookings/tracking-order");
  await expect(page.getByRole("status").filter({ hasText: "Waiting for GPS" })).toBeVisible();
  await expect(page.getByRole("img", { name: /Map of the delivery/ })).toHaveCount(0);
});

test("tracking that is not available yet says when it will appear", async ({ page, api }) => {
  api.set({
    [trackingPath]: { json: factories.tracking({ available: false, rider: null, location: null }) },
  });
  await page.goto("/member/bookings/tracking-order");
  await expect(
    page.getByText("Live location appears once the rider starts the delivery route."),
  ).toBeVisible();
  await expect(page.getByRole("link", { name: "Call rider" })).toHaveCount(0);
});
