"use client";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import {
  disableBrowserPush,
  listenToPush,
  pushLock,
  registerBrowserPush,
  supportsPush,
  type PushStatus,
} from "@/lib/push/browser";
import { notificationDestination, parsePushData } from "@/lib/push/message";

type State = {
  status: PushStatus | null;
  supported: boolean;
  permission: NotificationPermission | "unsupported";
  busy: boolean;
  error: string;
  change: (enabled: boolean) => Promise<void>;
};
const Context = createContext<State | null>(null);
export function BrowserPushProvider({
  profileId,
  children,
}: {
  profileId: string;
  children: React.ReactNode;
}) {
  const client = useQueryClient();
  const [status, setStatus] = useState<PushStatus | null>(null),
    [supported, setSupported] = useState(false);
  const [permission, setPermission] = useState<State["permission"]>("unsupported"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [update, setUpdate] = useState<string | null>(null);
  const lock = useRef(false),
    seen = useRef(new Set<string>());
  useEffect(() => {
    let active = true;
    let dispose: (() => void) | undefined;
    let refreshing = false;
    let lastRefresh = 0;
    async function refresh() {
      if (refreshing || Date.now() - lastRefresh < 60000) return;
      refreshing = true;
      lastRefresh = Date.now();
      try {
        const available = supportsPush();
        if (active) {
          setSupported(available);
          setPermission(available ? Notification.permission : "unsupported");
        }
        const current = await api<PushStatus>("/api/push");
        if (!active) return;
        setStatus(current);
        if (!available) return;
        await pushLock(async () => {
          if (!active || !current.registered) return;
          if (Notification.permission !== "granted") {
            await disableBrowserPush(profileId, current);
            if (active) setStatus({ ...current, registered: false });
            return;
          }
          if (current.available && !(await registerBrowserPush(profileId, current, true)) && active)
            setStatus({ ...current, registered: false });
        });
        if (!active || !current.available || Notification.permission !== "granted") return;
        dispose?.();
        const stop = await listenToPush(current, async (payload) => {
          const data = parsePushData(payload.data);
          if (!data || data.profileId !== profileId || seen.current.has(data.eventId)) return;
          seen.current.add(data.eventId);
          if (seen.current.size > 100) seen.current.delete(seen.current.values().next().value!);
          try {
            const result = await api<{ destination: string }>("/api/push/validate", {
              method: "POST",
              body: data,
            });
            const destination = notificationDestination(result.destination);
            if (!active || !destination) return;
            setUpdate(destination);
            await client.invalidateQueries({ queryKey: [profileId, "notifications"] });
            await client.invalidateQueries({ queryKey: [profileId, "unread"] });
          } catch {
            /* Fail closed on stale session, wrong ownership or outage. Inbox remains available. */
          }
        });
        if (active) dispose = stop;
        else stop();
      } catch {
        if (active)
          setError("Browser notifications could not be refreshed. Your inbox is still available.");
      } finally {
        refreshing = false;
      }
    }
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      active = false;
      dispose?.();
      window.removeEventListener("focus", refresh);
    };
  }, [profileId, client, status?.registered]);
  async function change(enabled: boolean) {
    if (lock.current || !status) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      // Must happen directly in the click gesture, before waiting for a cross-tab lock.
      if (enabled && Notification.permission !== "granted") {
        const result = await Notification.requestPermission();
        setPermission(result);
        if (result !== "granted") return;
      }
      await pushLock(async () => {
        if (enabled) await registerBrowserPush(profileId, status);
        else await disableBrowserPush(profileId, status);
      });
      setStatus({ ...status, registered: enabled });
    } catch {
      setError(
        "The change could not be confirmed. Refresh this page before trying again. Your inbox is still available.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <Context value={{ status, supported, permission, busy, error, change }}>
      {update && (
        <div className="notice" role="status">
          You have a new account update.{" "}
          <Link href={update} onClick={() => setUpdate(null)}>
            Open update
          </Link>{" "}
          <button type="button" className="text-button" onClick={() => setUpdate(null)}>
            Dismiss
          </button>
        </div>
      )}
      {children}
    </Context>
  );
}
export function BrowserPushSettings() {
  const value = useContext(Context);
  if (!value) return null;
  const { status, supported, permission, busy, error, change } = value;
  return (
    <section
      className="card section-gap browser-push-settings"
      aria-labelledby="browser-push-title"
    >
      <h2 id="browser-push-title">This browser</h2>
      <p>
        Browser notifications apply only to this browser. Your account settings below also apply to
        your other devices.
      </p>
      {!status ? (
        <p role="status">Checking browser notifications...</p>
      ) : !status.available ? (
        <p>
          Push notifications in this browser are currently unavailable. You can still use your
          inbox.
        </p>
      ) : !supported ? (
        <p>
          This browser does not support push notifications. You can still use your inbox. On
          supported iPhones and iPads, add the website to your Home Screen and open it there.
        </p>
      ) : (
        <>
          <p role="status">
            {permission === "denied"
              ? "Notifications are blocked. Change this website's notification permission in browser settings to enable them."
              : status.registered
                ? "Notifications are enabled in this browser."
                : "Notifications are off in this browser."}
          </p>
          <button
            type="button"
            className="button secondary"
            disabled={busy || (permission === "denied" && !status.registered)}
            onClick={() => void change(!status.registered)}
          >
            {busy
              ? "Updating browser notifications..."
              : status.registered
                ? "Disable browser notifications"
                : "Enable notifications in this browser"}
          </button>
        </>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
