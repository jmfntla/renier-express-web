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

test("Orders navigation follows booking routes and clears on other sections", async ({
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
  await navigation.getByRole("link", { name: "Saved addresses", exact: true }).click();
  await expect(
    navigation.getByRole("link", { name: "Saved addresses", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(navigation.locator("[aria-current]")).toHaveCount(1);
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
  await tab(page);
  await expect(header.getByRole("link", { name: "Your profile" })).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(account).toBeFocused();
  await expect(account).toHaveAttribute("aria-expanded", "false");
  await account.click();
  await page.mouse.click(5, 350);
  await expect(account).toHaveAttribute("aria-expanded", "false");
  await account.click();
  await expect(header.getByRole("link", { name: "Notification preferences" })).toHaveAttribute(
    "href",
    "/member/notification-preferences",
  );
  await header.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Sign out?" })).toBeVisible();
  await page.getByRole("button", { name: "Stay signed in" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/member$/);
});

test("recent activity shows actual records and retries a failed read", async ({ page, api }) => {
  let unavailable = true;
  api.set({
    "GET /api/customer/bookings": () =>
      unavailable
        ? { status: 503, json: { message: "Unavailable", code: "UPSTREAM" } }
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
  await expect(page.locator('.notice[role="alert"]')).toContainText(
    "Orders could not be refreshed",
  );
  await expect(page.getByText("No orders yet")).toHaveCount(0);
  unavailable = false;
  await page.getByRole("button", { name: "Try again" }).click();
  const recent = page.getByRole("region", { name: "Recent orders" });
  await expect(recent.getByRole("link", { name: "REF-001" })).toHaveAttribute(
    "href",
    "/member/bookings/order-1",
  );
  await expect(recent.getByRole("table")).toContainText("Test Recipient");
  await expectNoHorizontalScroll(page);
});

test("home works with existing API and responsive website navigation", async ({ page }, info) => {
  const requests: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/customer/")) requests.push(request.url());
  });
  const orderReads = expectRequests(page, "GET", "/api/customer/bookings");
  await page.goto("/member");
  await expect(page.getByRole("region", { name: "Your orders" })).toContainText("No orders yet");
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
  await page.getByRole("searchbox", { name: "Find an order" }).fill("REF-001");
  await expect(page).toHaveURL(/\/member\/orders\?search=REF-001/);
  await expect(page.getByRole("button", { name: "Search", exact: true })).toHaveCount(0);
});
