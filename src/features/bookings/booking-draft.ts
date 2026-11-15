import {
  dateOnly,
  intradayBookingInput,
  locationSchema,
  moneyCentavos,
  scheduledBookingInput,
  withinCoverage,
  type LocationSelection,
  type ShippingSettings,
} from "@/lib/api/shipping";
import { personName, philippineMobile } from "@/lib/api/input-rules";
import { isSameLocation, SAME_ADDRESS_MESSAGE } from "@/lib/api/distinct-addresses";

export type BookingDraft = {
  pickup?: LocationSelection;
  dropoff?: LocationSelection;
  recipientName: string;
  recipientContact: string;
  itemDescription: string;
  pickupDate: string;
  deliveryDate: string;
  timeWindow: "" | "morning" | "afternoon" | "evening";
  cod: boolean;
  itemAmount: string;
  // Parcel details, as typed. The four measurements are required; the rest is optional.
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  /** The weight as typed, in weightUnit. The request always sends kilograms. */
  weight: string;
  weightUnit: WeightUnit;
  fragile: boolean;
  keepUpright: boolean;
  handlingNotes: string;
};

export const emptyParcel = {
  lengthCm: "",
  widthCm: "",
  heightCm: "",
  weight: "",
  weightUnit: "kg" as WeightUnit,
  fragile: false,
  keepUpright: false,
  handlingNotes: "",
};

/** The typed text as a number for the rules; blank stays undefined so it reads as missing. */
export function measurementValue(text: string) {
  const trimmed = text.trim();
  if (!trimmed) return undefined;
  return Number(trimmed);
}

/** The app's weight units (validators.dart WeightUnit): kilograms or whole grams. */
export type WeightUnit = "kg" | "g";

const KG_TEXT = /^\d*(\.\d{0,3})?$/;
const GRAM_TEXT = /^\d+$/;

/**
 * The typed weight in kilograms, rounded to 3 decimals so whole grams survive
 * (mobile weightKgFrom). Blank stays undefined and text becomes NaN, so the
 * booking rules refuse them with the backend's message.
 */
export function weightKgFrom(text: string, unit: WeightUnit) {
  const value = measurementValue(text);
  if (value === undefined || Number.isNaN(value)) return value;
  const kg = unit === "g" ? value / 1000 : value;
  return Number(kg.toFixed(3));
}

/** "1.5" kg reads "1500" in grams, and back; anything malformed is cleared (parcel_measurements.dart). */
export function convertWeightText(text: string, from: WeightUnit, to: WeightUnit) {
  if (from === to) return text;
  const trimmed = text.trim();
  const wellFormed = from === "g" ? GRAM_TEXT.test(trimmed) : KG_TEXT.test(trimmed);
  const kg = weightKgFrom(trimmed, from);
  if (!wellFormed || kg === undefined || Number.isNaN(kg)) return "";
  if (to === "g") return String(Math.round(kg * 1000));
  return kg.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
}

/** The weight as the member entered it, with its unit ("850 g", "1.5 kg"). */
export function weightLabel(draft: Pick<BookingDraft, "weight" | "weightUnit">) {
  const text = draft.weight.trim();
  if (!text) return "";
  const shown = draft.weightUnit === "g" && GRAM_TEXT.test(text) ? String(Number(text)) : text;
  return `${shown} ${draft.weightUnit}`;
}

/**
 * The parcel fields for the booking request. The four measurements are always
 * sent (blank becomes undefined and non-numbers NaN, so the booking schema
 * refuses them with the backend's message); flags are sent only when ticked.
 */
export function parcelPayload(draft: BookingDraft) {
  const handling = {
    isFragile: draft.fragile || undefined,
    keepUpright: draft.keepUpright || undefined,
    handlingNotes: draft.handlingNotes.trim() || undefined,
  };
  return {
    itemLengthCm: measurementValue(draft.lengthCm),
    itemWidthCm: measurementValue(draft.widthCm),
    itemHeightCm: measurementValue(draft.heightCm),
    itemWeightKg: weightKgFrom(draft.weight, draft.weightUnit),
    ...(Object.fromEntries(
      Object.entries(handling).filter(([, value]) => value !== undefined),
    ) as Partial<typeof handling>),
  };
}

export function contactError(draft: BookingDraft): string | undefined {
  if (
    !locationSchema.safeParse(draft.pickup).success ||
    !locationSchema.safeParse(draft.dropoff).success
  )
    return "Confirm both pickup and recipient locations.";
  if (isSameLocation(draft.pickup!, draft.dropoff!)) return SAME_ADDRESS_MESSAGE;
  if (!draft.recipientName.trim()) return "Enter the recipient's name.";
  const name = personName.safeParse(draft.recipientName);
  if (!name.success) return `Recipient name: ${name.error.issues[0].message}`;
  const contact = philippineMobile.safeParse(draft.recipientContact);
  if (!contact.success) return `Recipient mobile number: ${contact.error.issues[0].message}`;
}

