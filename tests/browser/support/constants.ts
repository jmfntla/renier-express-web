/** The fixture test server started by playwright.config.ts. */
export const TEST_ORIGIN = "http://localhost:3002";
export const TEST_HOST = new URL(TEST_ORIGIN).host;
/** Session cookie name when the server runs without HTTPS. */
export const SESSION_COOKIE = "renier-session-dev";
/** Test-only account control in tests/fixtures/upstream.cjs. */
export const FIXTURE_CONTROL = `http://127.0.0.1:${process.env.FIXTURE_CONTROL_PORT ?? "3003"}`;
/** Test-only password the fixture backend accepts (see tests/fixtures/upstream.cjs). */
export const FIXTURE_PASSWORD = "Fixture-pass1";
