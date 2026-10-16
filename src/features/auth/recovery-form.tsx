"use client";
import { useEffect, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import * as z from "zod";
import { recoverySchema, resetPasswordSchema } from "@/lib/api/contracts";
import { api } from "@/lib/api/client";
import { Field, FormMessage, PasswordField } from "@/components/ui/form-controls";

// Same two steps as the mobile app: request a code by email, then use it to set
// a new password. The backend's messages never reveal whether an account exists.
const resetForm = resetPasswordSchema
  .omit({ email: true })
  .extend({ confirmPassword: z.string() })
  .refine((values) => values.newPassword === values.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type Step = "request" | "reset" | "done";

export function RecoveryForm() {
  const [step, setStep] = useState<Step>("request");
  const [email, setEmail] = useState("");
  const [acknowledgement, setAcknowledgement] = useState("");
  const [error, setError] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const request = useForm({
    resolver: zodResolver(recoverySchema),
    defaultValues: { email: "" },
  });
  const reset = useForm({
    resolver: zodResolver(resetForm),
    defaultValues: { code: "", newPassword: "", confirmPassword: "" },
  });

  useEffect(() => {
    if (step !== "request") heading.current?.focus();
  }, [step]);

  const requestCode = request.handleSubmit(async (values) => {
    setError("");
    try {
      const result = await api<{ message: string }>("/api/auth/forgot-password", {
        method: "POST",
        body: values,
      });
      setEmail(values.email);
      setAcknowledgement(result.message);
      reset.reset();
      setStep("reset");
    } catch (e) {
      setError((e as Error).message);
    }
  });

  const setNewPassword = reset.handleSubmit(async ({ code, newPassword }) => {
    setError("");
    try {
      const result = await api<{ message: string }>("/api/auth/reset-password", {
        method: "POST",
        body: { email, code, newPassword },
      });
      setAcknowledgement(result.message);
      reset.reset();
      setStep("done");
    } catch (e) {
      setError((e as Error).message);
    }
  });

  function startOver() {
    setError("");
    setAcknowledgement("");
    reset.reset();
    request.reset({ email });
    setStep("request");
  }

  if (step === "done") {
    return (
      <div className="form-stack">
        <h2 ref={heading} tabIndex={-1}>
          Password updated
        </h2>
        <FormMessage success>{acknowledgement}</FormMessage>
        <p className="muted">Other devices have been signed out.</p>
        <Link href="/login" className="button full-width">
          Back to sign in
        </Link>
      </div>
    );
  }

  if (step === "reset") {
    return (
      <form noValidate className="form-stack" onSubmit={setNewPassword}>
        <h2 ref={heading} tabIndex={-1}>
          Check your email
        </h2>
        <FormMessage success>{acknowledgement}</FormMessage>
        {error && <FormMessage>{error}</FormMessage>}
        <Field
          id="reset-code"
          label="6-digit code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={7}
          error={reset.formState.errors.code?.message}
          {...reset.register("code")}
        />
        <PasswordField
          id="reset-new-password"
          label="New password"
          autoComplete="new-password"
          error={reset.formState.errors.newPassword?.message}
          {...reset.register("newPassword")}
        />
        <PasswordField
          id="reset-confirm-password"
          label="Confirm new password"
          autoComplete="new-password"
          error={reset.formState.errors.confirmPassword?.message}
          {...reset.register("confirmPassword")}
        />
        <small className="muted">
          At least 8 characters, with uppercase, lowercase, a number and a symbol.
        </small>
        <button type="submit" className="button full-width" disabled={reset.formState.isSubmitting}>
          {reset.formState.isSubmitting ? "Updating password..." : "Set new password"}
        </button>
        <button
          type="button"
          className="button secondary full-width"
          disabled={reset.formState.isSubmitting}
          onClick={startOver}
        >
          Request a new code
        </button>
        <Link href="/login" className="text-link">
          Back to sign in
        </Link>
      </form>
    );
  }

  return (
    <form noValidate className="form-stack" onSubmit={requestCode}>
      <p className="muted">
        Enter the email you registered with. We will send a 6-digit code to reset your password.
      </p>
      {error && <FormMessage>{error}</FormMessage>}
      <Field
        id="email"
        label="Email"
        type="email"
        autoComplete="email"
        error={request.formState.errors.email?.message}
        {...request.register("email")}
      />
      <button type="submit" className="button full-width" disabled={request.formState.isSubmitting}>
        {request.formState.isSubmitting ? "Sending code..." : "Send code"}
      </button>
      <Link href="/login" className="text-link">
        Back to sign in
      </Link>
    </form>
  );
}
