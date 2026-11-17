"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ClientError } from "@/lib/api/client";
import { savedAddress, type SavedAddress } from "@/lib/api/shipping";
import { mobileNumber } from "@/lib/format";
import { useMember } from "@/features/auth/member-session";
import { Button, ButtonLink, buttonClass } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";
import { listPath, tabOf, takeSavedNote, typeOfTab, type AddressTab } from "./address-notice";

const TABS: { tab: AddressTab; label: string; add: string; empty: string }[] = [
  {
    tab: "pickup",
    label: "Pickup addresses",
    add: "Add pickup address",
    empty: "No pickup addresses yet.",
  },
  { tab: "recipients", label: "Recipients", add: "Add recipient", empty: "No recipients yet." },
];

/** "Name · mobile"; the name is left out when it is the label (mobile :336-340). */
function contactLine(address: SavedAddress) {
  const name = address.personName && address.personName !== address.label ? address.personName : "";
  const phone = address.contactNumber ? mobileNumber(address.contactNumber) : "";
  return [name, phone].filter(Boolean).join(" · ");
}

export function useSavedAddresses() {
  const member = useMember();
  return useQuery({
    queryKey: [member.id, "addresses"],
    queryFn: async ({ signal }) =>
      savedAddress.array().parse(await api("/api/customer/addresses", { signal })),
  });
}

/**
 * Saved addresses (Figma 15): the two lists mobile has, in the URL so Back
 * and refresh keep the tab. Delete asks first, as the app does; the card is
 * then replaced by a line naming what was removed.
 */
