import { describe, expect, it } from "vitest";
import { describeParcel, estimatedArrival } from "@/lib/api/order-rules";
import { scheduledBookingInput } from "@/lib/api/shipping";
import { emptyParcel, parcelPayload, type BookingDraft } from "@/features/bookings/booking-draft";

const draft = (parcel: Partial<BookingDraft>): BookingDraft => ({
  recipientName: "Test Recipient",
  recipientContact: "09123456789",
  itemDescription: "Parcel",
  pickupDate: "2099-05-05",
  deliveryDate: "2099-05-06",
  timeWindow: "",
  cod: false,
  itemAmount: "",
  ...emptyParcel,
  ...parcel,
});

const booking = {
  pickupAddress: "456 Taft Ave, Ermita, Manila",
  pickupLat: 14.5672,
  pickupLng: 120.9942,
  dropoffAddress: "789 EDSA, Quezon City",
  dropoffLat: 14.6349,
  dropoffLng: 121.0432,
  recipientName: "Maria Santos",
  recipientContact: "09181234567",
  preferredPickupDate: "2099-05-05",
  preferredDeliveryDate: "2099-05-05",
  itemDescription: "Documents",
  paymentOnDelivery: false,
  codAmount: 0,
};

describe("parcel details", () => {
  it("sends nothing when no parcel details are given", () => {
    expect(parcelPayload(draft({}))).toEqual({});
  });

  it("sends declared measurements and ticked flags only", () => {
    expect(
      parcelPayload(
        draft({ lengthCm: "30", widthCm: "20", heightCm: "15", weightKg: " 2.5 ", fragile: true }),
      ),
    ).toEqual({
      itemLengthCm: 30,
      itemWidthCm: 20,
      itemHeightCm: 15,
      itemWeightKg: 2.5,
      isFragile: true,
    });
  });

  it("names the field when a measurement is not a number", () => {
    expect(() => parcelPayload(draft({ weightKg: "two" }))).toThrow("Weight must be a number.");
  });

  it.each([
    [{ itemLengthCm: 30 }, false],
    [{ itemLengthCm: 30, itemWidthCm: 20, itemHeightCm: 15 }, true],
    [{ itemLengthCm: 0, itemWidthCm: 20, itemHeightCm: 15 }, false],
    [{ itemLengthCm: 301, itemWidthCm: 20, itemHeightCm: 15 }, false],
    [{ itemWeightKg: 101 }, false],
    [{ handlingNotes: "x".repeat(301) }, false],
    [{ isFragile: true, keepUpright: true, handlingNotes: "Glass inside" }, true],
  ])("follows the backend's item-handling rules for %j", (parcel, valid) => {
    expect(scheduledBookingInput.safeParse({ ...booking, ...parcel }).success).toBe(valid);
  });

  it("describes declared details the same way on review and on the order", () => {
    expect(
      describeParcel({
        itemLengthCm: 30,
        itemWidthCm: 20,
        itemHeightCm: 15.5,
        itemWeightKg: 2.5,
        isFragile: true,
        isPerishable: true,
        keepUpright: false,
        handlingNotes: " Glass inside ",
      }),
    ).toEqual({
      sizeAndWeight: "30 × 20 × 15.5 cm · 2.5 kg",
      handling: ["Fragile", "Perishable"],
      notes: "Glass inside",
      declared: true,
    });
    expect(describeParcel({}).declared).toBe(false);
  });
});

describe("delivery estimate", () => {
  it("counts the minutes from when the estimate was calculated, in Philippine time", () => {
    const arrival = estimatedArrival(
      { estimatedDeliveryMinutes: 45, etaComputedAt: "2026-10-13T06:00:00Z" },
      Date.parse("2026-10-13T06:10:00Z"),
    );
    expect(arrival).toEqual({ time: "2:45 PM", passed: false });
  });

  it("says when the expected time has passed", () => {
    expect(
      estimatedArrival(
        { estimatedDeliveryMinutes: 45, etaComputedAt: "2026-10-13T06:00:00Z" },
        Date.parse("2026-10-13T07:00:00Z"),
      )?.passed,
    ).toBe(true);
  });

  it("has no arrival time without a calculation time", () => {
    expect(estimatedArrival({ estimatedDeliveryMinutes: 45, etaComputedAt: null })).toBeUndefined();
  });
});
