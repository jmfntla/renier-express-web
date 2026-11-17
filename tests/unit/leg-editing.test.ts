// Per-leg reschedule and contact edits (renier-express 40835ad, 0533752).
import { describe, expect, it } from "vitest";
import {
  canEditBooking,
  contactChanges,
  contactValues,
  lockedMessage,
  rescheduleLimits,
  reschedulePayload,
  rescheduleProblems,
} from "@/features/order-detail/leg-editing";
import type { LegEditability } from "@/lib/api/bookings";
import { orderDetailOf } from "../browser/support/factories";

const open: LegEditability = { locked: false, reason: null };
const batched: LegEditability = { locked: true, reason: "batched" };
const completed: LegEditability = { locked: true, reason: "completed" };
const closed: LegEditability = { locked: true, reason: "closed" };
const TODAY = "2099-03-10";
const order = (
  editability: { pickup: LegEditability; delivery: LegEditability } = {
    pickup: open,
    delivery: open,
  },
) =>
  orderDetailOf({
    currentStatus: "confirmed",
    preferredPickupDate: "2099-03-12",
    preferredDeliveryDate: "2099-03-13",
    editability,
  });

describe("lock reasons", () => {
  it("uses the app's words for batched and completed, and none for closed", () => {
    expect(lockedMessage(batched, "pickup")).toBe(
      "A rider is already scheduled for this pickup, so it can't be changed.",
    );
    expect(lockedMessage(completed, "delivery")).toBe("This delivery is already done.");
    expect(lockedMessage(closed, "pickup")).toBeUndefined();
    expect(lockedMessage(open, "pickup")).toBeUndefined();
  });
  it("offers editing while either leg is open, and treats a missing editability as locked", () => {
    expect(canEditBooking(order({ pickup: completed, delivery: open }))).toBe(true);
    expect(canEditBooking(order({ pickup: batched, delivery: batched }))).toBe(false);
    expect(canEditBooking(orderDetailOf({ editability: undefined }))).toBe(false);
  });
});

describe("reschedule", () => {
  it("limits pickup from the earliest bookable date and delivery from today, 60 days ahead", () => {
    expect(rescheduleLimits("2099-03-12", "pickup", TODAY)).toEqual({
      earliest: "2099-03-11",
      latest: "2099-05-10",
    });
    expect(rescheduleLimits("2099-03-12", "pickup", TODAY, "2099-03-12").earliest).toBe(
      "2099-03-12",
    );
    expect(rescheduleLimits("2099-03-13", "delivery", TODAY)).toEqual({
      earliest: TODAY,
      latest: "2099-05-09",
    });
    expect(rescheduleLimits("2099-12-01", "delivery", TODAY).latest).toBe("2099-12-01");
  });
  it("sends only the legs that changed, as pickupDate and/or deliveryDate", () => {
    const both = order();
    expect(
      reschedulePayload(both, { pickupDate: "2099-03-15", deliveryDate: "2099-03-13" }),
    ).toEqual({ pickupDate: "2099-03-15" });
    expect(
      reschedulePayload(both, { pickupDate: "2099-03-12", deliveryDate: "2099-03-16" }),
    ).toEqual({ deliveryDate: "2099-03-16" });
    expect(
      reschedulePayload(both, { pickupDate: "2099-03-15", deliveryDate: "2099-03-16" }),
    ).toEqual({ pickupDate: "2099-03-15", deliveryDate: "2099-03-16" });
    const pickupLocked = order({ pickup: batched, delivery: open });
    expect(
      reschedulePayload(pickupLocked, { pickupDate: "2099-03-15", deliveryDate: "2099-03-16" }),
    ).toEqual({ deliveryDate: "2099-03-16" });
  });
  it("checks only changed dates, in the backend's terms", () => {
    const both = order();
    const dates = (pickupDate: string, deliveryDate: string) => ({ pickupDate, deliveryDate });
    expect(rescheduleProblems(both, dates("2099-03-12", "2099-03-13"), TODAY)).toEqual({});
    expect(rescheduleProblems(both, dates(TODAY, "2099-03-13"), TODAY).pickup).toBe(
      "Pickup date must be at least tomorrow.",
    );
    expect(
      rescheduleProblems(both, dates("2099-03-11", "2099-03-13"), TODAY, {
        earliestBookablePickupDate: "2099-03-12",
        cutoffTime: "20:00",
        isPastCutoff: true,
      }).pickup,
    ).toBe(
      "Bookings placed after the daily 20:00 cutoff start on Thu, Mar 12, 2099. Choose a later pickup date.",
    );
    expect(rescheduleProblems(both, dates("2099-03-12", "2099-03-09"), TODAY).delivery).toBe(
      "The delivery date can't be in the past.",
    );
    expect(rescheduleProblems(both, dates("2099-03-12", "2099-06-01"), TODAY).delivery).toBe(
      "Choose a date up to Sat, May 9, 2099.",
    );
    expect(rescheduleProblems(both, dates("2099-03-14", "2099-03-13"), TODAY).order).toBe(
      "Delivery must be on or after the pickup date.",
    );
  });
});

describe("contacts", () => {
  it("prefills from the stops, else the sender and recipient", () => {
    expect(
      contactValues(
        orderDetailOf({
          orderedByName: "Member Name",
          orderedByContact: "09170000001",
          recipientName: "Rita Recipient",
          recipientContact: "09170000002",
        }),
      ),
    ).toEqual({
      pickupContactName: "Member Name",
      pickupContactNumber: "09170000001",
      deliveryContactName: "Rita Recipient",
      deliveryContactNumber: "09170000002",
    });
    expect(
      contactValues(
        orderDetailOf({
          pickupStop: { contactName: "Stop Sender", contactNumber: "09170000003" },
          deliveryStop: { contactName: "Stop Recipient", contactNumber: "09170000004" },
        }),
      ).pickupContactName,
    ).toBe("Stop Sender");
  });
  it("sends only changed fields of open legs, normalised, and checks only those", () => {
    const detail = order({ pickup: completed, delivery: open });
    const original = contactValues(detail);
    expect(
      contactChanges(detail, {
        ...original,
        pickupContactName: "Ignored Because Locked",
        deliveryContactNumber: "0917 123 4567",
      }),
    ).toEqual({ body: { deliveryContactNumber: "09171234567" }, errors: {} });
    expect(
      contactChanges(detail, {
        ...original,
        deliveryContactName: "x",
        deliveryContactNumber: "123",
      }).errors,
    ).toEqual({
      deliveryContactName: "Use at least 2 letters.",
      deliveryContactNumber: "Enter an 11-digit mobile number starting with 09.",
    });
    expect(contactChanges(detail, original)).toEqual({ body: {}, errors: {} });
  });
});
