// The "Home saved." line the list shows once after the form returns to it.
// Kept in memory only: it is account data, so never in storage or the URL.
let pending: { id: string; message: string } | undefined;

/** "Home saved." after adding, "Home updated." after an edit, as the app says. */
export function noteSaved(id: string, label: string, updated = false) {
  pending = { id, message: `${label} ${updated ? "updated" : "saved"}.` };
}

export function takeSavedNote() {
  const note = pending;
  pending = undefined;
  return note;
}

export type AddressTab = "pickup" | "recipients";

export function tabOf(value: string | null | undefined): AddressTab {
  return value === "recipients" ? "recipients" : "pickup";
}

export function typeOfTab(tab: AddressTab) {
  return tab === "recipients" ? "recipient" : "sender";
}

export function listPath(tab: AddressTab) {
  return `/member/saved-addresses?type=${tab}`;
}
