// Copied from renier-express backend/src/common/utils/distinct-addresses.ts and
// normalizeAddress in backend/src/common/validation/input-rules.ts. The backend
// rejects a booking whose pickup and delivery are the same place.

export const SAME_LOCATION_RADIUS_METRES = 40;

export const SAME_ADDRESS_MESSAGE =
  "Pickup and delivery addresses must be different. A parcel cannot be delivered to the address it was collected from.";

type Place = { formattedAddress: string; latitude: number; longitude: number };

function normalizeAddress(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ").replace(/[.,]+/g, "");
}

function metresBetween(a: Place, b: Place) {
  const toRad = (degrees: number) => (degrees * Math.PI) / 180;
  const meanLat = toRad((a.latitude + b.latitude) / 2);
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude) * Math.cos(meanLat);
  return Math.sqrt(dLat * dLat + dLng * dLng) * 6_371_000;
}

export function isSameLocation(pickup: Place, dropoff: Place) {
  if (normalizeAddress(pickup.formattedAddress) === normalizeAddress(dropoff.formattedAddress)) {
    return true;
  }
  return metresBetween(pickup, dropoff) < SAME_LOCATION_RADIUS_METRES;
}
