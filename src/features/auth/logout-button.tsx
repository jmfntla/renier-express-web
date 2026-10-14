"use client";
import { localPushCleanup, pushLock } from "@/lib/push/browser";
import { useRef, useState } from "react";
import { api, announceSessionChange } from "@/lib/api/client";
import { sessionLock } from "@/lib/session/browser";
export function LogoutButton() {
  const dialog = useRef<HTMLDialogElement>(null);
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
      window.location.replace("/login");
    } catch (e) {
      setError((e as Error).message);
      pending.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="text-button"
        onClick={() => {
          setError("");
          dialog.current?.showModal();
        }}
      >
        Sign out
      </button>
      <dialog
        ref={dialog}
        aria-labelledby="logout-title"
        aria-describedby="logout-description"
        onCancel={(event) => {
          if (pending.current) event.preventDefault();
        }}
      >
        <h2 id="logout-title">Sign out?</h2>
        <p id="logout-description" className="muted">
          You will be signed out on this browser.
        </p>
        {error && <p role="alert">{error}</p>}
        <div className="actions">
          <button
            type="button"
            className="button secondary"
            onClick={() => dialog.current?.close()}
            disabled={busy}
          >
            Stay signed in
          </button>
          <button type="button" className="button" disabled={busy} onClick={signOut}>
            {busy ? "Signing out..." : "Sign out"}
          </button>
        </div>
      </dialog>
    </>
  );
}
