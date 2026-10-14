const preferredTypes = ["street_address", "premise", "route", "point_of_interest"];
const plusCode = /^[23456789CFGHJMPQRVWX]{4,}\+[23456789CFGHJMPQRVWX]{2,}(?![0-9A-Za-z+])/i;
const coordinatePair = /^[-+]?\d{1,3}(?:\.\d+)?\s*,\s*[-+]?\d{1,3}(?:\.\d+)?$/;

const placeNameAliases: Record<string, string> = {
  "kalakhang maynila": "Metro Manila",
  maynila: "Manila",
  "lungsod ng maynila": "Manila",
  "lungsod quezon": "Quezon City",
  "lungsod ng quezon": "Quezon City",
  "timog katagalugan": "Calabarzon",
  "gitnang luzon": "Central Luzon",
  "lalawigan ng cavite": "Cavite",
  "lalawigan ng bulacan": "Bulacan",
  pilipinas: "Philippines",
};

export type GeocodeCandidate = {
  formatted_address?: string;
  place_id?: string;
  types?: string[];
};

export function normalizePhilippinePlaceNames(address: string) {
  return address
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => placeNameAliases[part.toLocaleLowerCase()] ?? part)
    .join(", ");
}

function usableNamedAddress(candidate: GeocodeCandidate) {
  const address = candidate.formatted_address?.trim();
  return address && !plusCode.test(address) && !coordinatePair.test(address) ? address : undefined;
}

function addressWithoutPlusCode(candidate: GeocodeCandidate) {
  const address = candidate.formatted_address?.trim();
  const match = address?.match(plusCode);
  if (!address || !match) return;
  const remainder = address
    .slice(match[0].length)
    .replace(/^[\s,]+/, "")
    .trim();
  return remainder
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean).length >= 2
    ? remainder
    : undefined;
}

export function selectGeocodedAddress<T extends GeocodeCandidate>(results: T[]) {
  for (const type of preferredTypes) {
    const candidate = results.find(
      (result) => result.types?.includes(type) && usableNamedAddress(result),
    );
    if (candidate)
      return { candidate, address: normalizePhilippinePlaceNames(usableNamedAddress(candidate)!) };
  }
  const named = results.find(usableNamedAddress);
  if (named)
    return { candidate: named, address: normalizePhilippinePlaceNames(usableNamedAddress(named)!) };
  for (const candidate of results) {
    const address = addressWithoutPlusCode(candidate);
    if (address) return { candidate, address: normalizePhilippinePlaceNames(address) };
  }
}
