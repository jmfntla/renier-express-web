// Test-only fetch fixture loaded by Playwright's server process, never by the app.
const originalFetch = globalThis.fetch;
// Tokens whose onboarding was completed through POST /me/onboarding/complete.
const onboardingCompleted = new Map();
globalThis.fetch = async (input, init) => {
  const url = new URL(typeof input === "string" ? input : (input.url ?? input.toString()));
  if (url.origin !== "https://api.example.invalid") return originalFetch(input, init);
  if (url.pathname === "/health")
    return Response.json({
      success: true,
      data: { status: "ok", privateFixtureDetail: "must-not-leak" },
    });
  const token = new Headers(init?.headers).get("authorization");
  if (url.pathname === "/me" && token === "Bearer fixture-service-outage") {
    return Response.json(
      { success: false, error: { message: "Private fixture outage detail" } },
      { status: 503 },
    );
  }
  const profilePath =
    url.pathname === "/me" ||
    (url.pathname === "/me/onboarding/complete" && init?.method === "POST");
  if (!profilePath || !/^Bearer fixture-[a-z0-9-]+$/.test(token ?? "")) {
    return Response.json(
      { success: false, error: { message: "Fixture request unavailable" } },
      { status: 401 },
    );
  }
  const id = token.slice("Bearer ".length);
  if (url.pathname === "/me/onboarding/complete" && !onboardingCompleted.has(id))
    onboardingCompleted.set(id, new Date().toISOString());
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
  return Response.json({
    success: true,
    data: {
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
    },
  });
};
