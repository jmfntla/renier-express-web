/// <reference lib="webworker" />
import { initializeApp } from "firebase/app";
import { getMessaging, onBackgroundMessage } from "firebase/messaging/sw";
import { notificationDestination, parsePushData } from "../lib/push/message";
declare const PUSH_CONFIG: Record<string, string>;
const worker = self as unknown as ServiceWorkerGlobalScope;
const seen = new Set<string>();
async function validate(data: unknown) {
  const parsed = parsePushData(data);
  if (!parsed) return null;
  try {
    const response = await fetch("/api/push/validate", {
      method: "POST",
      credentials: "same-origin",
      cache: "no-store",
      headers: { "Content-Type": "application/json", "x-renier-request": "1" },
      body: JSON.stringify(parsed),
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) return null;
    const result = await response.json();
    return notificationDestination(result.destination);
  } catch {
    return null;
  }
}
// Reject automatic-display payloads before the SDK sees them. Only the new
// minimal web contract may reach our owner-checked display handler.
worker.addEventListener("push", (event) => {
  try {
    const payload = event.data?.json();
    if (payload?.notification || !parsePushData(payload?.data)) event.stopImmediatePropagation();
  } catch {
    event.stopImmediatePropagation();
  }
});
worker.addEventListener("notificationclick", (event) => {
  event.stopImmediatePropagation();
  event.notification.close();
  event.waitUntil(
    (async () => {
      const destination = await validate(event.notification.data);
      if (!destination) return;
      const target = new URL(destination, worker.location.origin).href;
      const clients = await worker.clients.matchAll({ type: "window", includeUncontrolled: true });
      const existing = clients.find(
        (client) => new URL(client.url).origin === worker.location.origin,
      ) as WindowClient | undefined;
      if (existing) {
        await existing.navigate(target);
        await existing.focus();
      } else await worker.clients.openWindow(target);
    })(),
  );
});
worker.addEventListener("activate", (event) => event.waitUntil(worker.clients.claim()));
// No fetch handler and no authenticated cache. Firebase handles the push transport once.
if (Object.values(PUSH_CONFIG).every(Boolean)) {
  const messaging = getMessaging(initializeApp(PUSH_CONFIG));
  onBackgroundMessage(messaging, async (payload) => {
    const data = parsePushData(payload.data);
    if (!data || seen.has(data.eventId)) return;
    seen.add(data.eventId);
    if (seen.size > 100) seen.delete(seen.values().next().value!);
    if (!(await validate(data))) return;
    const tag = `renier-${data.eventId}`;
    if ((await worker.registration.getNotifications({ tag })).length) return;
    await worker.registration.showNotification("Renier Express", {
      body: "You have a new account update. Open Renier Express to view it.",
      tag,
      data,
    });
  });
}
