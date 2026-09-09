import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { resolve, join } from "node:path";
const target = readFileSync("releases/latest.txt", "utf8").trim();
const child = spawn(process.execPath, ["--require", resolve("tests/fixtures/upstream.cjs"), join(target, "scripts/container-entry.mjs")], {
  env: { ...process.env, PORT: "3002", HOSTNAME: "127.0.0.1" }, stdio: "inherit",
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("exit", code => process.exit(code ?? 0));
