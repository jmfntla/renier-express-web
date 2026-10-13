import { test, expect } from "@playwright/test";

// Opt-in only: calls actual Google services, but member/API records are isolated fixtures.
test.skip(
  process.env.TEST_LIVE_MAPS !== "true",
  "Live Google Maps acceptance requires an explicitly configured browser key.",
);
test.use({ trace: "off" });
test("live Google map, Places search and reverse geocoding select a booking location", async ({
  context,
  page,
}, info) => {
  test.setTimeout(60000);
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-maps",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.route("**/api/customer/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() !== "GET")
      throw new Error("Live Maps acceptance must not write customer data");
    if (path.endsWith("/settings"))
      return route.fulfill({
        json: {
          deliveryFeePhp: 125,
          cutoffTime: "20:00",
          isPastCutoff: false,
          earliestBookablePickupDate: "2030-10-01",
          coverageAreas: [
            { name: "Acceptance area", latitude: 14.55, longitude: 121.02, radiusKm: 25 },
          ],
        },
      });
    if (path.endsWith("/unread-count")) return route.fulfill({ json: { unreadCount: 0 } });
    return route.fulfill({ json: [] });
  });
  await page.goto("/member/bookings/new");
  const pickup = page.getByRole("region", { name: "Pickup location" });
  await pickup.getByRole("button", { name: "Choose location", exact: true }).click();
  let state = "loading";
  await expect
    .poll(
      async () => {
        const alert = pickup.getByRole("alert");
        state = (await pickup.getByRole("button", { name: "Use center of map" }).isEnabled())
          ? "ready"
          : (await alert.isVisible())
            ? await alert.innerText()
            : "loading";
        return state;
      },
      { timeout: 25000 },
    )
    .not.toBe("loading");
  expect(state).toBe("ready");
  // Real Geocoding request at a public map point; never the user's physical location.
  await pickup.getByRole("button", { name: "Use center of map" }).click();
  await expect(pickup.getByRole("button", { name: "Confirm location" })).toBeEnabled({
    timeout: 20000,
  });
  const search = pickup.locator("gmp-place-autocomplete").getByRole("combobox");
  await search.fill("Ayala Triangle Gardens Makati");
  await expect(pickup.getByRole("button", { name: "Confirm location" })).toBeDisabled();
  const option = pickup.locator("gmp-place-autocomplete").getByRole("option").first();
  await expect(option).toBeVisible({ timeout: 15000 });
  await option.click();
  await expect(pickup.getByRole("button", { name: "Confirm location" })).toBeEnabled({
    timeout: 20000,
  });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath("live-map.png"), fullPage: true });
  await pickup.getByRole("button", { name: "Confirm location" }).click();
  await expect(pickup.getByRole("button", { name: "Change location" })).toBeFocused();
  await expect(pickup).toContainText(/Makati/i);
});
