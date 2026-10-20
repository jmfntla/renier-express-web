"use client";
import type { AddressInput } from "@/lib/api/shipping";

// Addresses the member ticked to save that could not be saved after the
// booking was made. Kept in memory only (never in browser storage), so the
// order page can offer a manual "Save address"; a reload drops it.
let unsaved: { orderId: string; addresses: AddressInput[] } | undefined;

export function handOffUnsaved(orderId: string, addresses: AddressInput[]) {
  unsaved = addresses.length ? { orderId, addresses } : undefined;
}

export function takeUnsaved(orderId: string) {
  if (unsaved?.orderId !== orderId) return [];
  const addresses = unsaved.addresses;
  unsaved = undefined;
  return addresses;
}
