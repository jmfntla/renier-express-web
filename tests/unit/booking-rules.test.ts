// Mobile's booking rules as the one-page form applies them.
import { describe, expect, it } from "vitest";
import {
  cutoffLabel,
  defaultPickup,
  initialDates,
  latestPickup,
  matchingSaved,
  settingsChange,
  validateDraft,
  withPickupDate,
} from "@/features/booking/booking-rules";
import { emptyParcel, type BookingDraft } from "@/features/bookings/booking-draft";
import { address, settings as settingsOf } from "../browser/support/factories";

const settings = settingsOf();
const draft: BookingDraft = {
  pickup: { formattedAddress: "Pickup street", latitude: 14.55, longitude: 121.02 },
  dropoff: { formattedAddress: "Delivery street", latitude: 14.553, longitude: 121.022 },
  recipientName: "Maria Santos",
  recipientContact: "09171234567",
  itemDescription: "Documents",
  pickupDate: "2030-10-01",
  deliveryDate: "2030-10-02",
  timeWindow: "morning",
  cod: false,
  itemAmount: "",
  ...emptyParcel,
};

describe("booking rules", () => {
  it("preselects the saved pickup whose label says home or default, otherwise the oldest", () => {
    const office = address({ id: "a", label: "Office" });
    const home = address({ id: "b", label: "My Home" });
    const recipient = address({ id: "c", label: "Home", addressType: "recipient" });
    expect(defaultPickup([office, home, recipient])?.id).toBe("b");
    expect(defaultPickup([office, recipient])?.id).toBe("a");
    expect(defaultPickup([recipient])).toBeUndefined();
  });
  it("starts dates from the settings and moves delivery with a later pickup", () => {
    expect(initialDates(settings, "2026-10-20")).toEqual({
      pickupDate: "2030-10-01",
      deliveryDate: "2030-10-02",
    });
    expect(initialDates(undefined, "2026-10-20").pickupDate).toBe("2026-10-21");
    expect(withPickupDate(draft, "2030-10-05").deliveryDate).toBe("2030-10-06");
    expect(
      withPickupDate({ ...draft, deliveryDate: "2030-10-09" }, "2030-10-05").deliveryDate,
    ).toBe("2030-10-09");
    expect(latestPickup(settings, "2026-10-20")).toBe("2030-12-30");
  });
  it("finds a saved address for the same place on the same leg only", () => {
    const saved = [
      address({ id: "r", addressType: "recipient", latitude: 14.553, longitude: 121.022 }),
    ];
    expect(matchingSaved(saved, draft.dropoff, "delivery")?.id).toBe("r");
    expect(matchingSaved(saved, draft.dropoff, "pickup")).toBeUndefined();
  });
  it("accepts a complete draft and names each problem at its field", () => {
    expect(validateDraft(draft, "scheduled", settings, {}, "2026-10-20")).toEqual({});
    const errors = validateDraft(
      {
        ...draft,
        dropoff: undefined,
        recipientName: "",
        recipientContact: "0917",
        itemDescription: "",
        cod: true,
        itemAmount: "12.345",
        lengthCm: "10",
        pickupDate: "2030-09-30",
      },
      "scheduled",
      settings,
      { pickup: { save: true, label: "" } },
      "2026-10-20",
    );
    expect(Object.keys(errors).sort()).toEqual(
      [
        "dropoff",
        "itemAmount",
        "itemDescription",
        "parcel",
        "pickupDate",
        "pickupLabel",
        "recipientContact",
        "recipientName",
      ].sort(),
    );
    expect(errors.pickupDate).toBe("Choose Tue, Oct 1, 2030 or later.");
  });
  it("refuses places outside the delivery area and the same place twice", () => {
    const far = { formattedAddress: "Far away", latitude: 16, longitude: 121 };
    expect(validateDraft({ ...draft, dropoff: far }, "scheduled", settings, {}).dropoff).toMatch(
      /We don't deliver here yet/,
    );
    expect(
      validateDraft({ ...draft, dropoff: { ...draft.pickup! } }, "scheduled", settings, {}).dropoff,
    ).toMatch(/must be different/);
  });
  it("checks same-day delivery from today, not from a pickup date", () => {
    const errors = validateDraft(
      { ...draft, pickupDate: "", deliveryDate: "2026-10-19" },
      "intraday",
      settings,
      {},
      "2026-10-20",
    );
    expect(errors).toEqual({ deliveryDate: "Choose today or later." });
  });
  it("checks each parcel limit, the item amount, dates and address labels", () => {
    const check = (changes: Partial<BookingDraft>, saves = {}) =>
      validateDraft({ ...draft, ...changes }, "scheduled", settings, saves, "2026-10-20");
    expect(check({ weightKg: "heavy" }).parcel).toBe("Use numbers for the size and weight.");
    expect(check({ lengthCm: "400", widthCm: "10", heightCm: "10" }).parcel).toBe(
      "Each side must be more than 0 and at most 300 cm.",
    );
    expect(check({ weightKg: "150" }).parcel).toBe(
      "Weight must be more than 0 and at most 100 kg.",
    );
    expect(check({ handlingNotes: "x".repeat(301) }).parcel).toBe(
      "Use 300 characters or fewer for handling notes.",
    );
    expect(check({ cod: true, itemAmount: "2000000" }).itemAmount).toBe(
      "Item amount cannot exceed 1,000,000.",
    );
    expect(check({ pickupDate: "" }).pickupDate).toBe("Choose a pickup date.");
    expect(check({ pickupDate: "2031-06-01", deliveryDate: "2031-06-02" }).pickupDate).toBe(
      "Choose a date up to Mon, Dec 30, 2030.",
    );
    expect(check({ deliveryDate: "" }).deliveryDate).toBe("Choose a delivery date.");
    expect(check({ deliveryDate: "2030-09-30" }).deliveryDate).toBe(
      "Delivery can't be before pickup.",
    );
    expect(check({}, { recipient: { save: true, label: "x".repeat(41) } }).recipientLabel).toBe(
      "Use 40 characters or fewer.",
    );
    expect(
      check({}, { recipient: { save: true, label: "Office", notes: "x".repeat(301) } })
        .recipientNotes,
    ).toBeTruthy();
    expect(validateDraft({ ...draft, pickup: undefined }, "scheduled", undefined, {}).pickup).toBe(
      "Choose the pickup address.",
    );
  });
  it("says what changed in the settings and formats the cutoff", () => {
    expect(settingsChange(settings, { ...settings, deliveryFeePhp: 150 })).toBe(
      "The delivery fee changed.",
    );
    expect(settingsChange(settings, settings)).toBeUndefined();
    expect(settingsChange(settings, { ...settings, cutoffTime: "18:00" })).toBe(
      "The daily booking cutoff changed.",
    );
    expect(settingsChange(settings, { ...settings, coverageAreas: [] })).toBe(
      "The delivery area changed. Check both addresses.",
    );
    expect(
      settingsChange(settings, { ...settings, earliestBookablePickupDate: "2030-10-03" }),
    ).toBe("The earliest pickup is now Thu, Oct 3, 2030.");
    expect(cutoffLabel("20:00")).toBe("8:00 PM");
    expect(cutoffLabel("09:30")).toBe("9:30 AM");
  });
});
