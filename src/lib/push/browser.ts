"use client";
import { api } from "@/lib/api/client";
import type { FirebaseOptions } from "firebase/app";
import type { MessagePayload } from "firebase/messaging";
export type PushStatus = {
  profileId?: string;
  available: boolean;
  registered: boolean;
  config?: FirebaseOptions;
  vapidKey?: string;
};
const scope = "/push/";
export function supportsPush() {
  return (
    window.isSecureContext &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    Boolean(navigator.locks)
  );
}
export async function pushLock<T>(action: () => Promise<T>): Promise<T> {
  return navigator.locks
    ? await navigator.locks.request("renier-browser-push", action)
    : await action();
}
async function messaging(status: PushStatus) {
  if (!status.config) throw new Error("Browser notifications are currently unavailable.");
  const [{ getApps, initializeApp }, sdk] = await Promise.all([
    import("firebase/app"),
    import("firebase/messaging"),
  ]);
  if (!(await sdk.isSupported()))
    throw new Error("Push notifications are not supported in this browser.");
  const app =
    getApps().find((app) => app.name === "renier-web-push") ??
    initializeApp(status.config, "renier-web-push");
  return { sdk, instance: sdk.getMessaging(app) };
}
async function assertCurrentAccount(profileId: string) {
  const current = await api<PushStatus>("/api/push");
  if (current.profileId !== profileId)
    throw new Error(
      "Your account changed. Refresh this page before changing browser notifications.",
    );
  return current;
}
export async function registerBrowserPush(profileId: string, status: PushStatus, renewal = false) {
  const current = await assertCurrentAccount(profileId);
  if (renewal && !current.registered) return false;
  if (!supportsPush() || Notification.permission !== "granted")
    throw new Error("Allow notifications in your browser settings first.");
  const { sdk, instance } = await messaging(status);
  const registration = await navigator.serviceWorker.register("/push/worker.js", {
    scope,
    updateViaCache: "none",
  });
  if (!registration.active) {
    const worker = registration.installing ?? registration.waiting;
    if (!worker) throw new Error("The notification worker could not start.");
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(
        () => finish(new Error("The notification worker took too long to start.")),
        15000,
      );
      function finish(error?: Error) {
        clearTimeout(timer);
        worker!.removeEventListener("statechange", changed);
        if (error) reject(error);
        else resolve();
      }
      function changed() {
        if (worker!.state === "activated") finish();
        else if (worker!.state === "redundant")
          finish(new Error("The notification worker could not start."));
      }
      worker.addEventListener("statechange", changed);
      changed();
    });
  }
  const token = await sdk.getToken(instance, {
    vapidKey: status.vapidKey,
    serviceWorkerRegistration: registration,
  });
  if (!token) throw new Error("Could not register browser notifications. Please try again.");
  try {
    await api("/api/push", { method: "POST", body: { token, profileId } });
  } catch (error) {
    await sdk.deleteToken(instance).catch(() => false);
    throw error;
  }
  return true;
}
export async function localPushCleanup(status?: PushStatus) {
  if (!("serviceWorker" in navigator)) return;
  const registration = await navigator.serviceWorker.getRegistration(scope);
  if (!registration || registration.scope !== new URL(scope, window.location.origin).href) return;
  for (const notification of await registration.getNotifications()) notification.close();
  const configuration = status ?? (await api<PushStatus>("/api/push").catch(() => null));
  if (configuration?.config) {
    const { sdk, instance } = await messaging(configuration);
    await sdk.deleteToken(instance);
  }
  const subscription = await registration.pushManager.getSubscription();
  if (subscription && !(await subscription.unsubscribe()))
    throw new Error("Browser notifications could not be disconnected. Please try again.");
  await registration.unregister();
}
export async function disableBrowserPush(profileId: string, status?: PushStatus) {
  await assertCurrentAccount(profileId);
  // Cookie remains until the authenticated unregister succeeds; retries are owned/idempotent.
  await localPushCleanup(status);
  await api("/api/push", { method: "DELETE", body: { profileId } });
}
export async function listenToPush(
  status: PushStatus,
  listener: (payload: MessagePayload) => void,
) {
  const { sdk, instance } = await messaging(status);
  return sdk.onMessage(instance, listener);
}
