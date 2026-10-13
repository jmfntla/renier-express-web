import { describeParcel, type ParcelDetails } from "@/lib/api/bookings";

/** Declared parcel size, weight and handling. Renders nothing when none were given. */
export function ParcelLines({ parcel }: { parcel: ParcelDetails }) {
  const { sizeAndWeight, handling, notes } = describeParcel(parcel);
  return (
    <>
      {sizeAndWeight && <p>{sizeAndWeight}</p>}
      {handling.length > 0 && <p>Handling: {handling.join(", ")}</p>}
      {notes && <p className="address-notes">Handling notes: {notes}</p>}
    </>
  );
}
