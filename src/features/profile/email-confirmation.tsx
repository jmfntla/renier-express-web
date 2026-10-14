"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useMember } from "@/features/auth/member-session";
import { api } from "@/lib/api/client";
import { emailCodeSchema } from "@/lib/api/contracts";
import { Field, FormMessage } from "@/components/ui/form-controls";

// renier-express mails a code at registration. Confirming is not required to
// sign in or book, so this is a reminder, as in the mobile app.

/** Shown while GET /me reports the account email as unconfirmed. */
export function EmailConfirmationNotice() {
  const member = useMember();
  if (member.emailVerifiedAt !== null) return null;
  return (
    <section className="notice section-gap" aria-labelledby="email-confirmation-title">
      <h2 id="email-confirmation-title">Confirm your email</h2>
      <p>Enter the 6-digit code we sent to {member.email}.</p>
      <Link className="text-link" href="/member/confirm-email">
        Confirm email
      </Link>
    </section>
  );
}

export function ConfirmEmailForm() {
  const member = useMember();
  const query = useQueryClient();
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [resending, setResending] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const form = useForm({ resolver: zodResolver(emailCodeSchema), defaultValues: { code: "" } });
  useEffect(() => {
    if (confirmed) heading.current?.focus();
  }, [confirmed]);

  if (confirmed || member.emailVerifiedAt) {
    return (
      <section className="card form-stack narrow-card" aria-labelledby="confirm-email-title">
        <h1 id="confirm-email-title" ref={heading} tabIndex={-1}>
          Email confirmed
        </h1>
        <p>{member.email} is confirmed.</p>
        <Link className="button" href="/member">
          Go to Home
        </Link>
      </section>
    );
  }

  const busy = form.formState.isSubmitting || resending;
  async function resend() {
    if (busy) return;
    setResending(true);
    setError("");
    setMessage("");
    try {
      const result = await api<{ message: string }>("/api/customer/me/resend-verification", {
        method: "POST",
      });
      setMessage(result.message);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setResending(false);
    }
  }

  return (
    <section className="card narrow-card" aria-labelledby="confirm-email-title">
      <h1 id="confirm-email-title">Confirm your email</h1>
      <form
        noValidate
        className="form-stack"
        onSubmit={form.handleSubmit(async ({ code }) => {
          setError("");
          setMessage("");
          try {
            await api("/api/customer/me/verify-email", { method: "POST", body: { code } });
            await query.invalidateQueries({ queryKey: [member.id, "session"] });
            setConfirmed(true);
          } catch (e) {
            setError((e as Error).message);
          }
        })}
      >
        <p className="muted">
          Enter the 6-digit code we sent to <strong>{member.email}</strong>. Codes expire after 10
          minutes.
        </p>
        {error && <FormMessage>{error}</FormMessage>}
        {message && <FormMessage success>{message}</FormMessage>}
        <Field
          id="confirm-email-code"
          label="6-digit code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          error={form.formState.errors.code?.message}
          {...form.register("code")}
        />
        <button type="submit" className="button" disabled={busy}>
          {form.formState.isSubmitting ? "Confirming..." : "Confirm email"}
        </button>
        <button type="button" className="button secondary" disabled={busy} onClick={resend}>
          {resending ? "Sending..." : "Send another code"}
        </button>
      </form>
    </section>
  );
}
