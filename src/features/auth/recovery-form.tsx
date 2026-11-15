"use client";
import Link from "next/link";
import { useUnsavedChanges } from "@/components/layout/unsaved-changes";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { recoverySchema, resetPasswordSchema } from "@/lib/api/contracts";
import { passwordChecks } from "@/lib/api/input-rules";
import { api } from "@/lib/api/client";
import { Button, ButtonLink } from "@/components/ui/button";
import { Field, PasswordField, PasswordRules } from "@/components/ui/form-controls";
import { carriedEmail, carryEmail } from "./email-handoff";

/** How long an emailed code lasts (renier-express auth-code.service.ts ttlMinutes). */
const CODE_MINUTES = 10;

const resetForm = resetPasswordSchema
  .omit({ email: true })
  .extend({ confirmPassword: z.string() })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type Step = "request" | "reset" | "done";

/**
 * Reset password in three steps on one page, as mobile does (Figma 35 to 37):
 * request a code, enter it with a new password, done. The backend's messages
 * never say whether an account exists.
 */
export function RecoveryForm() {
  const [step, setStep] = useState<Step>("request");
  const [email, setEmail] = useState("");
  const [acknowledgement, setAcknowledgement] = useState("");
  const [error, setError] = useState("");
  const [resend, setResend] = useState({ busy: false, message: "", failed: false });
  const heading = useRef<HTMLHeadingElement>(null);
  const alert = useRef<HTMLDivElement>(null);
  // The heading changes with the step; it takes focus after a move, not on load.
  const [moved, setMoved] = useState(false);
  const request = useForm({
    resolver: zodResolver(recoverySchema),
    defaultValues: { email: carriedEmail() },
  });
  const reset = useForm({
    resolver: zodResolver(resetForm),
    defaultValues: { code: "", newPassword: "", confirmPassword: "" },
  });
  useUnsavedChanges(
    step === "request" ? request.formState.isDirty : step === "reset" && reset.formState.isDirty,
  );
  const newPassword = useWatch({ control: reset.control, name: "newPassword" });

  useEffect(() => {
    if (moved) heading.current?.focus();
  }, [step, moved]);
  // A refusal (a wrong or expired code, which is also how the backend answers
  // a suspended account) is read out and takes focus, as on Sign in.
  useEffect(() => {
    if (error) alert.current?.focus();
  }, [error]);

  function go(next: Step) {
    setMoved(true);
    setError("");
    setStep(next);
  }

  const requestCode = request.handleSubmit(async (values) => {
    setError("");
    try {
      const result = await api<{ message: string }>("/api/auth/forgot-password", {
        method: "POST",
        body: values,
      });
      setEmail(values.email);
      carryEmail(values.email);
      setAcknowledgement(result.message);
      setResend({ busy: false, message: "", failed: false });
      reset.reset();
      go("reset");
    } catch (e) {
      setError((e as Error).message);
    }
  });

  async function sendAgain() {
    if (resend.busy) return;
    setResend({ busy: true, message: "", failed: false });
    try {
      const result = await api<{ message: string }>("/api/auth/forgot-password", {
        method: "POST",
        body: { email },
      });
      setResend({
        busy: false,
        message: result.message || `We sent a new code to ${email}.`,
        failed: false,
      });
    } catch (e) {
      setResend({ busy: false, message: (e as Error).message, failed: true });
    }
  }

  const setNewPassword = reset.handleSubmit(async ({ code, newPassword: password }) => {
    setError("");
    try {
      await api<{ message: string }>("/api/auth/reset-password", {
        method: "POST",
        body: { email, code, newPassword: password },
      });
      reset.reset();
      go("done");
    } catch (e) {
      setError((e as Error).message);
    }
  });

  const problem = error && (
    <div ref={alert} tabIndex={-1} className="notice notice-danger" role="alert">
      {error}
    </div>
  );

  if (step === "done")
    return (
      <div className="form auth-form">
        <div className="auth-head">
          <h1 ref={heading} tabIndex={-1}>
            Password updated
          </h1>
          <p className="muted">
            Other devices have been signed out. Sign in with your new password.
          </p>
        </div>
        <ButtonLink href="/login" block>
          Sign in
        </ButtonLink>
      </div>
    );

  if (step === "reset")
    return (
      <form noValidate className="form auth-form" onSubmit={setNewPassword}>
        <div className="auth-head">
          <h1 ref={heading} tabIndex={-1}>
            Enter the code
          </h1>
          <p className="muted">{acknowledgement}</p>
          <p className="muted">
            Sent to {email}. The code expires in {CODE_MINUTES} minutes.
          </p>
        </div>
        {problem}
        <Field
          id="reset-code"
          label="6-digit code"
          markRequired
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          error={reset.formState.errors.code?.message}
          {...reset.register("code")}
        />
        <div className="auth-inline-links">
          <span className="muted">Didn&apos;t get it?</span>
          <Button
            variant="text"
            small
            busy={resend.busy}
            busyLabel="Sending…"
            onClick={() => void sendAgain()}
          >
            Send a new code
          </Button>
          <Button
            variant="text"
            small
            onClick={() => {
              request.reset({ email });
              go("request");
            }}
          >
            Use a different email
          </Button>
        </div>
        {resend.message && (
          <p
            className={resend.failed ? "field-error" : "status-line"}
            role={resend.failed ? "alert" : "status"}
          >
            {resend.message}
          </p>
        )}
        <PasswordField
          id="reset-new-password"
          label="New password"
          markRequired
          autoComplete="new-password"
          hint={<PasswordRules id="reset-password-rules" rules={passwordChecks(newPassword)} />}
          error={reset.formState.errors.newPassword?.message}
          {...reset.register("newPassword")}
        />
        <PasswordField
          id="reset-confirm-password"
          label="Confirm new password"
          toggleName="confirmation"
          markRequired
          autoComplete="new-password"
          error={reset.formState.errors.confirmPassword?.message}
          {...reset.register("confirmPassword")}
        />
        <Button type="submit" block busy={reset.formState.isSubmitting} busyLabel="Updating…">
          Set new password
        </Button>
      </form>
    );

  return (
    <form noValidate className="form auth-form" onSubmit={requestCode}>
      <div className="auth-head">
        <h1 ref={heading} tabIndex={-1}>
          Reset password
        </h1>
        <p className="muted">
          Enter the email you registered with. We&apos;ll send a 6-digit code to reset your
          password.
        </p>
      </div>
      {problem}
      <Field
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        error={request.formState.errors.email?.message}
        {...request.register("email")}
      />
      <Button type="submit" block busy={request.formState.isSubmitting} busyLabel="Sending…">
        Send code
      </Button>
      <p className="auth-foot">
        <Link className="text-link" href="/login">
          Back to sign in
        </Link>
      </p>
    </form>
  );
}
