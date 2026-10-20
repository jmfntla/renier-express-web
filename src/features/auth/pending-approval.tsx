"use client";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { api } from "@/lib/api/client";
import { useMember } from "./member-session";
import { EmailConfirmationReminder } from "@/features/profile/email-confirmation";
export function PendingApproval() {
  const profile = useMember();
  const client = useQueryClient();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <section className="card pending-card">
      <span className="status-badge pending">Pending verification</span>
      <h1>Registration submitted</h1>
      <p className="muted">
        Your DCPH membership is being reviewed. Booking access will open after approval.
      </p>
      {error && (
        <p role="alert" className="field-error">
          {error}
        </p>
      )}
      <button
        className="button secondary"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError("");
          try {
            const data = await api("/api/auth/session");
            client.setQueryData([profile.id, "session"], data);
            router.refresh();
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      >
        {busy ? "Checking..." : "Check status"}
      </button>
      <EmailConfirmationReminder />
    </section>
  );
}
