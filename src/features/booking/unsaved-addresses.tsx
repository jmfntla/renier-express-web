"use client";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useMember } from "@/features/auth/member-session";
import { api } from "@/lib/api/client";
import type { AddressInput } from "@/lib/api/shipping";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { takeUnsaved } from "./booked-handoff";

/**
 * After a booking, an address the member asked to save that could not be
 * saved. "Save address" sends it once, when the member presses it.
 */
export function UnsavedAddresses({ orderId }: { orderId: string }) {
  const [pending] = useState(() => takeUnsaved(orderId));
  if (!pending.length) return null;
  return (
    <>
      {pending.map((address) => (
        <UnsavedAddress key={`${address.addressType}-${address.label}`} address={address} />
      ))}
    </>
  );
}

function UnsavedAddress({ address }: { address: AddressInput }) {
  const member = useMember();
  const client = useQueryClient();
  const [state, setState] = useState<"idle" | "saving" | "saved">("idle");
  const [error, setError] = useState("");
  async function save() {
    if (state !== "idle") return;
    setState("saving");
    setError("");
    try {
      await api("/api/customer/addresses", { method: "POST", body: address });
      setState("saved");
      void client.invalidateQueries({ queryKey: [member.id, "addresses"] });
    } catch (e) {
      setState("idle");
      setError((e as Error).message);
    }
  }
  if (state === "saved")
    return (
      <Notice tone="success">
        <p>{address.label} saved.</p>
      </Notice>
    );
  return (
    <Notice tone="warning">
      <p>The booking is made, but {address.label} wasn&apos;t saved.</p>
      {error && <p className="field-error">{error}</p>}
      <div className="button-row">
        <Button
          variant="secondary"
          small
          busy={state === "saving"}
          busyLabel="Saving…"
          onClick={save}
        >
          Save address
        </Button>
      </div>
    </Notice>
  );
}
