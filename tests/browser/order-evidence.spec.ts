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
        : { json: { ...detail, currentStatus: "out_for_pickup", pickupProof: proof } },
  });
  await page.clock.install();
  await page.goto("/member/bookings/proof-order");
  const section = page.getByRole("region", { name: "Pickup proof", exact: true });
  await expect(section).toBeVisible();
  denied = true;
  // The next 30-second poll finds the order gone.
  await page.clock.fastForward(31000);
  await expect(page.getByRole("heading", { name: "Order not found" })).toBeVisible();
  await expect(section).toHaveCount(0);
  await expect(page.getByText("Test Recipient")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Go to the Orders page" })).toBeVisible();
});

test("the arrival time, declared parcel details and sender show their actual context", async ({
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
  // 35 minutes after 2026-09-07 00:00 UTC is 8:35 AM in the Philippines, long past.
  const main = page.getByRole("main");
  await expect(main).toContainText("Running late");
  await expect(main).toContainText("Expected around 8:35 AM");
  await expect(main).not.toContainText("Model estimate");
  await expect(main).toContainText("30 × 20 × 15 cm · 2.5 kg");
  await expect(main).toContainText("Fragile · Keep upright · Glass inside");
  const route = page.getByRole("region", { name: "Route info" });
  await expect(route).toContainText("SenderTest Sender");
  await expect(route).toContainText("Sender contact0912 345 6789");
  await expect(page.getByRole("region", { name: "Delivery proof" })).toHaveCount(0);
});

test("payment rows, status chips and history labels follow the member contract", async ({
  page,
  api,
}) => {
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
          { id: "batched", toStatus: "batched", createdAt: "2026-09-01T06:00:00Z", remarks: null },
          {
            id: "failed",
            toStatus: "failed_attempt",
            createdAt: "2026-09-02T00:00:00Z",
            remarks: "Recipient unavailable",
          },
        ],
      },
    },
  });
  await page.goto("/member/bookings/proof-order");
  // The app's summary lines: the flat fee is always due; nothing extra without cash on delivery.
  const summary = page.getByRole("region", { name: "Summary" });
  await expect(summary).toContainText("Cash on deliveryNo");
  await expect(summary).toContainText("Flat delivery fee₱100.00");
  await expect(summary).toContainText("Recipient total due₱100.00");
  await expect(summary).toContainText("PaymentPending");
  await expect(summary).not.toContainText("Item amount to collect");
  const history = page.getByRole("region", { name: "History" }).getByRole("listitem");
  await expect(history.nth(0)).toContainText("Failed attempt");
  await expect(history.nth(0)).toContainText("Recipient unavailable");
  await expect(history.nth(1)).toContainText("Batched (pickup)");
  await expect(history.nth(2)).toContainText("Confirmed");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Failed attempt");
});

test("delivery proof comes first, enlarges with the keyboard and closes back to its thumbnail", async ({
  page,
  api,
}, info) => {
  api.set({
    [detailPath]: {
      json: {
        ...detail,
        currentStatus: "delivered",
        pickupProof: factories.proof({ id: "pickup", remarks: "Handed over at the gate" }),
        pod: {
          ...proof,
          latitude: 14.6,
          longitude: 121.0,
          signatureUrl: "https://media.example.invalid/signature.svg",
          amountCollected: 150,
          paymentStatus: "paid",
          remarks: "Left with the guard",
        },
      },
    },
  });
  await page.goto("/member/bookings/proof-order");
  const proofs = page.getByRole("heading", { level: 3, name: /proof$/ });
  await expect(proofs).toHaveText(["Delivery proof", "Pickup proof"]);
  const section = page.getByRole("region", { name: "Delivery proof", exact: true });
  await expect(section).toContainText("Amount collected₱150.00");
  await expect(section).toContainText("PaymentPaid");
  await expect(section).toContainText("Rider noteLeft with the guard");
  await expect(section.getByRole("link", { name: "View delivery spot on map" })).toHaveAttribute(
    "href",
    "https://www.google.com/maps/search/?api=1&query=14.6,121",
  );
  // The pickup proof has no location link.
  await expect(page.getByRole("region", { name: "Pickup proof" }).getByRole("link")).toHaveCount(0);
  const enlarge = section.getByRole("button", { name: "Enlarge delivery proof photo" });
  await pressEnterOn(enlarge);
  const dialog = page.getByRole("dialog", { name: "Delivery proof photo" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Close photo" })).toBeVisible();
  await page.screenshot({ path: info.outputPath("proof-viewer.png"), fullPage: true });
  await page.keyboard.press("Escape");
  await expect(dialog).not.toBeVisible();
  await expect(enlarge).toBeFocused();
  await expectNoHorizontalScroll(page);
});

test("an expired image reads the order again once and shows the new link", async ({
  page,
  api,
  guards,
}) => {
  // The first signed link answers 403 on purpose.
  guards.allowConsoleError(/Failed to load resource.*403.*media\.example\.invalid\/proof\.svg/);
  let reads = 0;
  api.set({
    [detailPath]: () => {
      reads++;
      return {
        json: {
          ...detail,
          currentStatus: "picked_up",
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
  await expect(
    section.getByRole("img", { name: "Pickup proof photo", exact: true }),
  ).toHaveAttribute("src", "https://media.example.invalid/proof.svg?version=2");
  // No refresh controls.
  await expect(section.getByRole("button", { name: /Refresh/ })).toHaveCount(0);
});

test("an image that keeps failing says the photo is unavailable", async ({ page, api, guards }) => {
  guards.allowConsoleError(/Failed to load resource.*403.*media\.example\.invalid\/broken\.svg/);
  api.set({
    [detailPath]: {
      json: {
        ...detail,
        currentStatus: "picked_up",
        pickupProof: factories.proof({ photoUrl: "https://media.example.invalid/broken.svg" }),
      },
    },
  });
  await page.route("https://media.example.invalid/broken.svg", (route) =>
    route.fulfill({ status: 403, body: "Expired" }),
  );
  await page.goto("/member/bookings/proof-order");
  await expect(page.getByText("Photo unavailable right now.")).toBeVisible();
});
