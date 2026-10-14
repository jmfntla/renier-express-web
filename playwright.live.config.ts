import { defineConfig, devices } from "@playwright/test";
import { liveSettings } from "./tests/live/safety";

const settings = liveSettings();
process.env.LIVE_RUN_ID = settings.runId;

export default defineConfig({
  testDir: "./tests/live",
  testMatch: "**/*.spec.ts",
  outputDir: `${settings.artifactDir}/browser`,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60000,
  reporter: "list",
  use: {
    baseURL: settings.baseURL,
    trace: "off",
    screenshot: "off",
    video: "off",
    serviceWorkers: "block",
  },
  projects: [
    { name: "live-desktop", use: { ...devices["Desktop Safari"] } },
    { name: "live-phone", use: { ...devices["iPhone 13"] } },
  ],
  webServer: {
    command: "node ./.next/standalone/server.js",
    url: `${settings.baseURL}/api/live`,
    reuseExistingServer: false,
    timeout: 60000,
    env: {
      PORT: settings.port,
      HOSTNAME: "127.0.0.1",
      WEB_ORIGIN: settings.baseURL,
      RENIER_API_BASE_URL: settings.backendURL,
      RENIER_API_PUSH_V1: "false",
      RENIER_API_INTRADAY_V1: "false",
    },
  },
});
