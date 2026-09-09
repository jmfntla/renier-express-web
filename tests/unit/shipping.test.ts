import { describe, expect, it } from "vitest";
import { addressInput, addressPayload, bookingCreated, dateOnly, moneyCentavos, savedAddress, scheduledBookingInput, withinCoverage, type ShippingSettings } from "@/lib/api/shipping";
import { prepareIntraday, prepareBooking, sameQuote, type BookingDraft } from "@/features/bookings/booking-draft";
const location = { formattedAddress: "Test address", latitude: 14.55, longitude: 121.02, placeId: "place-1" };
const settings: ShippingSettings = { deliveryFeePhp: 135.25, cutoffTime: "20:00", isPastCutoff: false, earliestBookablePickupDate: "2026-09-07", coverageAreas: [{ name: "Test area", latitude: 14.55, longitude: 121.02, radiusKm: 1 }] };
const draft: BookingDraft = { pickup: location, dropoff: location, recipientName: "Test Recipient", recipientContact: "09123456789", itemDescription: "Parcel", pickupDate: "2026-09-07", deliveryDate: "2026-09-08", timeWindow: "morning", cod: false, itemAmount: "" };
describe("shared shipping contracts", () => {
  it("normalizes legacy null address type and retains complete PATCH metadata", () => {
    const address = savedAddress.parse({ id: "address-1", ...location, label: "Home", addressType: null, personName: "Test Name", contactNumber: "09123456789", isDefault: true, notes: "Keep this note", createdAt: "2026-09-01", profileId: "private-owner" });
    const payload = addressPayload(address);
    expect(payload).toEqual({ ...location, label: "Home", addressType: "sender", personName: "Test Name", contactNumber: "09123456789", isDefault: true, notes: "Keep this note" });
    expect(address).not.toHaveProperty("profileId"); expect(payload).not.toHaveProperty("id");
  });
  it("rejects partial address patches, injected owners and impossible coordinates", () => {
    expect(addressInput.safeParse({ label: "Only label" }).success).toBe(false);
    expect(addressInput.safeParse({ ...location, label: "Home", isDefault: false, addressType: "sender", profileId: "other" }).success).toBe(false);
    expect(addressInput.safeParse({ ...location, latitude: 91, label: "Home", isDefault: false, addressType: "sender" }).success).toBe(false);
  });
  it("uses current circle coverage and never a built-in service zone", () => {
    expect(withinCoverage(location, settings.coverageAreas)).toBe(true);
    expect(withinCoverage({ ...location, latitude: 15 }, settings.coverageAreas)).toBe(false);
    expect(withinCoverage(location, [])).toBe(false);
  });
  it.each(["2026-02-29", "2026-13-01", "2026-04-31", "2026-09-07T00:00:00Z"])("rejects invalid/non-date-only %s", value => expect(dateOnly.safeParse(value).success).toBe(false));
  it("accepts leap dates and preserves PH date strings without browser timezone conversion", () => {
    expect(dateOnly.parse("2028-02-29")).toBe("2028-02-29");
    expect(prepareBooking(draft, settings).preferredPickupDate).toBe("2026-09-07");
  });
  it.each(["NaN", "Infinity", "1e3", "-1", "1.001", "", "1,000"])("rejects invalid money %s", value => expect(moneyCentavos(value)).toBeUndefined());
  it("calculates centavos and omits all unsupported booking fields", () => {
    expect(moneyCentavos("12.34")).toBe(1234);
    const body = prepareBooking({ ...draft, cod: true, itemAmount: "12.34" }, settings);
    expect(body.codAmount).toBe(12.34);
    for (const key of ["deliveryFeeAmount", "senderName", "senderContact", "remarks", "placeId", "recipientId"]) expect(body).not.toHaveProperty(key);
    expect(prepareBooking({ ...draft, itemAmount: "invalid but COD off" }, settings).codAmount).toBe(0);
  });
  it("blocks invalid COD, reversed dates, changed cutoff and changed coverage", () => {
    expect(() => prepareBooking({ ...draft, cod: true, itemAmount: "0" }, settings)).toThrow();
    expect(() => prepareBooking({ ...draft, deliveryDate: "2026-09-06" }, settings)).toThrow();
    expect(() => prepareBooking(draft, { ...settings, earliestBookablePickupDate: "2026-09-08" })).toThrow(/on or after/);
    expect(() => prepareBooking({ ...draft, pickup: { ...location, latitude: 15 } }, settings)).toThrow(/service area/);
  });
  it("detects quote and coverage changes for explicit re-review", () => {
    expect(sameQuote(settings, { ...settings })).toBe(true);
    expect(sameQuote(settings, { ...settings, deliveryFeePhp: 200 })).toBe(false);
    expect(sameQuote(settings, { ...settings, earliestBookablePickupDate: "2026-09-08" })).toBe(false);
    expect(sameQuote(settings, { ...settings, coverageAreas: [] })).toBe(false);
  });
  it("requires real creation reference and returned collection values", () => {
    expect(bookingCreated.safeParse({ id: "order-1", referenceCode: "REF-1", currentStatus: "confirmed" }).success).toBe(false);
    expect(scheduledBookingInput.safeParse({ ...prepareBooking(draft, settings), senderId: "other" }).success).toBe(false);
  });
});

describe("same-day payload", () => {
  it("uses intraday coordinates and omits scheduled fields even when they remain in the draft", () => {
    const body = prepareIntraday({ ...draft, cod: true, itemAmount: "250.25" }, settings);
    expect(body).toMatchObject({ pickupLatitude: location.latitude, dropoffLongitude: location.longitude, codAmount: 250.25 });
    expect(body).not.toHaveProperty("pickupLat"); expect(body).not.toHaveProperty("preferredPickupDate");
    expect(body).not.toHaveProperty("timeWindowPreference"); expect(body).not.toHaveProperty("deliveryFeeAmount");
  });
  it("validates COD and current coverage while ignoring the scheduled cutoff", () => {
    expect(prepareIntraday({ ...draft, pickupDate: "", deliveryDate: "" }, settings).codAmount).toBe(0);
    expect(() => prepareIntraday({ ...draft, cod: true, itemAmount: "0" }, settings)).toThrow("positive");
    expect(() => prepareIntraday({ ...draft, dropoff: { ...location, latitude: 0 } }, settings)).toThrow("service area");
  });
});
