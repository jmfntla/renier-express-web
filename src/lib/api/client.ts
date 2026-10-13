export class ClientError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}
export async function api<T>(
  path: string,
  options: { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal } = {},
): Promise<T> {
  if (typeof navigator !== "undefined" && !navigator.onLine && (options.method ?? "GET") !== "GET")
    throw new ClientError(
      "You are offline. Reconnect before submitting this change.",
      409,
      "OFFLINE",
    );
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      credentials: "same-origin",
      cache: "no-store",
      signal: options.signal,
      headers: {
        "x-renier-request": "1",
        ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
      },
      body: options.form ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
    });
  } catch {
    throw new ClientError("Check your connection and try again.", 0);
  }
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new ClientError(
      result?.message ?? "The request could not be completed.",
      response.status,
      result?.code,
    );
  if (result === null)
    throw new ClientError(
      "The service returned an unreadable response. Please try again.",
      502,
      "CONTRACT",
    );
  return result as T;
}
export function announceSessionChange() {
  try {
    const channel = new BroadcastChannel("renier-session");
    channel.postMessage("changed");
    channel.close();
  } catch {
    /* storage fallback */
  }
  try {
    localStorage.setItem("renier-session-event", String(Date.now()));
  } catch {
    /* no account data stored */
  }
}
