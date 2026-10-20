"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMember } from "@/features/auth/member-session";
import { api, announceSessionChange, ClientError } from "@/lib/api/client";
import { sessionLock } from "@/lib/session/browser";
import { profileInputSchema, changePasswordSchema, type MemberProfile } from "@/lib/api/contracts";
import { Field, PasswordField, FormMessage } from "@/components/ui/form-controls";
import { ChangeEmailCard } from "./change-email-card";
import { EmailConfirmationReminder } from "./email-confirmation";
import { DirectSignOut } from "@/features/auth/logout-button";
import { ProfileOverview } from "./profile-overview";

// What a write was meant to do, kept when its response was lost so a fresh
// read of the account can tell whether it happened.
type UnconfirmedChange =
  | { kind: "profile"; fullName: string; contactNumber: string }
  | { kind: "email-request"; email: string }
  | { kind: "email-confirm"; email: string }
  | { kind: "password" };

type SaveRequest = {
  path: string;
  method: string;
  body?: unknown;
  /** Lock the forms and offer a check if the response is lost. */
  unconfirmed?: UnconfirmedChange;
};

function matchesSavedProfile(change: UnconfirmedChange, profile: MemberProfile) {
  switch (change.kind) {
    case "profile":
      return profile.fullName === change.fullName && profile.contactNumber === change.contactNumber;
    case "email-request":
      return profile.pendingEmail?.toLowerCase() === change.email || profile.email === change.email;
    case "email-confirm":
      return profile.email === change.email;
    case "password":
      return false;
  }
}

