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
  // Optional parcel details, as typed. Dimensions are all three or none.
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  weightKg: string;
  fragile: boolean;
  keepUpright: boolean;
  handlingNotes: string;
};

export const emptyParcel = {
  lengthCm: "",
  widthCm: "",
  heightCm: "",
  weightKg: "",
  fragile: false,
  keepUpright: false,
  handlingNotes: "",
};

/**
 * The optional parcel fields for the booking request. Blank fields are left out;
 * flags are sent only when ticked. Throws a member-facing message for text that
 * is not a number.
 */
export function parcelPayload(draft: BookingDraft) {
  const measurement = (text: string, label: string) => {
    const trimmed = text.trim();
    if (!trimmed) return undefined;
    const value = Number(trimmed);
    if (!Number.isFinite(value)) throw new Error(`${label} must be a number.`);
    return value;
  };
  const payload = {
    itemLengthCm: measurement(draft.lengthCm, "Length"),
    itemWidthCm: measurement(draft.widthCm, "Width"),
    itemHeightCm: measurement(draft.heightCm, "Height"),
    itemWeightKg: measurement(draft.weightKg, "Weight"),
    isFragile: draft.fragile || undefined,
    keepUpright: draft.keepUpright || undefined,
    handlingNotes: draft.handlingNotes.trim() || undefined,
  };
  return Object.fromEntries(
    Object.entries(payload).filter(([, value]) => value !== undefined),
  ) as Partial<typeof payload>;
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
    itemLengthCm: "Parcel size",
    itemWidthCm: "Parcel size",
    itemHeightCm: "Parcel size",
    itemWeightKg: "Weight",
    handlingNotes: "Handling notes",
  };
  const issue = issues.find((candidate) => String(candidate.path[0]) in fields);
  return issue && `${fields[String(issue.path[0])]}: ${issue.message}`;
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
