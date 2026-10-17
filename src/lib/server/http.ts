import "server-only";
import { NextResponse } from "next/server";
import * as z from "zod";
import { serverEnvironment } from "./env";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code = "REQUEST_FAILED",
    public retryAfter?: string,
  ) {
    super(message);
  }
}
export function json(data: unknown, status = 200) {
  return NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
export function failure(error: unknown) {
  if (error instanceof z.ZodError)
    return json({ message: error.issues.map((i) => i.message).join(" "), code: "VALIDATION" }, 400);
  if (error instanceof ApiError) {
    const response = json({ message: error.message, code: error.code }, error.status);
    if (error.retryAfter && /^\d{1,6}$/.test(error.retryAfter))
      response.headers.set("Retry-After", error.retryAfter);
    return response;
  }
  return json(
    { message: "The service is unavailable. Please try again.", code: "UNAVAILABLE" },
    503,
  );
}
// Browsers send Origin on every write. Anything other than WEB_ORIGIN means
// another site sent the request, or WEB_ORIGIN is not the domain members use.
function isOwnOrigin(origin: string | null, expected: string) {
  return origin === expected;
}
// The website's client adds this header to every call. A cross-site form post
// cannot set custom headers, so its absence means the request did not come
// from the website's own pages.
function hasRequestHeader(request: Request) {
  return request.headers.get("x-renier-request") === "1";
}
// Browsers that send Sec-Fetch-Site report where the request started. Older
// browsers omit it, and "none" means the member started it directly.
function isSameSiteFetch(site: string | null) {
  return site === null || site === "same-origin" || site === "none";
}
// Members only see "Reload this page", so the server log is where a wrong
// WEB_ORIGIN shows up. Log public origins and the fetch-site value only: never
// cookies, bodies, other headers or the backend address.
function logRejectedWrite(request: Request, reason: string, details: Record<string, string>) {
  const fields = Object.entries(details).map(
    ([name, value]) => `${name}=${JSON.stringify(value.slice(0, 200))}`,
  );
  console.warn(
    `[mutation-guard] rejected write reason=${reason} method=${request.method} ${fields.join(" ")}`,
  );
}
export function assertMutation(request: Request) {
  const expected = serverEnvironment().origin;
  const origin = request.headers.get("origin");
  const shownOrigin = origin ?? "(none)";
  if (!isOwnOrigin(origin, expected)) {
    logRejectedWrite(request, "origin-mismatch", { origin: shownOrigin, expected });
    throw new ApiError(403, "Reload this page and try again.", "ORIGIN");
  }
  if (!hasRequestHeader(request)) {
    logRejectedWrite(request, "missing-request-header", { origin: shownOrigin });
    throw new ApiError(403, "Reload this page and try again.", "ORIGIN");
  }
  const site = request.headers.get("sec-fetch-site");
  if (!isSameSiteFetch(site)) {
    logRejectedWrite(request, "cross-site-fetch", { origin: shownOrigin, site: site ?? "" });
    throw new ApiError(403, "This request is not allowed.", "ORIGIN");
  }
}
export async function boundedBody(request: Request, limit: number) {
  if (Number(request.headers.get("content-length")) > limit)
    throw new ApiError(413, "The file or request is too large.");
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) {
        await reader.cancel();
        throw new ApiError(413, "The file or request is too large.");
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const result = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}
export async function readJson(request: Request) {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json")
    throw new ApiError(415, "Send a JSON request.");
  try {
    return JSON.parse(new TextDecoder().decode(await boundedBody(request, 16 * 1024)));
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(400, "The request could not be read.");
  }
}
export async function upstream<T>(
  path: string,
  schema: z.ZodType<T>,
  options: {
    token?: string;
    method?: string;
    body?: unknown;
    form?: FormData;
    ticket?: string;
  } = {},
): Promise<T> {
  // Internal paths only; never pass a browser-supplied URL here.
  if (!path.startsWith("/") || path.startsWith("//") || path.includes("\\"))
    throw new Error("Invalid upstream path");
  const headers: Record<string, string> = { Accept: "application/json" };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  if (options.ticket) headers["x-registration-upload-ticket"] = options.ticket;
  let response: Response;
  try {
    response = await fetch(serverEnvironment().api + path, {
      method: options.method ?? "GET",
      headers,
      cache: "no-store",
      redirect: "error",
      body: options.form ?? (options.body !== undefined ? JSON.stringify(options.body) : undefined),
      signal: AbortSignal.timeout(options.form ? 45000 : 15000),
    });
  } catch {
    throw new ApiError(503, "Cannot reach Renier Express. Please try again.", "UNAVAILABLE");
  }
  let payload: { success?: boolean; data?: unknown; error?: { message?: unknown } };
  try {
    payload = await response.json();
  } catch {
    throw new ApiError(502, "The service returned an unreadable response. Please try again.");
  }
  if (!response.ok || payload.success !== true) {
    const raw = payload.error?.message;
    const message =
      typeof raw === "string"
        ? raw
        : Array.isArray(raw)
          ? raw.filter((v) => typeof v === "string").join(" ")
          : "The request could not be completed.";
    // The backend's rate-limit text is not written for members.
    const memberMessage =
      response.status === 429
        ? "Too many attempts. Wait a minute and try again."
        : response.status >= 500
          ? "The service is unavailable. Please try again."
          : message;
    throw new ApiError(
      response.status >= 400 ? response.status : 502,
      memberMessage,
      "UPSTREAM",
      response.headers.get("retry-after") ?? undefined,
    );
  }
  const parsed = schema.safeParse(payload.data);
  if (!parsed.success)
    throw new ApiError(502, "The service returned unexpected data. Please try again.", "CONTRACT");
  return parsed.data;
}