export function ProfileSettings() {
  const member = useMember();
  const query = useQueryClient();
  const router = useRouter();
  const saving = useRef(false);
  const unconfirmed = useRef<UnconfirmedChange | null>(null);
  const [uncertain, setUncertain] = useState<UnconfirmedChange | null>(null);
  const recovery = useRef<HTMLElement>(null);
  useEffect(() => {
    if (uncertain) recovery.current?.focus();
  }, [uncertain]);
  const [requestPending, setRequestPending] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [confirm, setConfirm] = useState("");
  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (message) feedback.current?.focus();
  }, [message]);
  const [confirmError, setConfirmError] = useState("");
  const profile = useForm({
    resolver: zodResolver(profileInputSchema),
    defaultValues: { fullName: member.fullName, contactNumber: member.contactNumber },
  });
  const password = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "" },
  });
  const busy =
    !!uncertain ||
    requestPending ||
    profile.formState.isSubmitting ||
    password.formState.isSubmitting;
  async function checkSavedDetails() {
    const expected = unconfirmed.current;
    if (!expected || expected.kind === "password" || saving.current) return;
    saving.current = true;
    setRequestPending(true);
    setError("");
    try {
      await query.cancelQueries({ queryKey: [member.id, "session"] });
      const result = await query.fetchQuery({
        queryKey: [member.id, "session"],
        staleTime: 0,
        queryFn: ({ signal }) => api<{ profile: MemberProfile }>("/api/auth/session", { signal }),
      });
      if (result.profile.id !== member.id) throw new Error("Sign in again to check your account.");
      if (!matchesSavedProfile(expected, result.profile)) {
        setError(
          "Your saved details do not yet match this change. Wait, then check again before making another change.",
        );
        return;
      }
      unconfirmed.current = null;
      setUncertain(null);
      setMessage("Your saved details match the change. You can continue editing.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      saving.current = false;
      setRequestPending(false);
    }
  }
  /** Sends one account write. Returns the response, or undefined when it failed. */
  async function save<T>({ path, method, body, unconfirmed: change }: SaveRequest) {
    if (saving.current || unconfirmed.current) return undefined;
    saving.current = true;
    setRequestPending(true);
    setError("");
    setMessage("");
    try {
      await query.cancelQueries();
      const send = () => api<T>(`/api/customer/me/${path}`, { method, body });
      const result = path === "change-password" ? await sessionLock(send) : await send();
      await query.invalidateQueries({ queryKey: [member.id, "session"] });
      // Password rotation changes the HttpOnly cookie, not server-rendered profile
      // fields. Starting an RSC refresh here races the session broadcast reload
      // or a queued sign-out in another tab, surfacing an aborted response as an
      // uncaught React error.
      if (path !== "change-password") router.refresh();
      return result;
    } catch (e) {
      const lost = !(e instanceof ClientError) || e.status === 0 || e.status >= 500;
      if (lost && change) {
        unconfirmed.current = change;
        setUncertain(change);
        if (change.kind === "password") {
          password.reset();
          setConfirm("");
        }
      } else setError((e as Error).message);
      return undefined;
    } finally {
      saving.current = false;
      setRequestPending(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <div>
          <h1>Profile</h1>
          <p className="muted">{member.email}</p>
        </div>
        <span
          className={`status-badge ${member.registrationStatus === "approved" ? "approved" : "pending"}`}
        >
          {member.registrationStatus === "approved" ? "Verified member" : "Pending verification"}
        </span>
      </div>
      <EmailConfirmationReminder />
      <ProfileOverview />
      {uncertain && (
        <section
          ref={recovery}
          tabIndex={-1}
          className="notice"
          aria-labelledby="profile-recovery-title"
        >
          <h2 id="profile-recovery-title">Change not confirmed</h2>
          <p>
            {uncertain.kind === "password"
              ? "Your password may have changed. Sign in again with the new password to check. Do not submit another password change before checking."
              : "Your change may have been saved. Check your saved details before submitting another change."}
          </p>
          {uncertain.kind === "password" ? (
            <DirectSignOut
              label="Sign in again"
              destination="/login?returnTo=%2Fmember%2Fprofile"
              variant="secondary"
            />
          ) : (
            <button
              type="button"
              className="button secondary"
              disabled={requestPending}
              onClick={checkSavedDetails}
            >
              {requestPending ? "Checking saved details..." : "Check saved details"}
            </button>
          )}
        </section>
      )}
      {error && <FormMessage>{error}</FormMessage>}
      {message && (
        <div ref={feedback} tabIndex={-1}>
          <FormMessage success>{message}</FormMessage>
        </div>
      )}
      {member.registrationStatus === "approved" && (
        <div className="actions section-gap">
          <Link className="text-link" href="/member/saved-addresses">
            Saved addresses
          </Link>
          <Link className="text-link" href="/member/notification-preferences">
            Notification preferences
          </Link>
        </div>
      )}
      <div className="settings-grid">
        <section className="card">
          <h2>Personal details</h2>
          <form
            noValidate
            className="form-stack"
            onSubmit={(event) => {
              void profile.handleSubmit(async (values) => {
                const saved = await save({
                  path: "profile",
                  method: "PATCH",
                  body: values,
                  unconfirmed: { kind: "profile", ...values },
                });
                if (saved) setMessage("Profile updated.");
              })(event);
            }}
          >
            <Field
              id="fullName"
              label="Full name"
              autoComplete="name"
              error={profile.formState.errors.fullName?.message}
              {...profile.register("fullName")}
            />
            <Field
              id="contactNumber"
              label="Mobile number"
              type="tel"
              autoComplete="tel"
              error={profile.formState.errors.contactNumber?.message}
              {...profile.register("contactNumber")}
            />
            <button type="submit" className="button" disabled={busy}>
              Save changes
            </button>
          </form>
        </section>
        <ChangeEmailCard
          currentEmail={member.email}
          pendingEmail={member.pendingEmail ?? undefined}
          disabled={busy}
          onRequest={async (values) => {
            const email = values.newEmail.trim().toLowerCase();
            const result = await save<{ message: string }>({
              path: "change-email",
              method: "POST",
              body: values,
              unconfirmed: { kind: "email-request", email },
            });
            if (result) setMessage(result.message);
            return Boolean(result);
          }}
          onConfirm={async (code, pendingEmail) => {
            const result = await save<{ message: string }>({
              path: "change-email/confirm",
              method: "POST",
              body: { code },
              unconfirmed: { kind: "email-confirm", email: pendingEmail },
            });
            if (result) setMessage("Email updated.");
            return Boolean(result);
          }}
          onCancel={async () => {
            // Cancelling is safe to repeat, so a lost response just shows the error.
            const result = await save({ path: "change-email", method: "DELETE" });
            if (result) setMessage("Email change cancelled.");
          }}
        />
        <section className="card">
          <h2>Change password</h2>
          <form
            noValidate
            className="form-stack"
            onSubmit={(event) => {
              void password.handleSubmit(async (v) => {
                if (v.newPassword !== confirm) {
                  setError("");
                  setMessage("");
                  setConfirmError("Passwords do not match.");
                  document.getElementById("confirm-password")?.focus();
                  return;
                }
                setConfirmError("");
                const saved = await save({
                  path: "change-password",
                  method: "POST",
                  body: v,
                  unconfirmed: { kind: "password" },
                });
                if (saved) {
                  setMessage("Password updated. Other devices have been signed out.");
                  password.reset();
                  setConfirm("");
                  announceSessionChange();
                }
              })(event);
            }}
          >
            <PasswordField
              id="current-password"
              label="Current password"
              autoComplete="current-password"
              error={password.formState.errors.currentPassword?.message}
              {...password.register("currentPassword")}
            />
            <PasswordField
              id="new-password"
              label="New password"
              autoComplete="new-password"
              error={password.formState.errors.newPassword?.message}
              {...password.register("newPassword")}
            />
            <PasswordField
              id="confirm-password"
              label="Confirm new password"
              autoComplete="new-password"
              value={confirm}
              error={confirmError}
              onChange={(e) => {
                setConfirm(e.target.value);
                setConfirmError("");
              }}
            />
            <small className="muted">
              At least 8 characters, with uppercase, lowercase, a number and a symbol. Your other
              devices will be signed out.
            </small>
            <button type="submit" className="button secondary" disabled={busy}>
              Update password
            </button>
          </form>
        </section>
      </div>
    </>
  );
}
