// Reschedule each leg and edit contacts (renier-express 40835ad, 0533752): each
// leg locks on its own, and the website never offers a change the backend
// would refuse.
import {
  test,
  expect,
  expectRequests,
  factories,
  signInAs,
  expectNoHorizontalScroll,
} from "./support";
import { addDays, longDate, manilaToday, shortDate } from "@/lib/format";
import type { LegEditability, OrderDetail } from "@/lib/api/bookings";

const today = manilaToday();
const pickupDate = addDays(today, 3);
const deliveryDate = addDays(today, 4);
const open: LegEditability = { locked: false, reason: null };
const batched: LegEditability = { locked: true, reason: "batched" };
const completed: LegEditability = { locked: true, reason: "completed" };
const original = factories.orderDetailOf({
  id: "edit-order",
  referenceCode: "RE-20991115-0042",
  recipientName: "Maria Santos",
  recipientContact: "09171112222",
  orderedByName: "Juan Dela Cruz",
  orderedByContact: "09173334444",
  currentStatus: "confirmed",
  preferredPickupDate: pickupDate,
  preferredDeliveryDate: deliveryDate,
  pickupStop: { contactName: "Juan Dela Cruz", contactNumber: "09173334444" },
  deliveryStop: { contactName: "Maria Santos", contactNumber: "09171112222" },
});
const detailPath = "GET /api/customer/bookings/edit-order";
const reschedulePath = "/api/customer/bookings/edit-order/reschedule";
const contactsPath = "/api/customer/bookings/edit-order/contacts";
const withLocks = (
  pickup: typeof open | typeof batched,
  delivery: typeof open | typeof batched,
) => ({
  ...original,
  editability: { pickup, delivery },
});

test.beforeEach(async ({ context, api }) => {
  await signInAs(context);
  // The default fixture settings open bookings in 2030; here pickups open tomorrow.
  api.set({
    "GET /api/customer/settings": {
      json: factories.settings({ earliestBookablePickupDate: addDays(today, 1) }),
    },
  });
});