export function AddressList() {
  const member = useMember();
  const client = useQueryClient();
  const params = useSearchParams();
  const tab = tabOf(params.get("type"));
  const current = TABS.find((entry) => entry.tab === tab)!;
  const query = useSavedAddresses();
  const [savedNote] = useState(() => takeSavedNote());
  const [status, setStatus] = useState(savedNote?.message ?? "");
  const [problems, setProblems] = useState<Record<string, string>>({});
  const [unknown, setUnknown] = useState<SavedAddress>();
  const [busy, setBusy] = useState("");
  const [asking, setAsking] = useState<SavedAddress>();
  const keep = useRef<HTMLButtonElement>(null);
  const statusLine = useRef<HTMLParagraphElement>(null);
  // Focus moves once the line has rendered its text (an empty line is hidden).
  const focusLine = useRef(false);
  useEffect(() => {
    if (!focusLine.current) return;
    focusLine.current = false;
    statusLine.current?.focus();
  });
  useEffect(() => {
    if (!savedNote || !query.data) return;
    document.getElementById(`address-${savedNote.id}`)?.scrollIntoView({ block: "nearest" });
  }, [savedNote, query.data]);

  const counts = {
    pickup: query.data?.filter((address) => address.addressType === "sender").length,
    recipients: query.data?.filter((address) => address.addressType === "recipient").length,
  };
  const addresses = query.data?.filter((address) => address.addressType === typeOfTab(tab));

  function removed(address: SavedAddress) {
    client.setQueryData<SavedAddress[]>([member.id, "addresses"], (list) =>
      list?.filter((entry) => entry.id !== address.id),
    );
    setStatus(`${address.label} deleted.`);
    // The pressed button is gone; the line that names what happened takes focus.
    focusLine.current = true;
  }

  async function remove(address: SavedAddress) {
    if (busy || unknown) return;
    setAsking(undefined);
    setBusy(address.id);
    setStatus("");
    setProblems({});
    try {
      await api(`/api/customer/addresses/${encodeURIComponent(address.id)}`, { method: "DELETE" });
      removed(address);
    } catch (e) {
      if (!(e instanceof ClientError) || e.status === 0 || e.status >= 500) setUnknown(address);
      else setProblems({ [address.id]: (e as Error).message });
    } finally {
      setBusy("");
    }
  }

  async function checkDeleted() {
    if (!unknown || busy) return;
    setBusy(unknown.id);
    try {
      const fresh = savedAddress.array().parse(await api("/api/customer/addresses"));
      client.setQueryData([member.id, "addresses"], fresh);
      if (fresh.some((address) => address.id === unknown.id)) {
        setProblems({ [unknown.id]: `${unknown.label} wasn't deleted.` });
      } else {
        setStatus(`${unknown.label} deleted.`);
        focusLine.current = true;
      }
      setUnknown(undefined);
    } catch {
      setProblems({ [unknown.id]: "We couldn't check. Try again when you're back online." });
    } finally {
      setBusy("");
    }
  }

  const empty = addresses && addresses.length === 0;
  return (
    <div className="page addresses">
      <div className="page-head">
        <h1>Saved addresses</h1>
        {!empty && query.data && (
          <ButtonLink href={`/member/saved-addresses/new?type=${tab}`}>{current.add}</ButtonLink>
        )}
      </div>
      <div className="stack">
        <div className="segmented" role="group" aria-label="Address lists">
          {TABS.map((entry) => (
            <Link
              key={entry.tab}
              href={listPath(entry.tab)}
              aria-current={entry.tab === tab ? "page" : undefined}
              scroll={false}
            >
              {entry.label}
              {counts[entry.tab] !== undefined && ` (${counts[entry.tab]})`}
            </Link>
          ))}
        </div>
        <p ref={statusLine} className="status-line" role="status" tabIndex={-1}>
          {status}
        </p>
        {query.isPending && (
          <div className="card-grid" role="status" aria-label="Loading saved addresses">
            {[0, 1].map((row) => (
              <span key={row} className="skeleton skeleton-card" />
            ))}
          </div>
        )}
        {query.isError && (
          <div className="notice notice-danger" role="alert">
            <p>{query.error.message}</p>
            <Button variant="secondary" small onClick={() => query.refetch()}>
              Try again
            </Button>
          </div>
        )}
        {empty && (
          <section className="empty-state" aria-labelledby="addresses-empty">
            <h2 id="addresses-empty">{current.empty}</h2>
            <p className="muted">Saved addresses fill in the booking form for you.</p>
            <ButtonLink href={`/member/saved-addresses/new?type=${tab}`}>{current.add}</ButtonLink>
          </section>
        )}
        {addresses && addresses.length > 0 && (
          <ul className="card-grid address-cards">
            {addresses.map((address) => (
              <li key={address.id} id={`address-${address.id}`} className="card address-card">
                <span className="icon-tile icon-tile-neutral">
                  <Icon name="pin" size={20} />
                </span>
                <div className="address-card-body">
                  <h2 className="type-heading-2 address-card-title">{address.label}</h2>
                  <p>{address.formattedAddress}</p>
                  {contactLine(address) && (
                    <p className="muted type-small">{contactLine(address)}</p>
                  )}
                  {address.notes && (
                    <p className="muted type-small address-notes">{address.notes}</p>
                  )}
                  {problems[address.id] && (
                    <p className="field-error" role="alert">
                      {problems[address.id]}
                    </p>
                  )}
                  {unknown?.id === address.id ? (
                    <div className="notice notice-warning" role="alert">
                      <p>We couldn&apos;t confirm the delete.</p>
                      <Button
                        variant="secondary"
                        small
                        busy={busy === address.id}
                        busyLabel="Checking…"
                        onClick={() => void checkDeleted()}
                      >
                        Check if it was deleted
                      </Button>
                    </div>
                  ) : (
                    <div className="address-card-actions">
                      <Link
                        href={`/member/saved-addresses/${encodeURIComponent(address.id)}/edit`}
                        className={buttonClass({ variant: "text", small: true })}
                        aria-label={`Edit ${address.label}`}
                      >
                        <Icon name="edit" size={18} />
                        Edit
                      </Link>
                      <Button
                        variant="text"
                        small
                        className="text-danger"
                        aria-label={`Delete ${address.label}`}
                        busy={busy === address.id}
                        busyLabel="Deleting…"
                        disabled={Boolean(busy) || Boolean(unknown)}
                        onClick={() => setAsking(address)}
                      >
                        <Icon name="delete" size={18} />
                        Delete
                      </Button>
                    </div>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
      <Dialog
        open={Boolean(asking)}
        onClose={() => setAsking(undefined)}
        role="alertdialog"
        title={`Delete ${asking?.label.trim() ?? ""}?`}
        description="This removes the saved address. Bookings already made with it are not affected."
        initialFocus={keep}
      >
        <DialogActions>
          <Button ref={keep} variant="quiet" onClick={() => setAsking(undefined)}>
            Cancel
          </Button>
          <Button variant="danger" onClick={() => asking && void remove(asking)}>
            Delete
          </Button>
        </DialogActions>
      </Dialog>
    </div>
  );
}
