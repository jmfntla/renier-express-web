import { z } from "zod";

export const latitude = z.number().min(-90).max(90);
export const longitude = z.number().min(-180).max(180);
export const dateOnly = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, "Choose a valid date.");
const text = (max: number) => z.string().trim().min(1).max(max);
const optionalText = (max: number) =>
  z
    .string()
    .max(max)
    .nullish()
    .transform((value) => value ?? undefined);
export const locationSchema = z.object({
  formattedAddress: text(1000),
  latitude,
  longitude,
  placeId: z.string().max(500).optional(),
});
export type LocationSelection = z.infer<typeof locationSchema>;
export const addressInput = locationSchema
  .extend({
    label: text(100),
    addressType: z.enum(["sender", "recipient"]),
    personName: z.string().max(100).optional(),
    contactNumber: z.string().max(30).optional(),
    notes: z.string().max(2000).optional(),
    isDefault: z.boolean(),
  })
  .strict();
export const savedAddress = z.object({
  id: text(100),
  label: z.string(),
  formattedAddress: text(1000),
  latitude,
  longitude,
  placeId: optionalText(500),
  personName: optionalText(100),
  contactNumber: optionalText(30),
  notes: optionalText(2000),
  addressType: z
    .enum(["sender", "recipient"])
    .nullish()
    .transform((value) => value ?? "sender"),
  isDefault: z.boolean(),
  createdAt: z.string(),
});
export type SavedAddress = z.infer<typeof savedAddress>;
export type AddressInput = z.infer<typeof addressInput>;
export const shippingSettings = z.object({
  deliveryFeePhp: z.number().nonnegative(),
  cutoffTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  isPastCutoff: z.boolean(),
  earliestBookablePickupDate: dateOnly,
  coverageAreas: z
    .array(z.object({ name: text(100), latitude, longitude, radiusKm: z.number().positive() }))
    .min(1),
});
export type ShippingSettings = z.infer<typeof shippingSettings>;
export const capacitySchema = z.object({
  date: dateOnly,
  remainingCapacity: z.number().int().nonnegative(),
  totalCapacity: z.number().int().nonnegative(),
  usedCapacity: z.number().int().nonnegative(),
  source: z.string(),
  forecastedDemand: z.number().nullish(),
});
export type Capacity = z.infer<typeof capacitySchema>;
export const scheduledBookingInput = z
  .object({
    pickupAddress: text(1000),
    pickupLat: latitude,
    pickupLng: longitude,
    dropoffAddress: text(1000),
    dropoffLat: latitude,
    dropoffLng: longitude,
    recipientName: text(100),
    recipientContact: text(30).regex(/^(?:\+63|0)9\d{9}$/, "Enter a Philippine mobile number."),
    preferredPickupDate: dateOnly,
    preferredDeliveryDate: dateOnly,
    timeWindowPreference: z.enum(["morning", "afternoon", "evening"]).optional(),
    itemDescription: text(2000),
    paymentOnDelivery: z.boolean(),
    codAmount: z
      .number()
      .nonnegative()
      .max(90000000000)
      .refine(
        (v) => Math.abs(v * 100 - Math.round(v * 100)) < 0.001,
        "Use at most two decimal places.",
      ),
  })
  .strict()
  .refine((v) => v.preferredDeliveryDate >= v.preferredPickupDate, {
    message: "Delivery cannot be before pickup.",
    path: ["preferredDeliveryDate"],
  })
  .refine((v) => (v.paymentOnDelivery ? v.codAmount > 0 : v.codAmount === 0), {
    message: "Enter a positive item amount for cash on delivery.",
    path: ["codAmount"],
  });
export type ScheduledBookingInput = z.infer<typeof scheduledBookingInput>;
export const bookingCreated = z.object({
  id: text(100),
  referenceCode: text(100),
  currentStatus: z.string(),
  deliveryFeeAmount: z.number().nonnegative(),
  codAmount: z.number().nonnegative(),
  totalCollectionAmount: z.number().nonnegative(),
});
export type BookingCreated = z.infer<typeof bookingCreated>;

export function withinCoverage(
  location: LocationSelection,
  areas: ShippingSettings["coverageAreas"],
) {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  return areas.some((area) => {
    const dLat = radians(area.latitude - location.latitude),
      dLng = radians(area.longitude - location.longitude);
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(radians(location.latitude)) *
        Math.cos(radians(area.latitude)) *
        Math.sin(dLng / 2) ** 2;
    return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a))) <= area.radiusKm;
  });
}
export function moneyCentavos(value: string): number | undefined {
  if (!/^\d{1,11}(?:\.\d{1,2})?$/.test(value.trim())) return;
  const [whole, decimals = ""] = value.trim().split(".");
  const amount = Number(whole) * 100 + Number(decimals.padEnd(2, "0"));
  return Number.isSafeInteger(amount) && amount <= 9000000000000 ? amount : undefined;
}
export function peso(value: number) {
  return new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(value);
}
export function addressPayload(address: SavedAddress): AddressInput {
  return addressInput.parse({
    label: address.label,
    formattedAddress: address.formattedAddress,
    latitude: address.latitude,
    longitude: address.longitude,
    addressType: address.addressType,
    personName: address.personName,
    contactNumber: address.contactNumber,
    notes: address.notes,
    placeId: address.placeId,
    isDefault: address.isDefault,
  });
}

// Same-day pickup may still use a later delivery date in the current backend.
export const intradayBookingInput = z
  .object({
    pickupAddress: text(1000),
    pickupLatitude: latitude,
    pickupLongitude: longitude,
    dropoffAddress: text(1000),
    dropoffLatitude: latitude,
    dropoffLongitude: longitude,
    recipientName: text(100),
    recipientContact: text(30).regex(/^(?:\+63|0)9\d{9}$/),
    preferredDeliveryDate: dateOnly,
    itemDescription: text(2000),
    paymentOnDelivery: z.boolean(),
    codAmount: z.number().nonnegative().max(90000000000),
  })
  .strict()
  .refine((value) => !value.paymentOnDelivery || value.codAmount > 0, {
    message: "Enter the item amount to collect.",
  });
export const intradayCreated = z.object({
  order: bookingCreated.extend({
    codAmount: z.number().nonnegative().optional().default(0),
    intradayExpiresAt: z.iso.datetime(),
  }),
});
