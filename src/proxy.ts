import { NextRequest, NextResponse } from "next/server";

// The Android file is resolved by the API; /download itself is a page on this site.
const DOWNLOAD_PATH = /^\/download\/android(\/|$)/;

function rewriteDownload(request: NextRequest, api: string) {
  const { pathname, search } = request.nextUrl;
  const headers = new Headers(request.headers);
  // The file is public, so the member's session cookie has no reason to leave this site.
  headers.delete("cookie");
  return NextResponse.rewrite(new URL(pathname + search, api), { request: { headers } });
}

export function proxy(request: NextRequest) {
  const api = process.env.RENIER_API_BASE_URL;
  if (api && DOWNLOAD_PATH.test(request.nextUrl.pathname)) {
    return rewriteDownload(request, api);
  }
  const nonce = Buffer.from(crypto.randomUUID()).toString("base64");
  const development = process.env.NODE_ENV === "development";
  // Transport policy comes from server configuration, never untrusted forwarded headers.
  const secure = process.env.WEB_ORIGIN?.startsWith("https://") === true;
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    "script-src-attr 'none'",
    // Maps and React layout controls use inline style attributes.
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    // Signed media origins are issued by the shared API and may vary by storage provider.
    "img-src 'self' https: blob: data:",
    "font-src 'self' https://fonts.gstatic.com",
    `connect-src 'self' https://*.googleapis.com https://*.gstatic.com https://*.google.com${development ? " ws://localhost:* ws://127.0.0.1:*" : ""}`,
    "frame-src https://*.google.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
    ...(secure ? ["upgrade-insecure-requests"] : []),
  ].join("; ");
  const headers = new Headers(request.headers);
  // Override caller-supplied values before Next derives its script nonce.
  headers.set("x-nonce", nonce);
  headers.set("Content-Security-Policy", policy);
  // The requested page, so the member layout can send signed-out visitors back to it.
  headers.set("x-renier-path", request.nextUrl.pathname + request.nextUrl.search);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set("Content-Security-Policy", policy);
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(self), geolocation=(self), microphone=(), payment=(), usb=()",
  );
  response.headers.set("Cache-Control", "private, no-store");
  if (secure) response.headers.set("Strict-Transport-Security", "max-age=31536000");
  return response;
}

export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"] };
