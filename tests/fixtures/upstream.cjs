// Test-only fetch fixture loaded by Playwright's server process, never by the app.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- a CommonJS preload
const http = require("node:http");

const originalFetch = globalThis.fetch;
// Tokens whose onboarding was completed through POST /me/onboarding/complete.
const onboardingCompleted = new Map();
// Profile fields a test set for one account through the control server below.
const profileOverrides = new Map();
// Tokens that reached /me for each account, so a test can see which cookie was used.
const tokensSeen = new Map();

// A password change returns a replacement token for the same account.
const rotatedSuffix = "-rotated";
function accountId(token) {
  return token.endsWith(rotatedSuffix) ? token.slice(0, -rotatedSuffix.length) : token;
}

function fixtureProfile(id) {
  // "fixture-onboarding-*" accounts have not finished onboarding yet;
  // "fixture-pending-email-*" accounts are waiting to confirm a new email.
  const onboarding = id.startsWith("fixture-onboarding-")
    ? { onboardingCompletedAt: onboardingCompleted.get(id) ?? null }
    : {};
  const pendingEmail = id.startsWith("fixture-pending-email-")
    ? { pendingEmail: "new@example.invalid" }
    : {};
  // "fixture-unconfirmed-*" accounts have not confirmed their email.
  const unconfirmed = id.startsWith("fixture-unconfirmed-") ? { emailVerifiedAt: null } : {};
  // "fixture-suspended-*" accounts are deactivated; "fixture-rider-*" are not members.
  const suspended = id.startsWith("fixture-suspended-") ? { isActive: false } : {};
  const rider = id.startsWith("fixture-rider-") ? { role: "rider" } : {};
  // "fixture-review-*" registrations wait for approval; "fixture-rejected-*" were refused.
  const review = id.startsWith("fixture-review-") ? { registrationStatus: "pending" } : {};
  const rejected = id.startsWith("fixture-rejected-")
    ? {
        registrationStatus: "rejected",
        rejectionReason: "The DCPH ID photo could not be read. Register again with a clear photo.",
      }
    : {};
  return {
    id,
    fullName: "Test Member",
    email: "member@example.invalid",
    contactNumber: "09123456789",
    role: "member",
    registrationStatus: "approved",
    isActive: true,
    createdAt: "2026-09-01T00:00:00Z",
    ...onboarding,
    ...pendingEmail,
    ...unconfirmed,
    ...suspended,
    ...rider,
    ...review,
    ...rejected,
    ...profileOverrides.get(id),
  };
}

// Sign-in for fixture accounts. The email's local part picks the account kind;
// FIXTURE_PASSWORD is a test-only value (also in tests/browser/support/constants.ts).
const FIXTURE_PASSWORD = "Fixture-pass1";
const loginPrefixes = {
  member: "fixture-member-",
  pending: "fixture-review-",
  rejected: "fixture-rejected-",
  suspended: "fixture-suspended-",
  rider: "fixture-rider-",
};
function fixtureLogin(body) {
  const { email, password } = JSON.parse(body ?? "{}");
  const prefix = loginPrefixes[/^([a-z]+)@example\.invalid$/.exec(email ?? "")?.[1]];
  if (!prefix || password !== FIXTURE_PASSWORD) {
    return Response.json(
      { success: false, error: { message: "Invalid email or password." } },
      { status: 401 },
    );
  }
  const token = `${prefix}${Math.random().toString(16).slice(2, 10)}`;
  return Response.json({
    success: true,
    data: {
      accessToken: token,
      expiresAt: Math.floor(Date.now() / 1000) + 3600,
      profile: { ...fixtureProfile(token), email },
    },
  });
}

// The backend's parcel check on new bookings (normalizeItemHandling in
// renier-express booking.service.ts): all four measurements are required, each
// side at most 100 cm and the weight at most 2 kg; sides take two decimals,
// the weight three (whole grams, renier-express e11e8a1).
const PARCEL_MEASUREMENTS = [
  ["itemLengthCm", "Length", 0.1, 100, "cm", 2],
  ["itemWidthCm", "Width", 0.1, 100, "cm", 2],
  ["itemHeightCm", "Height", 0.1, 100, "cm", 2],
  ["itemWeightKg", "Weight", 0.01, 2, "kg", 3],
];
function parcelRefusal(body) {
  for (const [key, label, minimum, maximum, unit, places] of PARCEL_MEASUREMENTS) {
    const value = body[key];
    if (value === undefined || value === null || value === "") return `${label} is required.`;
    const scale = 10 ** places;
    const fits = Math.abs(value * scale - Math.round(value * scale)) < 1e-9;
    if (typeof value !== "number" || !Number.isFinite(value) || !fits)
      return `${label} must be a number with at most ${places} decimal places.`;
    if (value < minimum) return `${label} must be at least ${minimum} ${unit}.`;
    if (value > maximum)
      return unit === "kg" ? "Weight can be at most 2 kg." : "Each side can be at most 100 cm.";
  }
  return undefined;
}

