"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMember } from "@/features/auth/member-session";
import { api, ClientError } from "@/lib/api/client";
import {
  addressInput,
  savedAddress,
  type AddressInput,
  type LocationSelection,
} from "@/lib/api/shipping";
import { matchingSavedAddress } from "@/features/addresses/address-recovery";
import { Field, FormMessage } from "@/components/ui/form-controls";

export function SaveBookedAddress({
  category,
  location,
  personName,
  contactNumber,
}: {
  category: "sender" | "recipient";
  location: LocationSelection;
  personName: string;
  contactNumber: string;
}) {
  const member = useMember(),
    client = useQueryClient();
  const [label, setLabel] = useState(category === "sender" ? "Pickup" : "Recipient");
  const [busy, setBusy] = useState(false),
    [saved, setSaved] = useState(false),
    [uncertain, setUncertain] = useState(false),
    [error, setError] = useState("");
  const lock = useRef(false),
    submitted = useRef<AddressInput | undefined>(undefined),
    priorIds = useRef<string[]>([]);
  const resultPanel = useRef<HTMLDivElement>(null);
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (lock.current || saved || uncertain || !label.trim()) return;
    lock.current = true;
    setBusy(true);
    setError("");
    let sent = false;
    try {
      const payload = addressInput.parse({
        ...location,
        label: label.trim(),
        personName,
        contactNumber,
        addressType: category,
        isDefault: false,
      });
      priorIds.current = savedAddress
        .array()
        .parse(await api("/api/customer/addresses"))
        .map((address) => address.id);
      submitted.current = payload;
      sent = true;
      savedAddress.parse(await api("/api/customer/addresses", { method: "POST", body: payload }));
      setSaved(true);
      void client.invalidateQueries({ queryKey: [member.id, "addresses"] });
    } catch (e) {
      const unknownResult =
        sent && (!(e instanceof ClientError) || e.status === 0 || e.status >= 500);
      setUncertain(unknownResult);
      setError(
        unknownResult
          ? "We could not confirm whether this address was saved. Check the saved result before trying again."
          : (e as Error).message,
      );
    } finally {
      lock.current = false;
      setBusy(false);
      requestAnimationFrame(() => resultPanel.current?.focus());
    }
  }
  async function checkSaved() {
    if (lock.current || !submitted.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const current = savedAddress.array().parse(await api("/api/customer/addresses"));
      if (matchingSavedAddress(current, submitted.current, undefined, priorIds.current)) {
        client.setQueryData([member.id, "addresses"], current);
        setSaved(true);
        setError("");
      } else
        setError(
          "A new matching address is not yet confirmed. Check again shortly; this form will not resend it.",
        );
    } catch {
      setError(
        "The saved result could not be checked. Try checking again when your connection is available.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
      requestAnimationFrame(() => resultPanel.current?.focus());
    }
  }
  return (
    <section className="section-gap">
      <h2>Save {category === "sender" ? "pickup" : "recipient"} address</h2>
      {saved ? (
        <div ref={resultPanel} tabIndex={-1}>
          <FormMessage success>Address saved.</FormMessage>
        </div>
      ) : (
        <form className="form-stack" onSubmit={save}>
          <p>{location.formattedAddress}</p>
          {error && (
            <div ref={resultPanel} tabIndex={-1}>
              <FormMessage>{error}</FormMessage>
            </div>
          )}
          <Field
            id={`save-${category}-label`}
            label="Address label"
            required
            maxLength={100}
            value={label}
            disabled={busy || uncertain}
            onChange={(event) => setLabel(event.target.value)}
          />
          <div className="actions">
            <button type="submit" className="button secondary" disabled={busy || uncertain}>
              {busy ? "Saving..." : "Save address"}
            </button>
            {uncertain && (
              <button
                type="button"
                className="button secondary"
                disabled={busy}
                onClick={checkSaved}
              >
                {busy ? "Checking..." : "Check saved result"}
              </button>
            )}
            {uncertain && (
              <Link className="text-link" href="/member/saved-addresses">
                Check saved addresses
              </Link>
            )}
          </div>
        </form>
      )}
    </section>
  );
}
