import {
  test,
  expect,
  expectNoHorizontalScroll,
  expectRequests,
  factories,
  signInAs,
  tab,
} from "./support";

test.beforeEach(async ({ context }) => {
  await signInAs(context);
});

test("Orders navigation follows order pages, booking marks no link; the current page is not a link to itself", async ({
  page,
  api,
}) => {
  // Error responses keep this a shell/navigation check without inventing booking data.
  api.set({
    "GET /api/customer/bookings/:id": {
      status: 404,
      json: { message: "Order not found", code: "NOT_FOUND" },
    },
  });
  const navigation = page.getByRole("navigation", { name: "Main" });
  // Booking is its own task (Figma 11): no page link is marked.
  await page.goto("/member/bookings/new");
  await expect(navigation.locator("[aria-current]")).toHaveCount(0);
  await page.goto("/member/bookings/order-navigation");
  await expect(navigation.getByRole("link", { name: "Orders", exact: true })).toHaveAttribute(
    "aria-current",
    "location",
  );
  await expect(navigation.locator("[aria-current]")).toHaveCount(1);
  await navigation.getByRole("link", { name: "Orders", exact: true }).click();
  await expect(page).toHaveURL(/\/member\/orders$/);
  await expect(navigation.getByRole("link", { name: "Orders", exact: true })).toHaveCount(0);
  await expect(navigation.locator('[aria-current="page"]')).toHaveText("Orders");
  await navigation.getByRole("link", { name: "Home", exact: true }).click();
  await expect(navigation.locator('[aria-current="page"]')).toHaveText("Home");
  await expect(navigation.getByRole("link", { name: "Orders", exact: true })).not.toHaveAttribute(
    "aria-current",
  );
  await navigation.getByRole("link", { name: "Saved addresses", exact: true }).click();
  await expect(navigation.locator('[aria-current="page"]')).toHaveText("Saved addresses");
  await expect(navigation.locator("[aria-current]")).toHaveCount(1);
});

test("navbar has search, bell and a keyboard-accessible account menu", async ({ page }) => {
  await page.goto("/member");
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Orders", exact: true })).toBeVisible();
  await expect(header.getByRole("link", { name: "Saved addresses", exact: true })).toBeVisible();
  await expect(header.getByRole("searchbox", { name: "Search orders" })).toBeVisible();
  await expect(header.getByRole("button", { name: /^Notifications/ })).toBeVisible();
  // Help is in the account menu only.
  await expect(header.getByRole("link", { name: "Help" })).toHaveCount(0);
  const account = header.getByRole("button", { name: "Account", exact: true });
  await account.focus();
  await page.keyboard.press("Enter");
  await expect(account).toHaveAttribute("aria-expanded", "true");
  await expect(header.getByText("member@example.invalid")).toBeVisible();
  await tab(page);
  await expect(header.getByRole("link", { name: "Profile" })).toBeFocused();
  await expect(header.getByRole("link", { name: "Help" })).toHaveAttribute("href", "/help-faqs");
  await expect(header.getByRole("link", { name: "Notification preferences" })).toHaveCount(0);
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
  await expect(page).toHaveURL(/\/member$/);
});

test("Home shows actual records and retries a failed read", async ({ page, api }) => {
  let unavailable = true;
  api.set({
    "GET /api/customer/bookings": () =>
      unavailable
        ? { status: 503, json: { message: "Orders are unavailable right now.", code: "UPSTREAM" } }
        : {
            json: factories.ordersPage([
              factories.orderSummaryOf({
                id: "order-1",
                referenceCode: "REF-001",
                recipientName: "Test Recipient",
                dropoffAddress: "Test address",
                preferredDeliveryDate: "2026-10-02",
                currentStatus: "delivered",
              }),
            ]),
          },
  });
  await page.goto("/member");
  const alert = page.getByRole("alert").filter({ hasText: "Your orders could not be loaded" });
  await expect(alert).toContainText("Orders are unavailable right now.");
  await expect(page.getByText("Book your first delivery")).toHaveCount(0);
  // Book a delivery stays available beside the heading.
  await expect(page.getByRole("main").getByRole("link", { name: "Book a delivery" })).toBeVisible();
  unavailable = false;
  await alert.getByRole("button", { name: "Try again" }).click();
  const recent = page.getByRole("region", { name: "Recent" });
  await expect(recent.getByRole("link", { name: "Test Recipient" })).toHaveAttribute(
    "href",
    "/member/bookings/order-1",
  );
  // The reference leads the card in full, then the recipient and the address.
  await expect(recent.locator(".order-card-ref")).toHaveText("REF-001");
  await expect(recent).toContainText("Test address");
  await expect(recent).toContainText("Delivered");
  await expect(recent.getByRole("link", { name: "View all orders" })).toHaveAttribute(
    "href",
    "/member/orders",
  );
  await expectNoHorizontalScroll(page);
});

test("Home uses only existing endpoints and the navbar search opens the Orders page", async ({
  page,
}, info) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/customer/")) requests.push(request.url());
  });
  const orderReads = expectRequests(page, "GET", "/api/customer/bookings");
  await page.goto("/member");
  await expect(page.getByRole("region", { name: "Book your first delivery" })).toBeVisible();
  // No search box on Home: the navbar search is the only one.
  await expect(page.getByRole("main").getByRole("searchbox")).toHaveCount(0);
  expect(requests.some((url) => /summary|unread-count|view=/.test(url))).toBe(false);
  expect(orderReads.requests.map((request) => new URL(request.url()).search)).toContain(
    "?limit=200&offset=0",
  );
  for (const width of [320, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expectNoHorizontalScroll(page);
    const bell = await page
      .getByRole("banner")
      .getByRole("button", { name: /^Notifications/ })
      .boundingBox();
    expect(bell!.y).toBeLessThan(100);
    await page.screenshot({ path: info.outputPath(`website-${width}.png`), fullPage: true });
  }
  // Nothing happens while typing; Enter opens the Orders page with the results.
  const search = page.getByRole("searchbox", { name: "Search orders" });
  await search.fill("REF-001");
  await expect(page).toHaveURL(/\/member$/);
  await search.press("Enter");
  await expect(page).toHaveURL(/\/member\/orders\?search=REF-001$/);
  await expect(search).toHaveValue("REF-001");
  // "/" focuses the search from anywhere; Escape clears it.
  await page.getByRole("heading", { name: "Orders", level: 1 }).click();
  await page.keyboard.press("/");
  await expect(search).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(search).toHaveValue("");
});
