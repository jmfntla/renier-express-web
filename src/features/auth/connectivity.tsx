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
/** A slim bar under the navbar while offline. It goes away on reconnect. */
export function ConnectivityNotice() {
  const online = useOnline();
  return online ? null : (
    <div className="offline-bar" role="status">
      You&apos;re offline. You can look at what&apos;s loaded, but you can&apos;t book or change
      anything until you reconnect.
    </div>
  );
}
