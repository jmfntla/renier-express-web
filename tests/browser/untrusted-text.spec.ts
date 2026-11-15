// WEB-SEC-07: text with HTML or script in names, addresses, notes and messages is
// shown as text. Members type some of it; other text comes from the backend and
// may have been entered in the mobile or admin app.
import { test, expect, factories, fillParcel, signInAs } from "./support";
import type { Page } from "@playwright/test";

const MARKUP = '<img src="x" onerror="window.__injected=1"><script>window.__injected=1</script>';

/** The markup is visible as text, and no element or script was created from it. */
async function expectShownAsText(page: Page) {
  await expect(
    page.getByText(MARKUP, { exact: false }).filter({ visible: true }).first(),
  ).toBeVisible();
  await expect(page.locator('img[src="x"], [onerror]')).toHaveCount(0);
  const injected = await page.evaluate(() => ({
    flag: (window as unknown as { __injected?: number }).__injected,
    // Next.js's own data scripts carry the text as an escaped string and have the
    // page nonce; a script created from the markup would not.
    scripts: [...document.scripts].filter(
      (script) => !script.nonce && script.text.includes("__injected"),
    ).length,
  }));
  expect(injected).toEqual({ flag: undefined, scripts: 0 });
}

test("a member name with markup is shown as text in the header and profile", async ({
  page,
  context,
}) => {
  await signInAs(context, "approved", { profile: { fullName: `Ana ${MARKUP}` } });
  await page.goto("/member/profile");
  // The navbar avatar shows initials; they are text too.
  await expect(page.getByRole("button", { name: "Account" })).toContainText("A<");
  await expect(page.getByRole("region", { name: "Your details" })).toContainText(MARKUP);
  await page.getByRole("button", { name: "Account", exact: true }).click();
  await expect(page.locator(".account-email")).toHaveText("member@example.invalid");
  await expectShownAsText(page);
});

test("order lists, order details and notifications show markup as text", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context);
  const summary = factories.orderSummaryOf({
    recipientName: `Recipient ${MARKUP}`,
    dropoffAddress: `Street ${MARKUP}`,
  });
  api.set({
    "GET /api/customer/bookings": { json: factories.ordersPage([summary]) },
    "GET /api/customer/notifications": {
      json: [factories.notification({ title: `Update ${MARKUP}`, body: `Body ${MARKUP}` })],
    },
    "GET /api/customer/bookings/order-1": {
      json: factories.orderDetailOf({
        ...summary,
        pickupAddress: `Pickup ${MARKUP}`,
        itemDescription: `Parcel ${MARKUP}`,
        handlingNotes: `Notes ${MARKUP}`,
        orderedByName: `Sender ${MARKUP}`,
        history: [
          {
            id: "h1",
            toStatus: "confirmed",
            createdAt: "2026-09-01T00:00:00Z",
            remarks: `Remark ${MARKUP}`,
          },
        ],
      }),
    },
  });
  await page.goto("/member/orders");
  await expect(page.getByRole("main")).toContainText(`Recipient ${MARKUP}`);
  await expectShownAsText(page);
  await page.getByRole("button", { name: /^Notifications/ }).click();
  await expect(page.getByRole("region", { name: "Notification inbox" })).toContainText(
    `Update ${MARKUP}`,
  );
  await expectShownAsText(page);
  await page.keyboard.press("Escape");
  await page.goto("/member/bookings/order-1");
  await expect(page.getByRole("main")).toContainText(`Parcel ${MARKUP}`);
  for (const text of ["Pickup", "Street", "Notes", "Sender", "Remark", "Recipient"])
    await expect(page.getByRole("main")).toContainText(`${text} ${MARKUP}`);
  await expectShownAsText(page);
});

test("saved addresses show markup in labels, contacts and notes as text", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context);
  api.set({
    "GET /api/customer/addresses": {
      json: [
        factories.address({
          label: `Home ${MARKUP}`,
          formattedAddress: `Street ${MARKUP}`,
          personName: `Contact ${MARKUP}`,
          notes: `Gate ${MARKUP}`,
        }),
      ],
    },
  });
  await page.goto("/member/saved-addresses");
  await expect(page.getByRole("heading", { name: `Home ${MARKUP}` })).toBeVisible();
  await expect(page.getByRole("link", { name: `Edit Home ${MARKUP}` })).toBeVisible();
  await expectShownAsText(page);
});

test("a booking description with markup is summarised as text", async ({ page, context, api }) => {
  await signInAs(context);
  const pickup = factories.address();
  const recipient = factories.address({
    id: "recipient-1",
    label: `Office ${MARKUP}`,
    formattedAddress: `Test recipient address ${MARKUP}`,
    latitude: 14.553,
    longitude: 121.022,
    addressType: "recipient",
    personName: `Test Recipient ${MARKUP}`,
    contactNumber: "09123456789",
  });
  api.set({ "GET /api/customer/addresses": { json: [pickup, recipient] } });
  await page.goto("/member/bookings/new");
  await page.getByRole("combobox", { name: "Delivery address" }).click();
  await page.getByRole("option", { name: /^Office/ }).click();
  await expect(page.getByRole("group", { name: "Delivery address" })).toContainText(
    `Office ${MARKUP}`,
  );
  const summary = page.getByRole("complementary", { name: "Summary" });
  await expect(summary).toContainText(`Test Recipient ${MARKUP}`);
  await expect(summary).toContainText(`Test recipient address ${MARKUP}`);
  await expectShownAsText(page);
  // The saved name is not a valid recipient name: the Parcel step needs a real one.
  await page.getByLabel("Recipient name").fill("Test Recipient");
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByLabel("What are you sending?").fill(`Parcel ${MARKUP}`);
  await page.getByText("Add handling instructions (optional)").click();
  await page.getByLabel("Handling notes").fill(`Notes ${MARKUP}`);
  await fillParcel(page);
  await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Next" }).click();
  const parcel = page.getByRole("region", { name: "Parcel" });
  await expect(parcel).toContainText(`Parcel ${MARKUP}`);
  await expect(parcel).toContainText(`Notes ${MARKUP}`);
  await expectShownAsText(page);
});
