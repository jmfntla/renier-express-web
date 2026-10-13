import { existsSync } from "node:fs";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const defaultArtifactRoot =
  process.platform === "win32" ? "D:\\RenierExpress\\website-test-artifacts" : "test-results";
const artifactRoot = process.env.RENIER_WEB_TEST_ARTIFACT_ROOT || defaultArtifactRoot;
const tempDir = join(artifactRoot, "temp");
const outputDir = join(artifactRoot, "playwright-results");
const installedChrome =
  process.platform === "win32" &&
  [
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  ].some(existsSync);
const channel = process.env.PLAYWRIGHT_CHANNEL || (installedChrome ? "chrome" : undefined);

await Promise.all([mkdir(tempDir, { recursive: true }), mkdir(outputDir, { recursive: true })]);

const playwrightCli = fileURLToPath(
  new URL("../node_modules/@playwright/test/cli.js", import.meta.url),
);
const child = spawn(process.execPath, [playwrightCli, "test", ...process.argv.slice(2)], {
  stdio: "inherit",
  env: {
    ...process.env,
    TEMP: tempDir,
    TMP: tempDir,
    RENIER_WEB_TEST_OUTPUT_DIR: outputDir,
    ...(channel ? { PLAYWRIGHT_CHANNEL: channel } : {}),
  },
});

child.once("error", (error) => {
  console.error(`Unable to start Playwright: ${error.message}`);
  process.exitCode = 1;
});

child.once("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
