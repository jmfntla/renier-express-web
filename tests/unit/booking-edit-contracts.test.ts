import { describe, expect, it } from "vitest";
import { acceptTermsInput, deletionRequestInput } from "@/lib/api/account-lifecycle";
import { orderDetail } from "@/lib/api/bookings";
import { contactsInput, rescheduleInput } from "@/lib/api/order-actions";

// renier-express RescheduleBookingDto and booking.service.ts rescheduleCore.
describe("reschedule input", () => {
  it.each([
    [{ newDate: "2026-11-20" }, true],
    [{ pickupDate: "2026-11-19" }, true],
    [{ deliveryDate: "2026-11-20" }, true],
    [{ pickupDate: "2026-11-19", deliveryDate: "2026-11-20" }, true],
    [{}, false],
    [{ newDate: "2026-11-20", pickupDate: "2026-11-19" }, false],
    [{ deliveryDate: "20-11-2026" }, false],
    [{ deliveryDate: "2026-11-20", extra: true }, false],
  ])("%j is valid: %s", (input, valid) => {
    expect(rescheduleInput.safeParse(input).success).toBe(valid);
  });
});

// UpdateBookingContactsDto.
describe("contacts input", () => {
  it.each([
    [{ pickupContactName: "Maria Santos" }, true],
    [{ deliveryContactNumber: "09181234567" }, true],
    [{}, false],
    [{ deliveryContactNumber: "0918123456" }, false],
    [{ pickupContactName: "M" }, false],
  ])("%j is valid: %s", (input, valid) => {
    expect(contactsInput.safeParse(input).success).toBe(valid);
  });

  it("sends +63 numbers as 09XXXXXXXXX", () => {
    expect(contactsInput.parse({ deliveryContactNumber: "+63 918 123 4567" })).toEqual({
      deliveryContactNumber: "09181234567",
    });
  });
});

describe("account lifecycle inputs", () => {
  it("needs the current password to request deletion", () => {
    expect(deletionRequestInput.safeParse({ reason: "Moving away" }).success).toBe(false);
    expect(deletionRequestInput.safeParse({ currentPassword: "x" }).success).toBe(true);
    expect(
      deletionRequestInput.safeParse({ currentPassword: "x", reason: "r".repeat(501) }).success,
    ).toBe(false);
  });

  it("sends only the terms version", () => {
    expect(acceptTermsInput.safeParse({ version: "2026-11-11" }).success).toBe(true);
    expect(acceptTermsInput.safeParse({ version: "2026-11-11", ok: true }).success).toBe(false);
  });
});

// booking-edit-rules.ts getLegEditability on GET /bookings/:id.
describe("order detail edit locks", () => {
  const base = {
    id: "o1",
    referenceCode: "RE-ABC123",
    currentStatus: "batched",
    recipientName: "Ana",
    pickupAddress: "A street",
    dropoffAddress: "B street",
    preferredPickupDate: "2026-11-19",
    preferredDeliveryDate: "2026-11-20",
    createdAt: "2026-11-15T00:00:00.000Z",
    recipientContact: "09181234567",
    itemDescription: "Docs",
    history: [],
  };

  it("reads per-leg locks and stop contacts", () => {
    const parsed = orderDetail.parse({
      ...base,
      editability: {
        pickup: { locked: true, reason: "batched" },
        delivery: { locked: false, reason: null },
      },
      pickupStop: { contactName: "Juan", contactNumber: "09171234567", id: "s1" },
    });
    expect(parsed.editability?.pickup).toEqual({ locked: true, reason: "batched" });
    expect(parsed.pickupStop).toEqual({ contactName: "Juan", contactNumber: "09171234567" });
  });

  it("still reads a booking without locks", () => {
    expect(orderDetail.parse(base).editability).toBeUndefined();
  });
});