// The first field-level message for an invalid booking, or undefined when the
// problem is not one the member can fix by editing a single field.
function fieldMessage(issues: { path: PropertyKey[]; message: string }[]) {
  const fields: Record<string, string> = {
    pickupAddress: "Pickup address",
    dropoffAddress: "Recipient address",
    itemDescription: "Item description",
    codAmount: "Item amount",
    itemLengthCm: "Length",
    itemWidthCm: "Width",
    itemHeightCm: "Height",
    itemWeightKg: "Weight",
    handlingNotes: "Handling notes",
  };
  const issue = issues.find((candidate) => String(candidate.path[0]) in fields);
  if (!issue) return undefined;
  const label = fields[String(issue.path[0])];
  // "Length is required." already names the field.
  if (issue.message.startsWith(label)) return issue.message;
  return `${label}: ${issue.message}`;
}
export function prepareBooking(draft: BookingDraft, settings: ShippingSettings) {
  const contact = contactError(draft);
  if (contact) throw new Error(contact);
  const centavos = draft.cod ? moneyCentavos(draft.itemAmount) : 0;
  if (centavos === undefined || (draft.cod && centavos <= 0))
    throw new Error("Enter a positive item amount with at most two decimal places.");
  const parsed = scheduledBookingInput.safeParse({
    pickupAddress: draft.pickup!.formattedAddress,
    pickupLat: draft.pickup!.latitude,
    pickupLng: draft.pickup!.longitude,
    dropoffAddress: draft.dropoff!.formattedAddress,
    dropoffLat: draft.dropoff!.latitude,
    dropoffLng: draft.dropoff!.longitude,
    recipientName: draft.recipientName.trim(),
    recipientContact: draft.recipientContact.trim(),
    itemDescription: draft.itemDescription.trim(),
    ...parcelPayload(draft),
    preferredPickupDate: draft.pickupDate,
    preferredDeliveryDate: draft.deliveryDate,
    timeWindowPreference: draft.timeWindow || undefined,
    paymentOnDelivery: draft.cod,
    codAmount: centavos / 100,
  });
  if (!parsed.success) {
    if (!draft.itemDescription.trim()) throw new Error("Describe what you are sending.");
    if (parsed.error.issues.some((issue) => issue.path[0] === "preferredPickupDate"))
      throw new Error("Choose a valid pickup date.");
    if (parsed.error.issues.some((issue) => issue.path[0] === "preferredDeliveryDate"))
      throw new Error("Choose a valid delivery date on or after pickup.");
    const message = fieldMessage(parsed.error.issues);
    if (message) throw new Error(message);
    throw new Error("Check your recipient details, locations and item amount before continuing.");
  }
  if (draft.pickupDate < settings.earliestBookablePickupDate)
    throw new Error(
      `Choose pickup on or after ${settings.earliestBookablePickupDate}. Dates use Philippine time.`,
    );
  if (
    !withinCoverage(draft.pickup!, settings.coverageAreas) ||
    !withinCoverage(draft.dropoff!, settings.coverageAreas)
  )
    throw new Error(
      "One of your locations is outside the current service area. Choose another location.",
    );
  return parsed.data;
}
export function sameQuote(before: ShippingSettings, after: ShippingSettings) {
  return (
    before.deliveryFeePhp === after.deliveryFeePhp &&
    before.cutoffTime === after.cutoffTime &&
    before.earliestBookablePickupDate === after.earliestBookablePickupDate &&
    JSON.stringify(before.coverageAreas) === JSON.stringify(after.coverageAreas)
  );
}

export function prepareIntraday(draft: BookingDraft, settings: ShippingSettings) {
  const contact = contactError(draft);
  if (contact) throw new Error(contact);
  const centavos = draft.cod ? moneyCentavos(draft.itemAmount) : 0;
  if (centavos === undefined || (draft.cod && centavos <= 0))
    throw new Error("Enter a positive item amount with at most two decimal places.");
  if (!draft.itemDescription.trim()) throw new Error("Describe what you are sending.");
  if (!dateOnly.safeParse(draft.deliveryDate).success)
    throw new Error("Choose a valid delivery date.");
  if (
    !withinCoverage(draft.pickup!, settings.coverageAreas) ||
    !withinCoverage(draft.dropoff!, settings.coverageAreas)
  )
    throw new Error(
      "One of your locations is outside the current service area. Choose another location.",
    );
  const parsed = intradayBookingInput.safeParse({
    pickupAddress: draft.pickup!.formattedAddress,
    pickupLatitude: draft.pickup!.latitude,
    pickupLongitude: draft.pickup!.longitude,
    dropoffAddress: draft.dropoff!.formattedAddress,
    dropoffLatitude: draft.dropoff!.latitude,
    dropoffLongitude: draft.dropoff!.longitude,
    recipientName: draft.recipientName.trim(),
    recipientContact: draft.recipientContact.trim(),
    itemDescription: draft.itemDescription.trim(),
    ...parcelPayload(draft),
    preferredDeliveryDate: draft.deliveryDate,
    paymentOnDelivery: draft.cod,
    codAmount: centavos / 100,
  });
  if (!parsed.success) {
    throw new Error(
      fieldMessage(parsed.error.issues) ?? "Check your recipient details and locations.",
    );
  }
  return parsed.data;
}
