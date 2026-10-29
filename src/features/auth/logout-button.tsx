"use client";
import { useConfirmNavigation } from "@/components/layout/unsaved-changes";
import { localPushCleanup, pushLock } from "@/lib/push/browser";
import { useRef, useState } from "react";
import { api, announceSessionChange } from "@/lib/api/client";
import { sessionLock } from "@/lib/session/browser";
import { Button } from "@/components/ui/button";
import { Dialog, DialogActions } from "@/components/ui/dialog";

function useSignOut(destination = "/login") {
  const confirmNavigation = useConfirmNavigation();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function signOut() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await sessionLock(() =>
        pushLock(async () => {
          await localPushCleanup();
          await api("/api/auth/logout", { method: "POST" });
        }),
      );
      announceSessionChange();
      window.location.replace(destination);
    } catch (e) {
      setError((e as Error).message);
      pending.current = false;
      setBusy(false);
    }
  }
  return { signOut: () => confirmNavigation(() => void signOut()), busy, error, setError };
}

/**
 * Sign out from the account menu. It asks first, as the mobile app does
 * (member_profile_screen.dart).
 */
export function LogoutButton({ className = "menu-item" }: { className?: string }) {
  const { signOut, busy, error, setError } = useSignOut();
  const [open, setOpen] = useState(false);
  const stay = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        type="button"
        className={className}
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        Sign out
      </button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        busy={busy}
        title="Sign out?"
        description={<p className="muted">You will be signed out on this browser.</p>}
        initialFocus={stay}
      >
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <DialogActions>
          <Button ref={stay} variant="secondary" disabled={busy} onClick={() => setOpen(false)}>
            Stay signed in
          </Button>
          <Button busy={busy} busyLabel="Signing out…" onClick={signOut}>
            Sign out
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}

/**
 * Sign out straight away, where it is the only way forward: the rejected page,
 * or checking a password change whose result is unknown.
 */
export function DirectSignOut({
  label = "Sign out",
  destination,
  variant,
  block,
}: {
  label?: string;
  destination?: string;
  variant?: "primary" | "secondary";
  block?: boolean;
}) {
  const { signOut, busy, error } = useSignOut(destination);
  return (
    <>
      {error && (
        <p className="field-error" role="alert">
          {error}
        </p>
      )}
      <Button
        variant={variant}
        block={block}
        busy={busy}
        busyLabel="Signing out…"
        onClick={signOut}
      >
        {label}
      </Button>
    </>
  );
}
