import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { liveSettings, accountCredentials } from "../tests/live/safety.ts";

try {
  if (Number(process.versions.node.split(".")[0]) < 24) {
    throw new Error("Live QA requires Node 24 or newer.");
  }
  const settings = liveSettings();
  for (const kind of [
    "MEMBER_A",
    "MEMBER_B",
    "MEMBER_C",
    "MEMBER_D",
    "MEMBER_E",
    "RIDER",
    "ADMIN",
  ]) {
    accountCredentials(kind);
  }
  const listingOnly =
    process.argv.slice(2).includes("--list") || process.argv.slice(2).includes("--help");
  if (!listingOnly && !accountCredentials("MEMBER_A")) {
    throw new Error(
      "Live execution requires designated QA_MEMBER_A credentials; missing-account skips cannot establish acceptance. Use --list to inspect without staging access.",
    );
  }
  if (
    !listingOnly &&
    settings.allowWrites &&
    (!accountCredentials("MEMBER_B") || !process.env.QA_WRITE_DATA_FILE)
  ) {
    throw new Error(
      "Write execution requires designated QA_MEMBER_B credentials and approved QA_WRITE_DATA_FILE.",
    );
  }
  const args = process.argv.slice(2);
  if (
    args.some(
      (arg) =>
        ["-c", "-j", "-u"].includes(arg) ||
        /^--(?:retries|repeat-each|workers|shard|trace|reporter|output|update-snapshots|config)(?:=|$)/.test(
          arg,
        ),
    )
  ) {
    throw new Error(
      "Live QA does not permit overriding retries, repetition, workers, artifacts or safety configuration.",
    );
  }
  await mkdir(settings.artifactDir, { recursive: true });
  const cli = fileURLToPath(new URL("../node_modules/@playwright/test/cli.js", import.meta.url));
  const child = spawn(
    process.execPath,
    [cli, "test", "--config=playwright.live.config.ts", ...process.argv.slice(2)],
    {
      stdio: "inherit",
      env: {
        ...process.env,
        LIVE_RUN_ID: settings.runId,
        RENIER_API_BASE_URL: settings.backendURL,
      },
    },
  );
  child.once("error", () => {
    console.error("Unable to start the live QA runner.");
    process.exitCode = 1;
  });
  child.once("exit", (code) => {
    process.exitCode = code ?? 1;
  });
} catch (error) {
  console.error(error instanceof Error ? error.message : "Live QA configuration is invalid.");
  process.exitCode = 1;
}
