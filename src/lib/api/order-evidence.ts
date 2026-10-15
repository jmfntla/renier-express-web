import * as z from "zod";
import { latitude, longitude } from "./shipping";

export const signedMediaUrl = z
  .string()
  .nullish()
  .transform((value) => {
    if (!value) return undefined;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
    } catch {
      return undefined;
    }
  });
export const proofSchema = z.object({
  id: z.string(),
  photoUrl: signedMediaUrl,
  signatureUrl: signedMediaUrl,
  capturedAt: z.string(),
  remarks: z.string().nullish(),
  latitude: latitude.nullish(),
  longitude: longitude.nullish(),
  paymentStatus: z.string().optional(),
  amountCollected: z.number().nonnegative().optional(),
  collectionShortfallReason: z.string().nullish(),
});
export type OrderProof = z.infer<typeof proofSchema>;
export const trackingSchema = z.object({
  available: z.boolean(),
  status: z.string(),
  rider: z
    .object({
      firstName: z.string(),
      fullName: z.string(),
      contactNumber: z.string(),
      vehiclePlate: z.string().nullish(),
      photoUrl: signedMediaUrl,
      ratingAverage: z.number().min(0).max(5).nullish(),
      ratingCount: z.number().int().nonnegative(),
    })
    .nullable(),
  location: z
    .object({
      latitude,
      longitude,
      accuracy: z.number().nonnegative().nullish(),
      recordedAt: z.string(),
    })
    .nullable(),
});
export type OrderTracking = z.infer<typeof trackingSchema>;
export function recordedTime(value: string) {
  const date = new Date(value);
  return Number.isFinite(date.getTime())
    ? new Intl.DateTimeFormat("en-PH", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Manila",
      }).format(date)
    : "Time unavailable";
}
