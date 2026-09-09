import { defineConfig, devices } from "@playwright/test";

const outputDir = process.env.RENIER_WEB_TEST_OUTPUT_DIR || "test-results";

export default defineConfig({
  testDir: "./tests/browser",
  outputDir,
  fullyParallel: true,
  use: { baseURL: "http://localhost:3002", trace: "retain-on-failure", channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["iPhone 13"], defaultBrowserType: "chromium" } },
  ],
  webServer: {
    command: process.env.TEST_STANDALONE === "true" ? "node scripts/run-fixture-standalone.mjs" : process.env.TEST_CONTAINER === "true" ? "node scripts/run-fixture-container.mjs" : "node --require ./tests/fixtures/upstream.cjs ./.next/standalone/server.js",
    url: "http://localhost:3002/login",
    reuseExistingServer: false,
    timeout: 60000,
    env: { PORT: "3002", HOSTNAME: "127.0.0.1", RENIER_API_PUSH_V1: "false", RENIER_API_INTRADAY_V1: process.env.TEST_INTRADAY_V1 ?? "true", WEB_ORIGIN: "http://localhost:3002", RENIER_API_BASE_URL: "https://api.example.invalid", RENIER_API_QUERY_V1: process.env.TEST_QUERY_V1 ?? "true" },
  },
});