test("each lock reason hides the change it locks and says why", async ({ page, api }) => {
  let current: OrderDetail = withLocks(batched, open);
  api.set({ [detailPath]: () => ({ json: current }) });
  await page.goto("/member/bookings/edit-order");
  // The pickup is on a confirmed batch: only the delivery can change.
  await page.getByRole("button", { name: "Reschedule", exact: true }).click();
  let dialog = page.getByRole("dialog", { name: "Reschedule" });
  await expect(dialog).toContainText(
    "A rider is already scheduled for this pickup, so it can't be changed.",
  );
  await expect(dialog).toContainText(longDate(pickupDate));
  await expect(dialog.getByLabel("Pickup date")).toHaveCount(0);
  await expect(dialog.getByLabel("Delivery date")).toHaveValue(deliveryDate);
  await dialog.getByRole("button", { name: "Keep current dates" }).click();
  await page.getByRole("button", { name: "Edit contact details", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Edit contact details" });
  const pickupSection = dialog.getByRole("region", { name: "Pickup" });
  await expect(pickupSection).toContainText(
    "A rider is already scheduled for this pickup, so it can't be changed.",
  );
  await expect(pickupSection).toContainText("Juan Dela Cruz");
  await expect(pickupSection.getByRole("textbox")).toHaveCount(0);
  await expect(dialog.getByRole("group", { name: "Delivery" }).getByRole("textbox")).toHaveCount(2);
  await dialog.getByRole("button", { name: "Keep current details" }).click();

  // Both legs on a confirmed batch: no change is offered, and the page says why.
  current = { ...withLocks(batched, batched), currentStatus: "assigned" };
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Assigned");
  await expect(page.getByRole("button", { name: "Reschedule", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit contact details" })).toHaveCount(0);
  await expect(page.locator(".lock-note")).toHaveText(
    "A rider is already scheduled for this pickup, so it can't be changed. A rider is already scheduled for this delivery, so it can't be changed.",
  );

  // Picked up: the pickup is done, so only the delivery remains.
  current = {
    ...original,
    currentStatus: "picked_up",
    editability: { pickup: completed, delivery: open },
  };
  await page.reload();
  await page.getByRole("button", { name: "Reschedule", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Reschedule" });
  await expect(dialog).toContainText("This pickup is already done.");
  await expect(dialog.getByLabel("Pickup date")).toHaveCount(0);
  await dialog.getByRole("button", { name: "Keep current dates" }).click();
  await expect(page.locator(".lock-note")).toHaveCount(0);

  // Out for delivery (both completed) and delivered (closed): nothing is offered and no note.
  for (const status of ["out_for_delivery", "delivered"]) {
    current = { ...original, currentStatus: status, editability: factories.editabilityFor(status) };
    api.set({
      "GET /api/customer/bookings/:id/tracking": {
        json: factories.tracking({ available: false, rider: null, location: null }),
      },
    });
    await page.reload();
    await expect(page.getByRole("button", { name: "Reschedule", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Edit contact details" })).toHaveCount(0);
    await expect(page.locator(".lock-note")).toHaveCount(0);
  }

  // No editability in the answer reads as locked, as on mobile.
  current = { ...original, editability: undefined };
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Confirmed");
  await expect(page.getByRole("button", { name: "Reschedule", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Edit contact details" })).toHaveCount(0);
  await expectNoHorizontalScroll(page);
});

for (const change of ["pickup", "delivery", "both"] as const)
  test(`reschedule sends only the changed ${change === "both" ? "dates" : `${change} date`}`, async ({
    page,
    api,
  }) => {
    let current: OrderDetail = { ...original };
    const newPickup = addDays(today, 5);
    const newDelivery = addDays(today, 6);
    const reschedules = expectRequests(page, "PATCH", reschedulePath);
    api.set({
      [detailPath]: () => ({ json: current }),
      [`PATCH ${reschedulePath}`]: ({ body }) => {
        const sent = body as { pickupDate?: string; deliveryDate?: string };
        current = {
          ...current,
          preferredPickupDate: sent.pickupDate ?? current.preferredPickupDate,
          preferredDeliveryDate: sent.deliveryDate ?? current.preferredDeliveryDate,
        };
        return { json: current };
      },
    });
    await page.goto("/member/bookings/edit-order");
    await page.getByRole("button", { name: "Reschedule", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Reschedule" });
    const save = dialog.getByRole("button", { name: "Reschedule" });
    await expect(save).toBeDisabled();
    // Delivery must not come before the pickup.
    if (change !== "delivery") {
      await dialog.getByLabel("Pickup date").fill(addDays(today, 8));
      await expect(dialog.getByRole("alert")).toHaveText(
        "Delivery must be on or after the pickup date.",
      );
      await expect(save).toBeDisabled();
      await dialog.getByLabel("Pickup date").fill(change === "both" ? newPickup : deliveryDate);
    }
    if (change !== "pickup") {
      await dialog.getByLabel("Delivery date").fill(newDelivery);
      await expect(dialog).toContainText(`Space available on ${shortDate(newDelivery)}.`);
    }
    expect(reschedules.count).toBe(0);
    await save.click();
    const expected = {
      pickup: { pickupDate: deliveryDate },
      delivery: { deliveryDate: newDelivery },
      both: { pickupDate: newPickup, deliveryDate: newDelivery },
    }[change];
    await reschedules.toHaveBodies([expected]);
    const notice = page.getByRole("status").filter({ hasText: "Booking rescheduled." });
    await expect(notice).toContainText(
      `Pickup on ${longDate(expected.pickupDate ?? pickupDate)}. Delivery on ${longDate(expected.deliveryDate ?? deliveryDate)}.`,
    );
    await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
  });

test("reschedule limits dates like the app and shows the backend's refusal", async ({
  page,
  api,
}) => {
  const reschedules = expectRequests(page, "PATCH", reschedulePath);
  let remaining = 0;
  api.set({
    [detailPath]: { json: original },
    "GET /api/customer/settings": {
      json: factories.settings({ earliestBookablePickupDate: addDays(today, 2) }),
    },
    "GET /api/customer/ai/capacity/:date": ({ params }) => ({
      json: factories.capacity({ date: params.date, remainingCapacity: remaining }),
    }),
    [`PATCH ${reschedulePath}`]: {
      status: 400,
      json: { message: "Selected delivery date is at capacity" },
    },
  });
  await page.goto("/member/bookings/edit-order");
  await page.getByRole("button", { name: "Reschedule", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Reschedule" });
  const pickup = dialog.getByLabel("Pickup date");
  await expect(pickup).toHaveAttribute("min", addDays(today, 2));
  await expect(pickup).toHaveAttribute("max", addDays(today, 62));
  await expect(dialog.getByLabel("Delivery date")).toHaveAttribute("min", today);
  await pickup.fill(addDays(today, 1));
  await expect(dialog).toContainText("Pickup date must be at least tomorrow.");
  await pickup.fill(pickupDate);
  await dialog.getByLabel("Delivery date").fill(addDays(today, 7));
  await expect(dialog).toContainText("Fully booked. Choose another date.");
  await expect(dialog.getByRole("button", { name: "Reschedule" })).toBeDisabled();
  remaining = 3;
  await dialog.getByLabel("Delivery date").fill(addDays(today, 9));
  await dialog.getByRole("button", { name: "Reschedule" }).click();
  // A refusal the member can act on stays in the dialog.
  await expect(dialog.getByRole("alert")).toHaveText("Selected delivery date is at capacity");
  await expect(dialog).toBeVisible();
  await reschedules.toHaveCount(1);
});

test("a fresh read that locks the leg stops the change and says why", async ({ page, api }) => {
  let current: OrderDetail = withLocks(open, open);
  const reschedules = expectRequests(page, "PATCH", reschedulePath);
  const contacts = expectRequests(page, "PATCH", contactsPath);
  api.set({ [detailPath]: () => ({ json: current }) });
  await page.goto("/member/bookings/edit-order");
  await page.getByRole("button", { name: "Reschedule", exact: true }).click();
  let dialog = page.getByRole("dialog", { name: "Reschedule" });
  await dialog.getByLabel("Pickup date").fill(addDays(today, 4));
  current = withLocks(batched, open);
  await dialog.getByRole("button", { name: "Reschedule" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "A rider is already scheduled for this pickup, so it can't be changed.",
  );
  expect(reschedules.count).toBe(0);

  await page.getByRole("button", { name: "Edit contact details", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Edit contact details" });
  await dialog.getByRole("group", { name: "Delivery" }).getByLabel("Name").fill("Rosa Reyes");
  current = withLocks(batched, batched);
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("main").getByRole("alert")).toHaveText(
    "A rider is already scheduled for this delivery, so it can't be changed.",
  );
  await expect(page.getByRole("button", { name: "Edit contact details" })).toHaveCount(0);
  expect(contacts.count).toBe(0);
});

test("contacts sends only the changed fields and checks them like the backend", async ({
  page,
  api,
}) => {
  let current: OrderDetail = { ...original };
  const contacts = expectRequests(page, "PATCH", contactsPath);
  api.set({
    [detailPath]: () => ({ json: current }),
    [`PATCH ${contactsPath}`]: ({ body }) => {
      const sent = body as Record<string, string>;
      current = {
        ...current,
        recipientName: sent.deliveryContactName ?? current.recipientName,
        recipientContact: sent.deliveryContactNumber ?? current.recipientContact,
        pickupStop: {
          contactName: sent.pickupContactName ?? current.pickupStop?.contactName,
          contactNumber: sent.pickupContactNumber ?? current.pickupStop?.contactNumber,
        },
        deliveryStop: {
          contactName: sent.deliveryContactName ?? current.deliveryStop?.contactName,
          contactNumber: sent.deliveryContactNumber ?? current.deliveryStop?.contactNumber,
        },
      };
      return { json: current };
    },
  });
  await page.goto("/member/bookings/edit-order");
  await page.getByRole("button", { name: "Edit contact details", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit contact details" });
  const pickupGroup = dialog.getByRole("group", { name: "Pickup" });
  const deliveryGroup = dialog.getByRole("group", { name: "Delivery" });
  await expect(pickupGroup.getByLabel("Name")).toHaveValue("Juan Dela Cruz");
  await expect(deliveryGroup.getByLabel("Mobile number")).toHaveValue("09171112222");
  const save = dialog.getByRole("button", { name: "Save changes" });
  await expect(save).toBeDisabled();
  await pickupGroup.getByLabel("Mobile number").fill("12345");
  await deliveryGroup.getByLabel("Name").fill("R");
  await save.click();
  await expect(pickupGroup).toContainText("Enter an 11-digit mobile number starting with 09.");
  await expect(deliveryGroup).toContainText("Use at least 2 letters.");
  await expect(pickupGroup.getByLabel("Mobile number")).toBeFocused();
  expect(contacts.count).toBe(0);
  await pickupGroup.getByLabel("Mobile number").fill("0917 555 6666");
  await deliveryGroup.getByLabel("Name").fill("Maria Santos");
  await save.click();
  await contacts.toHaveBodies([{ pickupContactNumber: "09175556666" }]);
  await expect(
    page.getByRole("status").filter({ hasText: "Contact details updated." }),
  ).toBeVisible();
  await expect(page.getByRole("complementary")).toContainText("0917 555 6666");
});

test("contacts shows the backend's refusal inside the dialog", async ({ page, api }) => {
  const contacts = expectRequests(page, "PATCH", contactsPath);
  api.set({
    [detailPath]: { json: original },
    [`PATCH ${contactsPath}`]: { status: 400, json: { message: "Delivery contact is locked" } },
  });
  await page.goto("/member/bookings/edit-order");
  await page.getByRole("button", { name: "Edit contact details", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Edit contact details" });
  await dialog.getByRole("group", { name: "Delivery" }).getByLabel("Name").fill("Rosa Reyes");
  await dialog.getByRole("button", { name: "Save changes" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Delivery contact is locked");
  await expect(dialog).toBeVisible();
  await contacts.toHaveBodies([{ deliveryContactName: "Rosa Reyes" }]);
});

test("the reference is shown large with a copy button", async ({ page, api }) => {
  // A stand-in clipboard, so the copy is checked the same way in every browser.
  await page.addInitScript(() => {
    const copied: string[] = [];
    Object.defineProperty(window, "copiedText", { value: copied });
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: async (text: string) => void copied.push(text) },
    });
  });
  api.set({ [detailPath]: { json: original } });
  await page.goto("/member/bookings/edit-order");
  await expect(page.locator(".reference-code-value")).toHaveText("RE-20991115-0042");
  await page.getByRole("button", { name: "Copy reference" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Reference copied" })).toBeVisible();
  expect(
    await page.evaluate(() => (window as unknown as { copiedText: string[] }).copiedText),
  ).toEqual(["RE-20991115-0042"]);
});
