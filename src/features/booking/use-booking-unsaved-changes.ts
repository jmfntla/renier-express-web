"use client";
import { useState } from "react";
import { useUnsavedChanges } from "@/components/layout/unsaved-changes";
import type { BookingDraft } from "@/features/bookings/booking-draft";
import type { SavedAddress, ShippingSettings } from "@/lib/api/shipping";
import {
  defaultPickup,
  initialDates,
  toLocation,
  type SaveChoice,
  type Service,
} from "./booking-rules";

/** Loaded defaults are not edits; compare them alongside every editable booking value. */
export function useBookingUnsavedChanges(
  draft: BookingDraft,
  service: Service,
  initialService: Service,
  savePickup: SaveChoice,
  saveRecipient: SaveChoice,
  settings: ShippingSettings | undefined,
  addresses: SavedAddress[] | undefined,
  today: string,
) {
  const [started] = useState(() => ({
    ...draft,
    service: initialService,
    savePickup,
    saveRecipient,
  }));
  const pickup = addresses && defaultPickup(addresses);
  const baseline = {
    ...started,
    ...initialDates(settings, today),
    ...(initialService === "intraday" ? { pickupDate: today, deliveryDate: today } : {}),
    ...(pickup ? { pickup: toLocation(pickup) } : {}),
  };
  const current = { ...draft, service, savePickup, saveRecipient };
  const keys = new Set([...Object.keys(current), ...Object.keys(baseline)]);
  const isDirty = [...keys].some(
    (key) =>
      JSON.stringify(current[key as keyof typeof current]) !==
      JSON.stringify(baseline[key as keyof typeof baseline]),
  );
  return useUnsavedChanges(isDirty);
}
