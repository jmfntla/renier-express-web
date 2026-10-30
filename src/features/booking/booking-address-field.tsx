"use client";
import type { ComponentProps } from "react";
import { AddressPicker } from "@/components/address/address-picker";
import type { BookingFieldBlur } from "./use-touched-fields";

/** Validate a typed or chosen address when focus leaves its control. */
export function BookingAddressField({
  field,
  onBlur,
  ...props
}: ComponentProps<typeof AddressPicker> & {
  field: "pickup" | "dropoff";
  onBlur: BookingFieldBlur;
}) {
  return (
    <div
      onBlur={(event) => {
        if (event.currentTarget.contains(event.relatedTarget)) return;
        const typed = event.target instanceof HTMLInputElement ? event.target.value : "";
        onBlur(field, props.value || typed);
      }}
    >
      <AddressPicker {...props} />
    </div>
  );
}
