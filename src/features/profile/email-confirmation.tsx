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
import { Button } from "@/components/ui/button";

// renier-express mails a code at registration. Confirming is not required to
// sign in or book, so this is a reminder, as in the mobile app.

/**
 * Shown while GET /me reports the account email as unconfirmed, on Profile,
 * Home and the pending page (account-and-addresses.md §2.2). The code field is
 * inline; the compact variant (Home) opens it in place. Success stays on the
 * page and moves focus to the next heading.
 */
export function EmailConfirmationReminder({ compact = false }: { compact?: boolean }) {
  const member = useMember();
  const query = useQueryClient();
  const [expanded, setExpanded] = useState(!compact);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [resending, setResending] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const form = useForm({ resolver: zodResolver(emailCodeSchema), defaultValues: { code: "" } });
  const { setFocus } = form;
  useEffect(() => {
    if (expanded && compact) setFocus("code");
  }, [expanded, compact, setFocus]);

  if (confirmed)
    return (
      <p className="status-line success" role="status">
        Email confirmed.
      </p>
    );
  if (member.emailVerifiedAt !== null) return null;

  const busy = form.formState.isSubmitting || resending;
  async function resend() {
    if (busy) return;
    setResending(true);
    setError("");
    setMessage("");
    try {
      const result = await api<{ message?: string }>("/api/customer/me/resend-verification", {
        method: "POST",
      });
      setMessage(result.message || "A new code is on its way.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setResending(false);
    }
  }
  function focusNextHeading() {
    const section = document.getElementById("confirm-email");
    const headings = Array.from(document.querySelectorAll<HTMLElement>("main h1, main h2")).filter(
      (heading) => !section?.contains(heading),
    );
    const after = headings.find(
      (heading) =>
        section && section.compareDocumentPosition(heading) & Node.DOCUMENT_POSITION_FOLLOWING,
    );
    const target = after ?? headings[0];
    if (!target) return;
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus();
  }

  return (
    <section
      id="confirm-email"
      className="notice notice-info email-reminder"
      aria-labelledby="email-confirmation-title"
    >
      <h2 id="email-confirmation-title">Confirm your email</h2>
      <p>
        Until <strong>{member.email}</strong> is confirmed, you can&apos;t reset your own password
        if you forget it.
      </p>
      {!expanded ? (
        <div className="button-row">
          <Button small onClick={() => setExpanded(true)}>
            Confirm email
          </Button>
        </div>
      ) : (
        <form
          noValidate
          className="email-reminder-form"
          onSubmit={form.handleSubmit(async ({ code }) => {
            setError("");
            setMessage("");
            try {
              await api("/api/customer/me/verify-email", { method: "POST", body: { code } });
              setConfirmed(true);
              focusNextHeading();
              await query.invalidateQueries({ queryKey: [member.id, "session"] });
            } catch (e) {
              setError((e as Error).message);
            }
          })}
        >
          <Field
            id="confirm-email-code"
            label="6-digit code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            error={form.formState.errors.code?.message || error || undefined}
            {...form.register("code")}
          />
          <div className="button-row">
            <Button type="submit" busy={form.formState.isSubmitting} busyLabel="Confirming…">
              Confirm email
            </Button>
            <Button variant="text" disabled={busy} onClick={resend}>
              {resending ? "Sending…" : "Send another code"}
            </Button>
          </div>
          {message && (
            <p className="status-line" role="status">
              {message}
            </p>
          )}
        </form>
      )}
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
