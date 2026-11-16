// Mobile's booking rules as the booking steps apply them.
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

const settings = settingsOf({ earliestBookablePickupDate: "2030-10-01" });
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
  lengthCm: "30",
  widthCm: "20",
  heightCm: "15",
  weight: "1.5",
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
    expect(initialDates(settings, "2030-10-01")).toEqual({
      pickupDate: "2030-10-01",
      deliveryDate: "2030-10-02",
    });
    expect(initialDates(undefined, "2030-10-01").pickupDate).toBe("2030-10-02");
    expect(withPickupDate(draft, "2030-10-05").deliveryDate).toBe("2030-10-06");
    expect(
      withPickupDate({ ...draft, deliveryDate: "2030-10-09" }, "2030-10-05").deliveryDate,
    ).toBe("2030-10-09");
    expect(latestPickup(settings, "2030-10-01")).toBe("2030-12-30");
  });
  it("finds a saved address for the same place on the same leg only", () => {
    const saved = [
      address({ id: "r", addressType: "recipient", latitude: 14.553, longitude: 121.022 }),
    ];
    expect(matchingSaved(saved, draft.dropoff, "delivery")?.id).toBe("r");
    expect(matchingSaved(saved, draft.dropoff, "pickup")).toBeUndefined();
  });
  it("accepts a complete draft and names each problem at its field", () => {
    expect(validateDraft(draft, "scheduled", settings, {}, "2030-10-01")).toEqual({});
    const errors = validateDraft(
      {
        ...draft,
        dropoff: undefined,
        recipientName: "",
        recipientContact: "0917",
        itemDescription: "",
        cod: true,
        itemAmount: "12.345",
        lengthCm: "",
        pickupDate: "2030-09-30",
      },
      "scheduled",
      settings,
      { pickup: { save: true, label: "" } },
      "2030-10-01",
    );
    expect(Object.keys(errors).sort()).toEqual(
      [
        "dropoff",
        "itemAmount",
        "itemDescription",
        "lengthCm",
        "pickupDate",
        "pickupLabel",
        "recipientContact",
        "recipientName",
      ].sort(),
    );
    expect(errors.pickupDate).toBe("Choose Tue, Oct 1, 2030 or later.");
    expect(errors.lengthCm).toBe("Length is required.");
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
      "2030-10-01",
    );
    expect(errors).toEqual({ deliveryDate: "Choose today or later." });
  });
  it("checks each parcel limit, the item amount, dates and address labels", () => {
    const check = (changes: Partial<BookingDraft>, saves = {}) =>
      validateDraft({ ...draft, ...changes }, "scheduled", settings, saves, "2030-10-01");
    expect(check({ handlingNotes: "x".repeat(301) }).handlingNotes).toBe(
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

describe("parcel measurements", () => {
  const errorsFor = (changes: Partial<BookingDraft>) =>
    validateDraft({ ...draft, ...changes }, "scheduled", settings, {}, "2030-10-01");

  it("requires all four, each with its own message", () => {
    const errors = errorsFor({ lengthCm: "", widthCm: " ", heightCm: "", weight: "" });
    expect(errors).toEqual({
      lengthCm: "Length is required.",
      widthCm: "Width is required.",
      heightCm: "Height is required.",
      weightKg: "Weight is required.",
    });
  });

  it("accepts the limits: 100 cm a side and 2 kg", () => {
    expect(errorsFor({ lengthCm: "100", widthCm: "100", heightCm: "100", weight: "2" })).toEqual(
      {},
    );
    expect(errorsFor({ lengthCm: "0.1", widthCm: "0.1", heightCm: "0.1", weight: "0.01" })).toEqual(
      {},
    );
  });

  it("refuses values over or under the limits with the backend's wording", () => {
    expect(errorsFor({ lengthCm: "100.01" }).lengthCm).toBe(
      "Length is 100.01 cm. The maximum is 100 cm.",
    );
    expect(errorsFor({ widthCm: "101" }).widthCm).toBe("Width is 101 cm. The maximum is 100 cm.");
    expect(errorsFor({ heightCm: "300" }).heightCm).toBe(
      "Height is 300 cm. The maximum is 100 cm.",
    );
    expect(errorsFor({ weight: "2.01" }).weightKg).toBe("Weight is 2.01 kg. The maximum is 2 kg.");
    expect(errorsFor({ lengthCm: "0" }).lengthCm).toBe("Length must be at least 0.1 cm.");
    expect(errorsFor({ weight: "0" }).weightKg).toBe("Weight must be at least 0.01 kg.");
  });

  it("refuses text and more decimal places than the backend allows", () => {
    expect(errorsFor({ weight: "heavy" }).weightKg).toBe(
      "Weight must be a number with at most 3 decimal places.",
    );
    expect(errorsFor({ heightCm: "10.125" }).heightCm).toBe(
      "Height must be a number with at most 2 decimal places.",
    );
    expect(errorsFor({ weight: "1.25" })).toEqual({});
  });
});

it.each([
  ["lengthCm", " 130.00 ", "Length is 130 cm. The maximum is 100 cm."],
  ["widthCm", "130", "Width is 130 cm. The maximum is 100 cm."],
  ["heightCm", "130", "Height is 130 cm. The maximum is 100 cm."],
  ["weight", "2.50", "Weight is 2.5 kg. The maximum is 2 kg."],
] as const)("normalizes %s in the entered-value error", (key, value, message) => {
  const errors = validateDraft({ ...draft, [key]: value }, "scheduled", settings, {}, "2030-10-01");
  expect(errors[key === "weight" ? "weightKg" : key]).toBe(message);
});

it.each(["scheduled", "intraday"] as const)("caps %s delivery at today plus 90 days", (service) => {
  expect(
    validateDraft(
      { ...draft, pickupDate: "2030-12-30", deliveryDate: "2030-12-30" },
      service,
      settings,
      {},
      "2030-10-01",
    ),
  ).toEqual({});
  expect(
    validateDraft({ ...draft, deliveryDate: "2030-12-31" }, service, settings, {}, "2030-10-01")
      .deliveryDate,
  ).toBe("Choose a date up to Mon, Dec 30, 2030.");
  expect(
    latestPickup({ ...settings, earliestBookablePickupDate: "2030-10-03" }, "2030-10-01"),
  ).toBe("2030-12-30");
});
