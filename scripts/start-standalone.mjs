import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { validateRuntime } from "./runtime-config.mjs";

// `next start` loads local env files, while standalone server.js does not.
// This restores local-preview ergonomics without overriding Railway/runtime env.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

let port = process.env.PORT ?? "3001";
const args = process.argv.slice(2);
for (let index = 0; index < args.length; index += 1) {
  if (args[index] === "--port" || args[index] === "-p") {
    port = args[index + 1] ?? "";
    index += 1;
  } else {
    console.error(`Unsupported start argument: ${args[index]}. Use PORT or --port <1-65535>.`);
    process.exit(1);
  }
}
if (!/^\d+$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
  console.error("PORT must be an integer from 1 to 65535.");
  process.exit(1);
}
// Refuse to start with a missing or unsafe backend URL, origin or flag.
// Messages name the variable, never its value.
try {
  validateRuntime({ ...process.env, PORT: port });
} catch (error) {
  console.error(`Invalid website configuration: ${error.message}`);
  process.exit(1);
}
const server = ".next/standalone/server.js";
if (!existsSync(server)) {
  console.error("Standalone output is missing. Run npm run build before npm start.");
  process.exit(1);
}
const child = spawn(process.execPath, [server], {
  stdio: "inherit",
  env: { ...process.env, PORT: port },
});
for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => child.kill(signal));
child.on("error", (error) => {
  console.error(`Unable to start the standalone server: ${error.message}`);
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  process.exitCode = code ?? (signal ? 1 : 0);
});
