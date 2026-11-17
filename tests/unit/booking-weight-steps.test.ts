// The app's weight entry in kilograms or grams (renier-express e11e8a1) and its
// four booking steps (create_booking_screen.dart).
import { describe, expect, it } from "vitest";
import {
  convertWeightText,
  emptyParcel,
  parcelPayload,
  weightKgFrom,
  weightLabel,
  type BookingDraft,
} from "@/features/bookings/booking-draft";
import { duplicateLabel, validateDraft, weightError } from "@/features/booking/booking-rules";
import {
  BOOKING_STEPS,
  firstStepWithErrors,
  shownStepErrors,
  stepErrors,
} from "@/features/booking/booking-steps";
import { address, settings as settingsOf } from "../browser/support/factories";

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

describe("weight in kg or g", () => {
  it("sends kilograms with at most 3 decimals, whatever the unit", () => {
    expect(weightKgFrom("1.5", "kg")).toBe(1.5);
    expect(weightKgFrom("125", "g")).toBe(0.125);
    expect(weightKgFrom("10", "g")).toBe(0.01);
    expect(weightKgFrom("2000", "g")).toBe(2);
    expect(weightKgFrom("1", "g")).toBe(0.001);
    expect(weightKgFrom("  ", "g")).toBeUndefined();
    expect(weightKgFrom("heavy", "kg")).toBeNaN();
    expect(parcelPayload({ ...draft, weight: "850", weightUnit: "g" }).itemWeightKg).toBe(0.85);
    expect(parcelPayload({ ...draft, weight: "0.125", weightUnit: "kg" }).itemWeightKg).toBe(0.125);
  });

  it("converts what is typed when the unit changes, and clears what cannot convert", () => {
    expect(convertWeightText("1.5", "kg", "g")).toBe("1500");
    expect(convertWeightText("0.125", "kg", "g")).toBe("125");
    expect(convertWeightText("850", "g", "kg")).toBe("0.85");
    expect(convertWeightText("2000", "g", "kg")).toBe("2");
    expect(convertWeightText("12.5", "g", "kg")).toBe("");
    expect(convertWeightText("1.2345", "kg", "g")).toBe("");
    expect(convertWeightText("abc", "kg", "g")).toBe("");
    expect(convertWeightText("", "kg", "g")).toBe("");
    expect(convertWeightText("1.5", "kg", "kg")).toBe("1.5");
  });

  it("checks grams with the app's messages and kilograms with the backend's", () => {
    const grams = (weight: string) => weightError({ weight, weightUnit: "g" });
    expect(grams("")).toBe("Weight is required.");
    expect(grams("abc")).toBe("Weight must be a number.");
    expect(grams("12.5")).toBe("Weight must be a whole number of grams.");
    expect(grams("9")).toBe("Weight must be at least 10 g.");
    expect(grams("2001")).toBe("Weight can be at most 2000 g.");
    expect(grams("10")).toBeUndefined();
    expect(grams("2000")).toBeUndefined();
    const kg = (weight: string) => weightError({ weight, weightUnit: "kg" });
    expect(kg("0.125")).toBeUndefined();
    expect(kg("0.009")).toBe("Weight must be at least 0.01 kg.");
    expect(kg("1.2345")).toBe("Weight must be a number with at most 3 decimal places.");
    expect(kg("2.01")).toBe("Weight is 2.01 kg. The maximum is 2 kg.");
    expect(
      validateDraft({ ...draft, weight: "9", weightUnit: "g" }, "scheduled", settingsOf(), {})
        .weightKg,
    ).toBe("Weight must be at least 10 g.");
  });

  it("shows the weight as entered, with its unit", () => {
    expect(weightLabel({ weight: "850", weightUnit: "g" })).toBe("850 g");
    expect(weightLabel({ weight: "0850", weightUnit: "g" })).toBe("850 g");
    expect(weightLabel({ weight: "1.5", weightUnit: "kg" })).toBe("1.5 kg");
    expect(weightLabel({ weight: " ", weightUnit: "kg" })).toBe("");
  });
});

describe("saved-address names", () => {
  it("refuses a name already used on the same side, ignoring case", () => {
    const home = address({ id: "a", label: "Home" });
    const grace = address({ id: "b", label: "Grace", addressType: "recipient" });
    expect(duplicateLabel([home], " HOME ")).toBe(
      "You already have an address called Home. Use a different name, such as Home, Malolos.",
    );
    expect(duplicateLabel([home], "Office")).toBeUndefined();
    const saves = {
      pickup: { save: true, label: "grace" },
      recipient: { save: true, label: "home" },
    };
    const errors = validateDraft(draft, "scheduled", settingsOf(), saves, "2030-09-30", [
      home,
      grace,
    ]);
    // Names are unique per side: a recipient may share a pickup's name.
    expect(errors.pickupLabel).toBeUndefined();
    expect(errors.recipientLabel).toBeUndefined();
  });
});

describe("booking steps", () => {
  it("are the app's four, and each field belongs to one", () => {
    expect(BOOKING_STEPS).toEqual(["Addresses", "Parcel", "Schedule", "Review"]);
    const errors = {
      deliveryDate: "Choose a delivery date.",
      weightKg: "Weight is required.",
      recipientName: "Enter the recipient's name.",
    };
    expect(stepErrors(errors, 1)).toEqual({ weightKg: "Weight is required." });
    expect(firstStepWithErrors(errors)).toBe(0);
    expect(firstStepWithErrors({ deliveryDate: "x" })).toBe(2);
    expect(firstStepWithErrors({})).toBeUndefined();
    expect(shownStepErrors(errors, new Set([1, 2]))).toEqual({
      deliveryDate: "Choose a delivery date.",
      weightKg: "Weight is required.",
    });
  });
});
