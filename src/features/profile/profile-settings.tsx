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
import {
  profileInputSchema,
  changeEmailSchema,
  changePasswordSchema,
  type MemberProfile,
} from "@/lib/api/contracts";
import { Field, PasswordField, FormMessage } from "@/components/ui/form-controls";
import { ProfileOverview } from "./profile-overview";

type UnconfirmedChange =
  | { kind: "profile"; fullName: string; contactNumber: string }
  | { kind: "email"; email: string }
  | { kind: "password" };

export function ProfileSettings({ queryV1 = false }: { queryV1?: boolean }) {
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
  const email = useForm({
    resolver: zodResolver(changeEmailSchema),
    defaultValues: { newEmail: "", currentPassword: "" },
  });
  const password = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "" },
  });
  const busy =
    !!uncertain ||
    requestPending ||
    profile.formState.isSubmitting ||
    email.formState.isSubmitting ||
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
      const matches =
        expected.kind === "profile"
          ? result.profile.fullName === expected.fullName &&
            result.profile.contactNumber === expected.contactNumber
          : result.profile.email === expected.email;
      if (!matches) {
        setError(
          "Your saved details do not yet match this change. Wait, then check again before making another change.",
        );
        return;
      }
      if (expected.kind === "email") email.reset();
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
  async function save(path: string, values: unknown, method: string, label: string) {
    if (saving.current || unconfirmed.current) return false;
    saving.current = true;
    setRequestPending(true);
    setError("");
    setMessage("");
    try {
      await query.cancelQueries();
      if (path === "change-password")
        await sessionLock(() => api(`/api/customer/me/${path}`, { method, body: values }));
      else await api(`/api/customer/me/${path}`, { method, body: values });
      await query.invalidateQueries({ queryKey: [member.id, "session"] });
      setMessage(label);
      router.refresh();
      return true;
    } catch (e) {
      if (!(e instanceof ClientError) || e.status === 0 || e.status >= 500) {
        const change: UnconfirmedChange =
          path === "profile"
            ? { kind: "profile", ...profileInputSchema.parse(values) }
            : path === "change-email"
              ? {
                  kind: "email",
                  email: changeEmailSchema.parse(values).newEmail.trim().toLowerCase(),
                }
              : { kind: "password" };
        unconfirmed.current = change;
        setUncertain(change);
        if (change.kind === "password") {
          password.reset();
          setConfirm("");
        }
      } else setError((e as Error).message);
      return false;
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
      <ProfileOverview queryV1={queryV1} />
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
            <Link className="text-link" href="/login?returnTo=%2Fmember%2Fprofile">
              Sign in again
            </Link>
          ) : (
            <button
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
              void profile.handleSubmit((v) => save("profile", v, "PATCH", "Profile updated."))(
                event,
              );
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
            <button className="button" disabled={busy}>
              Save changes
            </button>
          </form>
        </section>
        <section className="card">
          <h2>Change email</h2>
          <form
            noValidate
            className="form-stack"
            onSubmit={(event) => {
              void email.handleSubmit(async (v) => {
                if (await save("change-email", v, "POST", "Email updated.")) email.reset();
              })(event);
            }}
          >
            <Field
              id="newEmail"
              label="New email"
              type="email"
              autoComplete="email"
              error={email.formState.errors.newEmail?.message}
              {...email.register("newEmail")}
            />
            <PasswordField
              id="email-password"
              label="Current password"
              autoComplete="current-password"
              error={email.formState.errors.currentPassword?.message}
              {...email.register("currentPassword")}
            />
            <button className="button secondary" disabled={busy}>
              Update email
            </button>
          </form>
        </section>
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
                if (
                  await save(
                    "change-password",
                    v,
                    "POST",
                    "Password updated. Other devices have been signed out.",
                  )
                ) {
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
              At least 6 characters. Your other devices will be signed out.
            </small>
            <button className="button secondary" disabled={busy}>
              Update password
            </button>
          </form>
        </section>
      </div>
    </>
  );
}
