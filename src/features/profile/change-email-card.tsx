"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { changeEmailSchema, emailCodeSchema } from "@/lib/api/contracts";
import { Field, PasswordField } from "@/components/ui/form-controls";

type ChangeEmailValues = z.infer<typeof changeEmailSchema>;

// Two steps, as in the mobile app: the backend emails a code to the new
// address, and the email changes only when that code is entered here.
export function ChangeEmailCard({
  currentEmail,
  pendingEmail,
  disabled,
  onRequest,
  onConfirm,
  onCancel,
}: {
  currentEmail: string;
  pendingEmail?: string;
  disabled: boolean;
  onRequest: (values: ChangeEmailValues) => Promise<boolean>;
  onConfirm: (code: string, pendingEmail: string) => Promise<boolean>;
  onCancel: () => Promise<void>;
}) {
  const request = useForm({
    resolver: zodResolver(
      changeEmailSchema.refine((values) => values.newEmail !== currentEmail.toLowerCase(), {
        message: "Enter an email that differs from your current one.",
        path: ["newEmail"],
      }),
    ),
    defaultValues: { newEmail: "", currentPassword: "" },
  });
  const confirm = useForm({
    resolver: zodResolver(emailCodeSchema),
    defaultValues: { code: "" },
  });
  const working = disabled || request.formState.isSubmitting || confirm.formState.isSubmitting;

  if (pendingEmail) {
    return (
      <section className="card">
        <h2>Confirm your new email</h2>
        <form
          noValidate
          className="form-stack"
          onSubmit={(event) => {
            void confirm.handleSubmit(async ({ code }) => {
              if (await onConfirm(code, pendingEmail)) confirm.reset();
            })(event);
          }}
        >
          <p className="muted">
            Enter the 6-digit code we sent to <strong>{pendingEmail}</strong>. Your sign-in email
            stays {currentEmail} until you confirm.
          </p>
          <Field
            id="email-code"
            label="6-digit code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            error={confirm.formState.errors.code?.message}
            {...confirm.register("code")}
          />
          <button type="submit" className="button secondary" disabled={working}>
            Confirm new email
          </button>
          <button
            type="button"
            className="button secondary"
            disabled={working}
            onClick={() => {
              confirm.reset();
              void onCancel();
            }}
          >
            Use a different email
          </button>
        </form>
      </section>
    );
  }

  return (
    <section className="card">
      <h2>Change email</h2>
      <form
        noValidate
        className="form-stack"
        onSubmit={(event) => {
          void request.handleSubmit(async (values) => {
            if (await onRequest(values)) request.reset();
          })(event);
        }}
      >
        <Field
          id="newEmail"
          label="New email"
          type="email"
          autoComplete="email"
          error={request.formState.errors.newEmail?.message}
          {...request.register("newEmail")}
        />
        <PasswordField
          id="email-password"
          label="Current password"
          autoComplete="current-password"
          error={request.formState.errors.currentPassword?.message}
          {...request.register("currentPassword")}
        />
        <small className="muted">We will email a 6-digit code to the new address.</small>
        <button type="submit" className="button secondary" disabled={working}>
          Send code
        </button>
      </form>
    </section>
  );
}
