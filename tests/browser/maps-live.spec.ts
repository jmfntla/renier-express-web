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
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: info.outputPath("live-map.png"), fullPage: true });
  await pickup.getByRole("button", { name: "Confirm location" }).click();
  await expect(pickup.getByRole("button", { name: "Change location" })).toBeFocused();
  await expect(pickup).toContainText(/Makati/i);
});