// POST /bookings and POST /bookings/intraday: refused like the backend, or created.
function fixtureBooking(pathname, rawBody) {
  const body = JSON.parse(rawBody ?? "{}");
  const refusal = parcelRefusal(body);
  if (refusal)
    return Response.json({ success: false, error: { message: refusal } }, { status: 400 });
  const codAmount = body.paymentOnDelivery ? body.codAmount : 0;
  const order = {
    id: "order-fixture",
    referenceCode: "REF-FIXTURE",
    currentStatus: pathname === "/bookings" ? "confirmed" : "order_placed",
    deliveryFeeAmount: 125,
    codAmount,
    totalCollectionAmount: 125 + codAmount,
  };
  if (pathname === "/bookings") return Response.json({ success: true, data: order });
  const intradayExpiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
  return Response.json({ success: true, data: { order: { ...order, intradayExpiresAt } } });
}

globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" ? input : (input.url ?? input.toString()));
  if (url.origin !== "https://api.example.invalid") return originalFetch(input, init);
  if (url.pathname === "/download/android/latest.json")
    return Response.json({ version: "1.0.16", sizeBytes: 65676043 });
  if (url.pathname === "/health")
    return Response.json({
      success: true,
      data: { status: "ok", privateFixtureDetail: "must-not-leak" },
    });
  if (url.pathname === "/auth/login" && init?.method === "POST") return fixtureLogin(init.body);
  const token = new Headers(init?.headers).get("authorization");
  if (url.pathname === "/me" && token === "Bearer fixture-service-outage") {
    return Response.json(
      { success: false, error: { message: "Private fixture outage detail" } },
      { status: 503 },
    );
  }
  const method = init?.method ?? "GET";
  const known =
    url.pathname === "/me" ||
    (url.pathname === "/me/onboarding/complete" && method === "POST") ||
    (url.pathname === "/me/change-password" && method === "POST") ||
    (/^\/bookings(\/intraday)?$/.test(url.pathname) && method === "POST");
  if (!known || !/^Bearer fixture-[a-z0-9-]+$/.test(token ?? "")) {
    return Response.json(
      { success: false, error: { message: "Fixture request unavailable" } },
      { status: 401 },
    );
  }
  const id = accountId(token.slice("Bearer ".length));
  tokensSeen.set(id, [...new Set([...(tokensSeen.get(id) ?? []), token.slice("Bearer ".length)])]);
  if (url.pathname.startsWith("/bookings")) return fixtureBooking(url.pathname, init.body);
  if (url.pathname === "/me/change-password") {
    return Response.json({
      success: true,
      data: {
        message: "Password updated",
        accessToken: `${id}${rotatedSuffix}`,
        expiresAt: Math.floor(Date.now() / 1000) + 3600,
      },
    });
  }
  if (url.pathname === "/me/onboarding/complete" && !onboardingCompleted.has(id))
    onboardingCompleted.set(id, new Date().toISOString());
  return Response.json({ success: true, data: fixtureProfile(id) });
};

// Test-only control server. `PUT /accounts/<id>` with a JSON object of profile
// fields changes what /me returns for that account, for example approving a
// pending registration. `GET /accounts/<id>` lists the tokens /me received for
// it. Listens on localhost only, and only when configured.
const controlPort = Number(process.env.FIXTURE_CONTROL_PORT);
if (controlPort) {
  http
    .createServer((request, response) => {
      const match = /^\/accounts\/(fixture-[a-z0-9-]+)$/.exec(request.url ?? "");
      if (match && request.method === "GET") {
        response.writeHead(200, { "content-type": "application/json" });
        response.end(JSON.stringify({ tokens: tokensSeen.get(match[1]) ?? [] }));
        return;
      }
      if (!match || request.method !== "PUT") {
        response.writeHead(404).end();
        return;
      }
      let body = "";
      request.on("data", (chunk) => {
        body += chunk;
      });
      request.on("end", () => {
        try {
          profileOverrides.set(match[1], JSON.parse(body || "{}"));
          response.writeHead(204).end();
        } catch {
          response.writeHead(400).end();
        }
      });
    })
    .listen(controlPort, "127.0.0.1");
}
