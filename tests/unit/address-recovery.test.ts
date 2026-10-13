import { expect, it } from "vitest";
import { savedAddress, addressPayload } from "@/lib/api/shipping";
import { matchingSavedAddress } from "@/features/addresses/address-recovery";
const address = savedAddress.parse({
  id: "existing",
  label: "Home",
  formattedAddress: "Address",
  latitude: 14.5,
  longitude: 121,
  addressType: "sender",
  isDefault: false,
  createdAt: "2026-09-09",
});
const payload = addressPayload(address);
it("never treats a pre-existing address as the new save", () => {
  expect(matchingSavedAddress([address], payload, undefined, [address.id])).toBeUndefined();
  expect(
    matchingSavedAddress([address, { ...address, id: "new" }], payload, undefined, [address.id])
      ?.id,
  ).toBe("new");
});
it("requires the edited identity and every submitted field", () => {
  expect(
    matchingSavedAddress([{ ...address, id: "another" }], payload, address.id),
  ).toBeUndefined();
  expect(
    matchingSavedAddress(
      [{ ...address, notes: "different" }],
      { ...payload, notes: "intended" },
      address.id,
    ),
  ).toBeUndefined();
});
it("does not select an ambiguous new match", () => {
  expect(matchingSavedAddress([address, { ...address, id: "second" }], payload)).toBeUndefined();
});
it("normalizes empty optional fields for saved-result checks", () => {
  expect(
    matchingSavedAddress([address], { ...payload, notes: "", placeId: "" }, address.id)?.id,
  ).toBe(address.id);
});
