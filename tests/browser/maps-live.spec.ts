import { test, expect, expectNoHorizontalScroll, factories, signInAs } from "./support";

// Opt-in only: calls actual Google services, but member/API records are isolated fixtures.
test.skip(
  process.env.TEST_LIVE_MAPS !== "true",
  "Live Google Maps acceptance requires an explicitly configured browser key.",
);
test.use({ trace: "off" });
test("live Google map, Places search and reverse geocoding select a booking location", async ({
  context,
  page,
  api,
  guards,
}, info) => {
  test.setTimeout(60000);
  // Real Google Maps, Places and Geocoding. Member data stays on fixtures, and any
  // write would be an unanswered API request, which fails the test.
  guards.allowHost(/(^|\.)(googleapis|gstatic|google)\.com$/);
  await signInAs(context);
  api.set({
    "GET /api/customer/settings": {
      json: factories.settings({
        coverageAreas: [
          { name: "Acceptance area", latitude: 14.55, longitude: 121.02, radiusKm: 25 },
        ],
      }),
    },
  });
  api.set({ "GET /api/customer/addresses": { json: [] } });
  await page.goto("/member/bookings/new");
  // Real Places search from the address field: choosing a result commits it.
  const pickup = page.getByRole("combobox", { name: "Pickup address" });
  await pickup.fill("Ayala Triangle Gardens Makati");
  const option = page.getByRole("option", { name: /Makati/i }).first();
  await expect(option).toBeVisible({ timeout: 15000 });
  await option.click();
  const chosen = page.getByRole("group", { name: "Pickup address" });
  await expect(chosen).toContainText(/Makati/i, { timeout: 20000 });
  // Real map and reverse geocoding under the fixed pin; never the user's location.
  await chosen.getByRole("button", { name: "Adjust on map" }).click();
  const dialog = page.getByRole("dialog", { name: "Choose pickup address" });
  await expect(dialog.getByRole("button", { name: "Use this address" })).toBeEnabled({
    timeout: 25000,
  });
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("live-map.png"), fullPage: true });
  await dialog.getByRole("button", { name: "Use this address" }).click();
  await expect(dialog).toBeHidden();
  await expect(chosen).toContainText(/Makati/i);
});
