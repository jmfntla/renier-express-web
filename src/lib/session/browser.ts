"use client";

let pendingOperations = 0;

/**
 * Serializes operations that can replace or remove the HttpOnly browser
 * session cookie. A response's Set-Cookie is applied before fetch resolves,
 * so a later operation that enters this lock cannot run until the earlier
 * response has been applied.
 *
 * Web Locks is intentionally a progressive enhancement: the website remains
 * usable in browsers that do not implement it, but those browsers cannot
 * receive this cross-tab ordering guarantee without a server-side session
 * registry.
 */
export async function sessionLock<T>(action: () => Promise<T>): Promise<T> {
  pendingOperations += 1;
  try {
    if (navigator.locks)
      return await navigator.locks.request("renier-browser-session", { mode: "exclusive" }, action);
    return await action();
  } finally {
    pendingOperations -= 1;
  }
}

/** Prevent a sibling-tab session broadcast from abandoning a queued local operation. */
export function sessionOperationPending() {
  return pendingOperations > 0;
}
