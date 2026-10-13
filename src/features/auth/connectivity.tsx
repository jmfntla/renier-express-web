"use client";
import { useSyncExternalStore } from "react";
function subscribe(notify: () => void) {
  window.addEventListener("online", notify);
  window.addEventListener("offline", notify);
  return () => {
    window.removeEventListener("online", notify);
    window.removeEventListener("offline", notify);
  };
}
export function useOnline() {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  );
}
export function ConnectivityNotice() {
  const online = useOnline();
  return online ? null : (
    <div className="notice danger" role="status">
      You are offline. Loaded details may be out of date. Changes cannot be sent and will not be
      queued. Reconnect to refresh.
    </div>
  );
}
