import { test, expect } from "@playwright/test";

test("Orders navigation follows booking routes and clears on other sections", async ({ page }) => {
  // Error responses keep this a shell/navigation check without inventing booking data.
  await page.route("**/api/customer/bookings/order-navigation", (route) =>
    route.fulfill({ status: 404, json: { message: "Order not found", code: "NOT_FOUND" } }),
  );
  const navigation = page.getByRole("navigation", { name: "Customer navigation" });
  for (const path of ["/member/bookings/new", "/member/bookings/order-navigation"]) {
    await page.goto(path);
    await expect(navigation.getByRole("link", { name: "Orders", exact: true })).toHaveAttribute(
      "aria-current",
      "location",
    );
    await expect(navigation.locator("[aria-current]")).toHaveCount(1);
  }
  await navigation.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page).toHaveURL(/\/member\/orders$/);
  await expect(navigation.getByRole("link", { name: "Orders", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await navigation.getByRole("link", { name: "Home", exact: true }).click();
  await expect(navigation.getByRole("link", { name: "Home", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(navigation.getByRole("link", { name: "Orders", exact: true })).not.toHaveAttribute(
    "aria-current",
  );
  await page.route("**/api/customer/saved-addresses*", (route) => route.fulfill({ json: [] }));
  await navigation.getByRole("link", { name: "Saved addresses", exact: true }).click();
  await expect(
    navigation.getByRole("link", { name: "Saved addresses", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(navigation.locator("[aria-current]")).toHaveCount(1);
});

test.beforeEach(async ({ context, page }) => {
  await context.addCookies([
    {
      name: "renier-session-dev",
      value: "fixture-navigation",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  await page.route("**/api/customer/notifications/unread-count", (route) =>
    route.fulfill({ json: { unreadCount: 2 } }),
  );
  await page.route("**/api/customer/bookings/summary", (route) =>
    route.fulfill({
      json: {
        total: 0,
        active: 0,
        completed: 0,
        cancelled: 0,
        needsAttention: 0,
        returnedToSender: 0,
      },
    }),
  );
  await page.route("**/api/customer/bookings?*", (route) =>
    route.fulfill({ json: { items: [], total: 0, offset: 0, limit: 5, hasMore: false } }),
  );
});

test("website header exposes navigation, bell and keyboard-accessible account links", async ({
  page,
}) => {
  await page.goto("/member");
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Orders", exact: true })).toBeVisible();
  await expect(header.getByRole("link", { name: "Saved addresses", exact: true })).toBeVisible();
  await expect(header.getByRole("button", { name: /^Notifications/ })).toBeVisible();
  await expect(page.getByRole("main").getByRole("link", { name: "Your profile" })).toHaveCount(0);
  const account = header.getByRole("button", { name: "Account", exact: true });
  await account.focus();
  await page.keyboard.press("Enter");
  await expect(account).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Tab");
  await expect(header.getByRole("link", { name: "Your profile" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
  await expect(account).toHaveAttribute("aria-expanded", "false");
  await account.click();
  await page.mouse.click(5, 350);
  await expect(account).toHaveAttribute("aria-expanded", "false");
  await account.click();
  await header.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Sign out?" })).toBeVisible();
  await page.getByRole("button", { name: "Stay signed in" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(header.getByRole("link", { name: "Notification preferences" })).toHaveAttribute(
    "href",
    "/member/notification-preferences",
  );
});

test("recent activity shows actual records and retries a failed read", async ({ page }) => {
  let unavailable = true;
  await page.route("**/api/customer/bookings?*", (route) =>
    unavailable
      ? route.fulfill({ status: 503, json: { message: "Unavailable", code: "UPSTREAM" } })
      : route.fulfill({
          json: {
            items: [
              {
                id: "order-1",
                referenceCode: "REF-001",
                recipientName: "Test Recipient",
                dropoffAddress: "Test address",
                preferredDeliveryDate: "2026-10-02",
                currentStatus: "pending",
              },
            ],
            total: 1,
            offset: 0,
            limit: 5,
            hasMore: false,
          },
        }),
  );
  await page.goto("/member");
  const recent = page.getByRole("region", { name: "Recent orders" });
  await expect(recent.getByRole("alert")).toContainText("Orders could not be refreshed");
  await expect(recent.getByText("No orders yet")).toHaveCount(0);
  unavailable = false;
  await recent.getByRole("button", { name: "Try again" }).click();
  await expect(recent.getByRole("link", { name: "REF-001" })).toHaveAttribute(
    "href",
    "/member/bookings/order-1",
  );
  await expect(recent.getByRole("table")).toContainText("Test Recipient");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test("home works with existing API and responsive website navigation", async ({ page }, info) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/customer/")) requests.push(request.url());
  });
  await page.goto("/member");
  await expect(page.getByRole("region", { name: "Recent orders" })).toContainText("No orders yet");
  if (process.env.TEST_QUERY_V1 === "false") {
    expect(requests.some((url) => /summary|unread-count|view=/.test(url))).toBe(false);
    expect(requests.some((url) => url.includes("bookings?limit=5&offset=0"))).toBe(true);
  }
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    const bell = await page
      .getByRole("banner")
      .getByRole("button", { name: /^Notifications/ })
      .boundingBox();
    expect(bell!.y).toBeLessThan(100);
    await page.screenshot({ path: info.outputPath(`website-${width}.png`), fullPage: true });
  }
  await page.getByRole("searchbox", { name: "Find an order" }).fill("REF-001");
  await expect(page).toHaveURL(/\/member\/orders\?search=REF-001/);
  await expect(page.getByRole("button", { name: "Search", exact: true })).toHaveCount(0);
});
