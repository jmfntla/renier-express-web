"use client";
import { useUnsavedChanges } from "@/components/layout/unsaved-changes";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { changeEmailSchema, emailCodeSchema } from "@/lib/api/contracts";
import { useMember } from "@/features/auth/member-session";
import { Button } from "@/components/ui/button";
import { Field, PasswordField } from "@/components/ui/form-controls";
import { useAccountWrite } from "./account-write";

/** How long an emailed code lasts (renier-express auth-code.service.ts ttlMinutes). */
const CODE_MINUTES = 10;

/**
 * Email: the current address, then the two steps mobile has (Figma 40). The
 * backend emails a code to the new address; the email changes only when that
 * code is entered. While a change waits for its code, step 2 always shows.
 */
export function EmailRow({
  open,
  onOpen,
  onClose,
  onDirty,
}: {
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
  onDirty: (dirty: boolean) => void;
}) {
  const member = useMember();
  const write = useAccountWrite();
  const [status, setStatus] = useState("");
  const pending = member.pendingEmail ?? undefined;
  const request = useForm({
    resolver: zodResolver(
      changeEmailSchema.refine((values) => values.newEmail !== member.email.toLowerCase(), {
        message: "Use a different email from your current one.",
        path: ["newEmail"],
      }),
    ),
    defaultValues: { newEmail: "", currentPassword: "" },
  });
  const confirm = useForm({ resolver: zodResolver(emailCodeSchema), defaultValues: { code: "" } });
  const isDirty = pending ? confirm.formState.isDirty : open && request.formState.isDirty;
  useUnsavedChanges(isDirty);
  useEffect(() => onDirty(isDirty), [isDirty, onDirty]);
  const locked = write.busy || write.uncertain;

  async function cancelChange(reopen: boolean) {
    // Cancelling is safe to repeat, so a lost response is just an error.
    const result = await write.run("change-email", "DELETE", undefined);
    if (!result) return;
    confirm.reset();
    setStatus(reopen ? "" : "Email change cancelled.");
    if (reopen) onOpen();
    else onClose();
  }

  const recovery = write.uncertain && (
    <div className="notice notice-warning" role="alert">
      <p>We couldn&apos;t confirm whether this was saved.</p>
      <Button
        variant="secondary"
        small
        busy={write.busy}
        busyLabel="Checking…"
        onClick={() => void write.check()}
      >
        Check if it was saved
      </Button>
    </div>
  );

  return (
    <div className="security-row" id="email">
      <div className="security-row-head">
        <div>
          <p className="field-label">Email</p>
          <p className="security-value">
            {member.email}
            {member.emailVerifiedAt && (
              <span className="status-chip" data-role="success">
                Confirmed
              </span>
            )}
          </p>
        </div>
        {!pending && !open && (
          <Button variant="secondary" onClick={onOpen}>
            Change email
          </Button>
        )}
      </div>
      {pending ? (
        <form
          noValidate
          className="security-panel form"
          onSubmit={(event) => {
            void confirm.handleSubmit(async ({ code }) => {
              const result = await write.run(
                "change-email/confirm",
                "POST",
                { code },
                {
                  matches: (profile) => profile.email === pending,
                },
              );
              if (!result) return;
              confirm.reset();
              setStatus("Email updated.");
              onClose();
            })(event);
          }}
        >
          <p className="muted type-small">Step 2 of 2 · Confirm your new email</p>
          <p>
            Enter the 6-digit code we sent to <strong>{pending}</strong>. Your email changes only
            after you confirm.
          </p>
          <Field
            id="email-code"
            label="6-digit code"
            markRequired
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            disabled={locked}
            hint={`The code expires in ${CODE_MINUTES} minutes.`}
            error={confirm.formState.errors.code?.message}
            {...confirm.register("code")}
          />
          {write.error && (
            <p className="field-error" role="alert">
              {write.error}
            </p>
          )}
          {recovery}
          <div className="button-row">
            <Button
              type="submit"
              busy={write.busy && !write.uncertain}
              busyLabel="Confirming…"
              disabled={write.uncertain}
            >
              Confirm new email
            </Button>
            <Button variant="text" disabled={locked} onClick={() => void cancelChange(true)}>
              Use a different email
            </Button>
            <Button variant="text" disabled={locked} onClick={() => void cancelChange(false)}>
              Cancel email change
            </Button>
          </div>
        </form>
      ) : (
        open && (
          <form
            noValidate
            className="security-panel form"
            onSubmit={(event) => {
              void request.handleSubmit(async (values) => {
                const email = values.newEmail.trim().toLowerCase();
                const result = await write.run<{ message: string }>(
                  "change-email",
                  "POST",
                  values,
                  { matches: (profile) => profile.pendingEmail?.toLowerCase() === email },
                );
                if (!result) return;
                request.reset();
                onDirty(false);
                setStatus("");
              })(event);
            }}
          >
            <Field
              id="new-email"
              label="New email"
              markRequired
              type="email"
              autoComplete="email"
              disabled={locked}
              error={request.formState.errors.newEmail?.message}
              {...request.register("newEmail")}
            />
            <PasswordField
              id="email-password"
              label="Password"
              markRequired
              autoComplete="current-password"
              disabled={locked}
              hint="The password you sign in with, to confirm it's you."
              error={request.formState.errors.currentPassword?.message}
              {...request.register("currentPassword")}
            />
            {write.error && (
              <p className="field-error" role="alert">
                {write.error}
              </p>
            )}
            {recovery}
            <div className="button-row">
              <Button
                type="submit"
                busy={write.busy && !write.uncertain}
                busyLabel="Sending…"
                disabled={write.uncertain}
              >
                Send confirmation code
              </Button>
              <Button
                variant="text"
                disabled={write.busy}
                onClick={() => {
                  request.reset();
                  onDirty(false);
                  onClose();
                }}
              >
                Cancel
              </Button>
            </div>
            <p className="muted type-small">
              We&apos;ll email a 6-digit code to the new address. You keep signing in with{" "}
              {member.email} until you confirm.
            </p>
          </form>
        )
      )}
      <p className="status-line" role="status">
        {status}
      </p>
    </div>
  );
}
