"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ClientError } from "@/lib/api/client";
import {
  addressInput,
  addressPayload,
  locationSchema,
  savedAddress,
  type AddressInput,
  type LocationSelection,
  type SavedAddress,
} from "@/lib/api/shipping";
import { useMember } from "@/features/auth/member-session";
import { Field, FormMessage } from "@/components/ui/form-controls";
import { matchingSavedAddress } from "./address-recovery";
import { LocationField } from "./location-picker";

export function SavedAddresses() {
  const member = useMember(),
    client = useQueryClient();
  const [category, setCategory] = useState<"sender" | "recipient">("sender");
  const [editor, setEditor] = useState<SavedAddress | "new" | undefined>();
  const [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [search, setSearch] = useState("");
  const [deleteUncertain, setDeleteUncertain] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const deletePending = useRef(false);
  const [deleteTarget, setDeleteTarget] = useState<SavedAddress>();
  const [deleteError, setDeleteError] = useState("");
  useEffect(() => {
    if (message) heading.current?.focus();
  }, [message]);
  const query = useQuery({
    queryKey: [member.id, "addresses"],
    queryFn: ({ signal }) => api<SavedAddress[]>("/api/customer/addresses", { signal }),
  });
  async function remove(address: SavedAddress) {
    if (deletePending.current || deleteUncertain) return;
    deletePending.current = true;
    setDeleting(true);
    setDeleteError("");
    setError("");
    setMessage("");
    try {
      await api(`/api/customer/addresses/${encodeURIComponent(address.id)}`, { method: "DELETE" });
      setMessage("Address deleted.");
      await client.invalidateQueries({ queryKey: [member.id, "addresses"] });
      dialog.current?.close();
      heading.current?.focus();
    } catch (e) {
      const unknown = !(e instanceof ClientError) || e.status === 0 || e.status >= 500;
      setDeleteUncertain(unknown);
      setDeleteError(
        unknown
          ? "We could not confirm whether the address was deleted. Check the saved result before trying again."
          : (e as Error).message,
      );
    } finally {
      deletePending.current = false;
      setDeleting(false);
    }
  }
  async function checkDeletion() {
    if (deletePending.current || !deleteTarget) return;
    deletePending.current = true;
    setDeleting(true);
    try {
      const current = savedAddress.array().parse(await api("/api/customer/addresses"));
      client.setQueryData([member.id, "addresses"], current);
      if (current.some((address) => address.id === deleteTarget.id)) {
        setDeleteError(
          "This address is still listed. Its deletion is not confirmed. Check again shortly.",
        );
      } else {
        dialog.current?.close();
        setMessage("Address deleted.");
        setDeleteUncertain(false);
      }
    } catch {
      setDeleteError(
        "The saved result could not be checked. Try checking again when your connection is available.",
      );
    } finally {
      deletePending.current = false;
      setDeleting(false);
    }
  }
  if (editor)
    return (
      <>
        <h1>{editor === "new" ? "Add address" : "Edit address"}</h1>
        <AddressEditor
          key={editor === "new" ? category : editor.id}
          initial={editor === "new" ? undefined : editor}
          category={category}
          onCancel={() => setEditor(undefined)}
          onSaved={async (savedCategory) => {
            setCategory(savedCategory);
            setSearch("");
            setEditor(undefined);
            setMessage("Address saved.");
            await client.invalidateQueries({ queryKey: [member.id, "addresses"] });
          }}
        />
      </>
    );
  const categoryAddresses = query.data?.filter(
    (address) => (address.addressType ?? "sender") === category,
  );
  const term = search.trim().toLocaleLowerCase();
  const addresses = categoryAddresses?.filter(
    (address) =>
      !term ||
      [
        address.label,
        address.formattedAddress,
        address.personName,
        address.contactNumber,
        address.notes,
      ].some((value) => value?.toLocaleLowerCase().includes(term)),
  );
  return (
    <>
      <div className="page-heading">
        <h1 ref={heading} tabIndex={-1}>
          Saved addresses
        </h1>
        <button
          type="button"
          className="button"
          onClick={() => {
            setError("");
            setMessage("");
            setEditor("new");
          }}
        >
          Add address
        </button>
      </div>
      <nav className="order-filters" aria-label="Address category">
        <button
          type="button"
          className="button secondary"
          aria-pressed={category === "sender"}
          onClick={() => setCategory("sender")}
        >
          Pickup
        </button>
        <button
          type="button"
          className="button secondary"
          aria-pressed={category === "recipient"}
          onClick={() => setCategory("recipient")}
        >
          Recipients
        </button>
      </nav>
      <div className="card form-stack section-gap">
        <Field
          id="address-search"
          label="Search saved addresses"
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Label, address or contact"
        />
        {term && addresses && (
          <p role="status">
            {addresses.length} matching {category === "sender" ? "pickup" : "recipient"}{" "}
            {addresses.length === 1 ? "address" : "addresses"}.
          </p>
        )}
      </div>
      {(error || query.error) && (
        <FormMessage>
          {error || query.error?.message}{" "}
          <button type="button" className="text-button" onClick={() => query.refetch()}>
            Refresh addresses
          </button>
        </FormMessage>
      )}
      {message && <FormMessage success>{message}</FormMessage>}
      {query.isPending && <p role="status">Loading addresses...</p>}
      {addresses && (
        <div className="order-list section-gap">
          {addresses.length ? (
            addresses.map((address) => {
              const showPerson =
                address.personName?.trim() &&
                address.personName.trim().toLocaleLowerCase() !==
                  address.label.trim().toLocaleLowerCase();
              return (
                <article className="card" key={address.id}>
                  <div className="page-heading">
                    <h2>{address.label}</h2>
                    {address.isDefault && <span className="status-badge">Default</span>}
                  </div>
                  <p>{address.formattedAddress}</p>
                  {showPerson && (
                    <p>
                      {address.personName!.trim()}
                      {address.contactNumber && ` · ${address.contactNumber}`}
                    </p>
                  )}
                  {!showPerson && address.contactNumber && <p>{address.contactNumber}</p>}
                  {address.notes && <p className="muted address-notes">{address.notes}</p>}
                  <div className="actions">
                    <button
                      type="button"
                      className="text-button"
                      aria-label={`Edit ${address.label}`}
                      onClick={() => {
                        setError("");
                        setMessage("");
                        setEditor(address);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="text-button"
                      aria-label={`Delete ${address.label}`}
                      disabled={deleting}
                      onClick={() => {
                        setDeleteTarget(address);
                        setDeleteError("");
                        setDeleteUncertain(false);
                        dialog.current?.showModal();
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </article>
              );
            })
          ) : (
            <p className="card">
              {term
                ? "No addresses match your search. Try a different label, location or contact."
                : `No saved ${category === "sender" ? "pickup" : "recipient"} addresses.`}
            </p>
          )}
        </div>
      )}
      <dialog
        ref={dialog}
        aria-labelledby="delete-address-title"
        aria-describedby="delete-address-description"
        onCancel={(event) => {
          if (deletePending.current) event.preventDefault();
        }}
      >
        <h2 id="delete-address-title">Delete saved address?</h2>
        <p id="delete-address-description">
          Delete {deleteTarget?.label} from your saved addresses?
        </p>
        <p className="muted">{deleteTarget?.formattedAddress}</p>
        {deleteError && <FormMessage>{deleteError}</FormMessage>}
        {deleteUncertain && (
          <button
            type="button"
            className="button secondary"
            disabled={deleting}
            onClick={checkDeletion}
          >
            {deleting ? "Checking..." : "Check saved result"}
          </button>
        )}
        <div className="actions">
          <button
            type="button"
            className="button secondary"
            disabled={deleting}
            onClick={() => dialog.current?.close()}
          >
            Cancel
          </button>
          <button
            type="button"
            className="button"
            disabled={deleting || deleteUncertain}
            onClick={() => deleteTarget && remove(deleteTarget)}
          >
            {deleting ? "Deleting..." : "Delete address"}
          </button>
        </div>
      </dialog>
    </>
  );
}

function AddressEditor({
  initial,
  category,
  onCancel,
  onSaved,
}: {
  initial?: SavedAddress;
  category: "sender" | "recipient";
  onCancel: () => void;
  onSaved: (category: "sender" | "recipient") => void | Promise<void>;
}) {
  const [fields, setFields] = useState(() =>
    initial
      ? addressPayload(initial)
      : {
          label: "",
          personName: "",
          contactNumber: "",
          notes: "",
          addressType: category,
          isDefault: false,
        },
  );
  const [location, setLocation] = useState<LocationSelection | undefined>(
    initial ? locationSchema.parse(initial) : undefined,
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false),
    [uncertain, setUncertain] = useState(false);
  const submitted = useRef<AddressInput | undefined>(undefined),
    priorIds = useRef<string[]>([]);
  const lock = useRef(false),
    errorPanel = useRef<HTMLDivElement>(null);
  function change<K extends keyof AddressInput>(key: K, value: AddressInput[K]) {
    setFields((previous) => ({ ...previous, [key]: value }));
  }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current || uncertain) return;
    const parsed = addressInput.safeParse({
      ...fields,
      ...location,
      placeId: location?.placeId ?? "",
      ...(location
        ? {}
        : { formattedAddress: undefined, latitude: undefined, longitude: undefined }),
    });
    if (!parsed.success) {
      const fieldLabels: Record<string, string> = {
        formattedAddress: "Address",
        personName: "Contact name",
        contactNumber: "Mobile number",
        notes: "Address notes",
      };
      const issue = location
        ? parsed.error.issues.find((candidate) => String(candidate.path[0]) in fieldLabels)
        : undefined;
      setError(
        issue
          ? `${fieldLabels[String(issue.path[0])]}: ${issue.message}`
          : "Complete the label and confirm a location. Check that all fields fit their limits.",
      );
      requestAnimationFrame(() => errorPanel.current?.focus());
      return;
    }
    lock.current = true;
    setBusy(true);
    setError("");
    let sent = false;
    try {
      if (!initial)
        priorIds.current = savedAddress
          .array()
          .parse(await api("/api/customer/addresses"))
          .map((address) => address.id);
      submitted.current = parsed.data;
      sent = true;
      savedAddress.parse(
        await api(`/api/customer/addresses${initial ? `/${encodeURIComponent(initial.id)}` : ""}`, {
          method: initial ? "PATCH" : "POST",
          body: parsed.data,
        }),
      );
      await onSaved(parsed.data.addressType);
    } catch (e) {
      const unknownResult =
        sent && (!(e instanceof ClientError) || e.status === 0 || e.status >= 500);
      setUncertain(unknownResult);
      setError(
        unknownResult
          ? "We could not confirm whether the address was saved. Check the saved result before trying again."
          : (e as Error).message,
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function checkSaved() {
    if (lock.current || !submitted.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const current = savedAddress.array().parse(await api("/api/customer/addresses"));
      const match = matchingSavedAddress(current, submitted.current, initial?.id, priorIds.current);
      if (match) await onSaved(match.addressType);
      else
        setError(
          "The saved address does not yet match this change. Check again shortly; this form will not resend it.",
        );
    } catch {
      setError(
        "The saved result could not be checked. Try checking again when your connection is available.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
      requestAnimationFrame(() => errorPanel.current?.focus());
    }
  }
  return (
    <form className="card form-stack address-editor" noValidate onSubmit={save}>
      {error && (
        <div ref={errorPanel} tabIndex={-1}>
          <FormMessage>{error}</FormMessage>
        </div>
      )}
      {uncertain && (
        <button type="button" className="button secondary" disabled={busy} onClick={checkSaved}>
          {busy ? "Checking..." : "Check saved result"}
        </button>
      )}
      <fieldset disabled={busy || uncertain} className="plain-fieldset form-stack">
        <Field
          id="address-label"
          label="Label"
          value={fields.label}
          maxLength={100}
          required
          onChange={(e) => change("label", e.target.value)}
        />
        <div className="field">
          <label htmlFor="address-category">Address type</label>
          <select
            id="address-category"
            value={fields.addressType}
            onChange={(e) => change("addressType", e.target.value as "sender" | "recipient")}
          >
            <option value="sender">Pickup</option>
            <option value="recipient">Recipient</option>
          </select>
        </div>
        <LocationField label="Address" value={location} onChange={setLocation} />
        <div className="form-grid">
          <Field
            id="address-person"
            label="Contact name"
            autoComplete="name"
            maxLength={100}
            value={fields.personName ?? ""}
            onChange={(e) => change("personName", e.target.value)}
          />
          <Field
            id="address-phone"
            label="Mobile number"
            autoComplete="tel"
            type="tel"
            maxLength={30}
            value={fields.contactNumber ?? ""}
            onChange={(e) => change("contactNumber", e.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="address-notes">Address notes</label>
          <textarea
            id="address-notes"
            rows={3}
            maxLength={2000}
            value={fields.notes ?? ""}
            onChange={(e) => change("notes", e.target.value)}
          />
        </div>
        <label className="check-label">
          <input
            type="checkbox"
            checked={fields.isDefault}
            onChange={(e) => change("isDefault", e.target.checked)}
          />
          Mark as a default address
        </label>
      </fieldset>
      <div className="actions">
        <button type="submit" className="button" disabled={busy || uncertain || !location}>
          {busy ? "Saving..." : "Save address"}
        </button>
        <button type="button" className="button secondary" disabled={busy} onClick={onCancel}>
          {uncertain ? "Return to addresses" : "Cancel"}
        </button>
      </div>
    </form>
  );
}
