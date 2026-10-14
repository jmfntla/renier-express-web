import {
  test,
  expect,
  expectNoHorizontalScroll,
  factories,
  pressEnterOn,
  signInAs,
} from "./support";

const detail = factories.orderDetailOf({
  id: "proof-order",
  referenceCode: "REF-PROOF",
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
  orderedByName: "Test Sender",
  orderedByContact: "09123456789",
  failedAttemptCount: 1,
  estimatedDeliveryMinutes: 35,
  etaSource: "xgboost",
  etaComputedAt: "2026-09-07T00:00:00Z",
});
const proof = factories.proof();
const detailPath = "GET /api/customer/bookings/proof-order";

test.beforeEach(async ({ context, api, guards }) => {
  await signInAs(context);
  // Signed proof links point at the media host; the test answers them.
  guards.allowHost("media.example.invalid");
  api.set({
    // Rider tracking is not part of these tests.
    "GET /api/customer/bookings/:id/tracking": {
      json: factories.tracking({ available: false, rider: null, location: null }),
    },
  });
  await context.route("https://media.example.invalid/**", (route) =>
    route.fulfill({
      contentType: "image/svg+xml",
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#f8dddd"/><text x="180" y="200" font-size="28">Test delivery proof</text></svg>',
    }),
  );
});

test("lost order access removes cached proof and recipient details", async ({ page, api }) => {
  let denied = false;
  api.set({
    [detailPath]: () =>
      denied
        ? { status: 404, json: { message: "Order not found" } }
        : { json: { ...detail, currentStatus: "delivered", pod: proof } },
  });
  await page.goto("/member/bookings/proof-order");
  const section = page.getByRole("region", { name: "Delivery proof", exact: true });
  await expect(section).toBeVisible();
  denied = true;
  await section.getByRole("button", { name: "Refresh proof", exact: true }).click();
  await expect(section).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "REF-PROOF" })).toHaveCount(0);
  await expect(page.getByRole("main")).toContainText("Order not found");
});
test("cached estimate, parcel details and sender fields show their actual context", async ({
  page,
  api,
}) => {
  api.set({
    [detailPath]: {
      json: {
        ...detail,
        itemLengthCm: 30,
        itemWidthCm: 20,
        itemHeightCm: 15,
        itemWeightKg: 2.5,
        isFragile: true,
        keepUpright: true,
        handlingNotes: "Glass inside",
      },
    },
  });
  await page.goto("/member/bookings/proof-order");
  // 35 minutes after 2026-09-07 00:00 UTC is 8:35 AM in the Philippines.
  const estimate = page.getByRole("region", { name: "Delivery estimate" });
  await expect(estimate).toContainText("Expected around 8:35 AM (Philippine time)");
  await expect(estimate).toContainText("The expected time has passed.");
  await expect(page.getByRole("main")).toContainText("30 × 20 × 15 cm · 2.5 kg");
  await expect(page.getByRole("main")).toContainText("Handling: Fragile, Keep upright");
  await expect(page.getByRole("main")).toContainText("Handling notes: Glass inside");
  await expect(page.getByRole("region", { name: "Delivery estimate" })).toContainText(
    "Model estimate",
  );
  await expect(page.getByRole("main")).toContainText("Test Sender");
  await expect(page.getByRole("main")).toContainText("1 failed delivery attempt");
  await expect(page.getByRole("region", { name: "Delivery proof" })).toHaveCount(0);
});

test("payment totals and status tones match the member contract", async ({ page, api }) => {
  api.set({
    [detailPath]: {
      json: {
        ...detail,
        currentStatus: "failed_attempt",
        paymentOnDelivery: false,
        codAmount: 0,
        deliveryFeeAmount: 100,
        totalCollectionAmount: 100,
        paymentStatus: "pending",
        history: [
          {
            id: "confirmed",
            toStatus: "confirmed",
            createdAt: "2026-09-01T00:00:00Z",
            remarks: null,
          },
          {
            id: "failed",
            toStatus: "failed_attempt",
            createdAt: "2026-09-02T00:00:00Z",
            remarks: "Recipient unavailable",
          },
          {
            id: "cancelled",
            toStatus: "cancelled",
            createdAt: "2026-09-03T00:00:00Z",
            remarks: null,
          },
        ],
      },
    },
  });
  await page.goto("/member/bookings/proof-order");
  const payment = page.getByRole("heading", { name: "Payment" }).locator("..");
  await expect(payment).toContainText("Cash on delivery");
  await expect(payment).toContainText("No");
  await expect(payment).toContainText("Flat delivery fee");
  await expect(payment).toContainText("Recipient total due");
  await expect(payment).not.toContainText("Item amount to collect");
  await expect(page.locator(".page-heading .status-badge")).toHaveClass(/status-warning/);
  await expect(page.locator(".timeline li").nth(0)).toHaveClass(/status-confirmed/);
  await expect(page.locator(".timeline li").nth(1)).toHaveClass(/status-warning/);
  await expect(page.locator(".timeline li").nth(2)).toHaveClass(/status-neutral/);
});

test("proof enlarges with keyboard, closes with Escape and keeps recorded coordinates", async ({
  page,
  api,
}, info) => {
  api.set({
    [detailPath]: {
      json: {
        ...detail,
        currentStatus: "delivered",
        pod: {
          ...proof,
          signatureUrl: "https://media.example.invalid/signature.svg",
          amountCollected: 150,
          paymentStatus: "paid",
        },
      },
    },
  });
  await page.goto("/member/bookings/proof-order");
  await expect(page.getByRole("region", { name: "Delivery estimate" })).toHaveCount(0);
  const section = page.getByRole("region", { name: "Delivery proof", exact: true });
  await expect(section).toContainText("₱150.00");
  await expect(section.getByRole("link", { name: "View recorded location" })).toHaveAttribute(
    "href",
    "https://www.google.com/maps/search/?api=1&query=0,0",
  );
  const enlarge = section.getByRole("button", { name: "Enlarge delivery proof photo" });
  await pressEnterOn(enlarge);
  const dialog = page.getByRole("dialog", { name: "Delivery proof photo" });
  await expect(dialog).toBeVisible();
  await page.screenshot({ path: info.outputPath("proof-viewer.png"), fullPage: true });
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(enlarge).toBeFocused();
  await expectNoHorizontalScroll(page);
});

test("expired image refreshes the signed URL and recovers", async ({ page, api, guards }) => {
  // The first signed link answers 403 on purpose.
  guards.allowConsoleError(/Failed to load resource.*403.*media\.example\.invalid\/proof\.svg/);
  let reads = 0;
  api.set({
    [detailPath]: () => {
      reads++;
      return {
        json: {
          ...detail,
          currentStatus: "delivered",
          pickupProof: factories.proof({
            photoUrl: `https://media.example.invalid/proof.svg?version=${reads}`,
          }),
        },
      };
    },
  });
  await page.route("https://media.example.invalid/proof.svg?version=1", (route) =>
    route.fulfill({ status: 403, body: "Expired" }),
  );
  await page.goto("/member/bookings/proof-order");
  const section = page.getByRole("region", { name: "Pickup proof", exact: true });
  await section.getByRole("button", { name: "Refresh image link", exact: true }).click();
  await expect(section.getByRole("button", { name: "Enlarge pickup proof photo" })).toBeVisible();
  await expect(
    section.getByRole("img", { name: "Pickup proof photo", exact: true }),
  ).toHaveAttribute("src", "https://media.example.invalid/proof.svg?version=2");
});
