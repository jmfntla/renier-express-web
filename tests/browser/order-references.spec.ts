// Readable reference codes (renier-express e11e8a1): the backend's
// RE-YYYYMMDD-NNNN codes lead every order card and row in full, and the navbar
// search finds an order by its reference through the backend search.
import {
  test,
  expect,
  expectNoHorizontalScroll,
  expectRequests,
  factories,
  signInAs,
} from "./support";
import type { Locator } from "@playwright/test";

const REFERENCE = "RE-20261107-0042";
const order = factories.orderSummaryOf({
  id: "order-ref",
  referenceCode: REFERENCE,
  currentStatus: "confirmed",
  recipientName: "Maria Santos dela Cruz with a long family name",
  dropoffAddress: "Building 24, Floor 15, Unit 1509, a long delivery address in Quezon City",
  preferredPickupDate: "2030-10-01",
  preferredDeliveryDate: "2030-10-02",
});

async function expectWhole(reference: Locator) {
  await expect(reference).toHaveText(REFERENCE);
  // Never cut off: the code fits its box on desktop and on phones.
  const cut = await reference.evaluate((element) => element.scrollWidth > element.clientWidth + 1);
  expect(cut).toBe(false);
}

test.beforeEach(async ({ context, api }) => {
  await signInAs(context);
  api.set({
    "GET /api/customer/bookings": ({ query }) => {
      const search = query.get("search");
      const items = !search || REFERENCE.includes(search.toUpperCase()) ? [order] : [];
      return { json: factories.ordersPage(items, { limit: Number(query.get("limit") ?? 20) }) };
    },
  });
});

test("Home and Orders lead each order with its full reference code", async ({ page }, info) => {
  await page.goto("/member");
  const ongoing = page.getByRole("region", { name: "Ongoing" });
  await expectWhole(ongoing.locator(".order-card-ref"));
  await expect(ongoing.getByRole("link", { name: order.recipientName })).toHaveAttribute(
    "href",
    "/member/bookings/order-ref",
  );
  await expectNoHorizontalScroll(page);
  await page.goto("/member/orders");
  if (info.project.name === "mobile") {
    await expectWhole(page.locator(".orders-cards .order-card-ref"));
  } else {
    const table = page.getByRole("table", { name: "Orders" });
    await expect(table.getByRole("columnheader").first()).toHaveText("Reference");
    await expectWhole(table.locator(".order-table-ref"));
  }
  await expectNoHorizontalScroll(page);
});

test("the navbar search finds an order by its reference, in any case", async ({ page }) => {
  const reads = expectRequests(page, "GET", "/api/customer/bookings");
  await page.goto("/member/orders");
  const search = page.getByRole("searchbox", { name: "Search orders" });
  await search.fill("re-20261107-0042");
  await search.press("Enter");
  await expect(page).toHaveURL(/\/member\/orders\?search=re-20261107-0042$/);
  await expect(page.getByText("1 order matches “re-20261107-0042”")).toBeVisible();
  await expect(page.getByRole("main")).toContainText(REFERENCE);
  expect(reads.requests.some((request) => request.url().includes("search=re-20261107-0042"))).toBe(
    true,
  );
  await search.fill("RE-20261107-9999");
  await search.press("Enter");
  await expect(page.getByRole("heading", { name: "No orders found" })).toBeVisible();
  await expect(
    page.getByText("No bookings match your search. Try another reference, recipient or address."),
  ).toBeVisible();
});
