import { defineConfig, devices } from "@playwright/test";

const outputDir = process.env.RENIER_WEB_TEST_OUTPUT_DIR || "test-results";
// Set PLAYWRIGHT_BROWSER=webkit to run without Chrome/Chromium installed.
const webkit = process.env.PLAYWRIGHT_BROWSER === "webkit";
const fixtureControlPort = process.env.FIXTURE_CONTROL_PORT || "3003";
process.env.FIXTURE_CONTROL_PORT = fixtureControlPort;

export default defineConfig({
  testDir: "./tests/browser",
  outputDir,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  // CI runners have 2 CPUs, where Playwright would otherwise run one test at a time.
  // PLAYWRIGHT_WORKERS overrides it: the tests mostly wait on the local server.
  workers: process.env.PLAYWRIGHT_WORKERS
    ? Number(process.env.PLAYWRIGHT_WORKERS)
    : process.env.CI
      ? 2
      : undefined,
  failOnFlakyTests: Boolean(process.env.CI),
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  expect: {
    // The interaction inventory (tests/browser/inventory.spec.ts) is reviewed text.
    toMatchAriaSnapshot: { pathTemplate: "{testDir}/inventory/{projectName}/{arg}{ext}" },
    toHaveScreenshot: {
      // Playwright has no browser placeholder, so the browser is named here.
      pathTemplate: `{testDir}/visual/{platform}/${webkit ? "webkit" : "chromium"}/{projectName}/{arg}{ext}`,
    },
  },
  use: {
    baseURL: "http://localhost:3002",
    trace: "retain-on-failure",
    channel: process.env.PLAYWRIGHT_CHANNEL || undefined,
  },
  projects: [
    { name: "desktop", use: { ...devices[webkit ? "Desktop Safari" : "Desktop Chrome"] } },
    {
      name: "mobile",
      use: { ...devices["iPhone 13"], defaultBrowserType: webkit ? "webkit" : "chromium" },
    },
  ],
  webServer: {
    command: "node --require ./tests/fixtures/upstream.cjs ./.next/standalone/server.js",
    url: "http://localhost:3002/login",
    reuseExistingServer: false,
    timeout: 60000,
    env: {
      PORT: "3002",
      HOSTNAME: "127.0.0.1",
      RENIER_API_PUSH_V1: "false",
      RENIER_API_INTRADAY_V1: process.env.TEST_INTRADAY_V1 ?? "true",
      WEB_ORIGIN: "http://localhost:3002",
      RENIER_API_BASE_URL: "https://api.example.invalid",
      // Test-only account control in tests/fixtures/upstream.cjs (see tests/browser/support).
      FIXTURE_CONTROL_PORT: fixtureControlPort,
    },
  },
});
