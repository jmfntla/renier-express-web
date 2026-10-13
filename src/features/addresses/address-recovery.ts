import { addressPayload, type AddressInput, type SavedAddress } from "@/lib/api/shipping";

export function matchingSavedAddress(
  addresses: SavedAddress[],
  submitted: AddressInput,
  initialId?: string,
  priorIds: string[] = [],
) {
  const matches = addresses.filter((address) => {
    if (initialId ? address.id !== initialId : priorIds.includes(address.id)) return false;
    const candidate = addressPayload(address);
    return (Object.keys(submitted) as (keyof AddressInput)[]).every(
      (key) => (candidate[key] ?? "") === (submitted[key] ?? ""),
    );
  });
  return matches.length === 1 ? matches[0] : undefined;
}
