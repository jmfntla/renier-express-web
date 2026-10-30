"use client";
import { useUnsavedChanges } from "@/components/layout/unsaved-changes";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { changePasswordSchema } from "@/lib/api/contracts";
import { passwordChecks } from "@/lib/api/input-rules";
import { announceSessionChange } from "@/lib/api/client";
import { DirectSignOut } from "@/features/auth/logout-button";
import { Button } from "@/components/ui/button";
import { PasswordField, PasswordRules } from "@/components/ui/form-controls";
import { useAccountWrite } from "./account-write";

/**
 * Password (Figma 41). The new password shows the rules as they are met. The
 * backend rotates this browser's session and signs out the other devices.
 */
export function PasswordRow({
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
  const write = useAccountWrite();
  const [confirmation, setConfirmation] = useState("");
  const [mismatch, setMismatch] = useState("");
  const [status, setStatus] = useState("");
  const [lost, setLost] = useState(false);
  const form = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "" },
  });
  const isDirty = open && !lost && (form.formState.isDirty || confirmation !== "");
  const disableGuard = useUnsavedChanges(isDirty);
  useEffect(() => onDirty(isDirty), [isDirty, onDirty]);
  const newPassword = useWatch({ control: form.control, name: "newPassword" });

  function close() {
    form.reset();
    setConfirmation("");
    setMismatch("");
    onDirty(false);
    onClose();
  }

  return (
    <div className="security-row" id="password">
      <div className="security-row-head">
        <div>
          <p className="field-label">Password</p>
          <p className="security-value" aria-hidden="true">
            ••••••••
          </p>
        </div>
        {!open && !lost && (
          <Button
            variant="secondary"
            onClick={() => {
              setStatus("");
              onOpen();
            }}
          >
            Change password
          </Button>
        )}
      </div>
      {lost && (
        <div className="notice notice-warning" role="alert">
          <p>Your password may have changed. Sign in again with the new password to check.</p>
          <DirectSignOut
            label="Sign in again"
            destination="/login?returnTo=%2Fmember%2Fprofile"
            variant="secondary"
          />
        </div>
      )}
      {open && !lost && (
        <form
          noValidate
          className="security-panel form"
          onSubmit={(event) => {
            void form.handleSubmit(async (values) => {
              if (values.newPassword !== confirmation) {
                setMismatch("Passwords do not match.");
                document.getElementById("confirm-password")?.focus();
                return;
              }
              setMismatch("");
              // No read can tell whether a password changed, so a lost response
              // is checked by signing in again.
              const result = await write.run("change-password", "POST", values, {
                onLost: () => {
                  form.reset();
                  setConfirmation("");
                  setLost(true);
                },
              });
              if (!result) return;
              close();
              setStatus("Password changed. You're still signed in here.");
              disableGuard(announceSessionChange);
            })(event);
          }}
        >
          <PasswordField
            id="current-password"
            label="Current password"
            markRequired
            autoComplete="current-password"
            disabled={write.busy}
            error={form.formState.errors.currentPassword?.message}
            {...form.register("currentPassword")}
          />
          <PasswordField
            id="new-password"
            label="New password"
            markRequired
            autoComplete="new-password"
            disabled={write.busy}
            hint={<PasswordRules id="new-password-rules" rules={passwordChecks(newPassword)} />}
            error={form.formState.errors.newPassword?.message}
            {...form.register("newPassword")}
          />
          <PasswordField
            id="confirm-password"
            label="Confirm new password"
            toggleName="confirmation"
            markRequired
            autoComplete="new-password"
            disabled={write.busy}
            value={confirmation}
            error={mismatch}
            onChange={(event) => {
              setConfirmation(event.target.value);
              setMismatch("");
            }}
          />
          {write.error && (
            <p className="field-error" role="alert">
              {write.error}
            </p>
          )}
          <div className="button-row">
            <Button type="submit" busy={write.busy} busyLabel="Updating…">
              Update password
            </Button>
            <Button variant="text" disabled={write.busy} onClick={close}>
              Cancel
            </Button>
          </div>
          <p className="muted type-small">
            You will stay signed in here and be signed out on other devices.
          </p>
        </form>
      )}
      <p className="status-line" role="status">
        {status}
      </p>
    </div>
  );
}
