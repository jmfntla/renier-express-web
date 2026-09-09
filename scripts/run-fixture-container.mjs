// Test harness only. Fixture is mounted at runtime, never included in the image.
import { spawn, execFileSync } from "node:child_process";
import { resolve } from "node:path";
const name = `renier-browser-${process.pid}`;
const child = spawn("docker", ["run", "--rm", "--name", name, "--read-only", "--tmpfs", "/tmp", "--cap-drop=ALL", "--security-opt", "no-new-privileges", "-p", "127.0.0.1:3002:3000",
  "--mount", `type=bind,source=${resolve("tests/fixtures/upstream.cjs")},target=/fixture/upstream.cjs,readonly`,
  "-e", "NODE_OPTIONS=--require=/fixture/upstream.cjs", "-e", "WEB_ORIGIN=http://localhost:3002", "-e", "RENIER_API_BASE_URL=https://api.example.invalid",
  "-e", `RENIER_API_QUERY_V1=${process.env.RENIER_API_QUERY_V1 ?? "false"}`, "-e", `RENIER_API_INTRADAY_V1=${process.env.RENIER_API_INTRADAY_V1 ?? "false"}`,
  process.env.TEST_CONTAINER_IMAGE ?? "renier-web:release-local"], { stdio: "inherit" });
let stopping = false;
function stop() {
  if (stopping) return;
  stopping = true;
  try { execFileSync("docker", ["stop", "--time", "10", name], { stdio: "ignore", timeout: 15000 }); } catch {}
}
process.on("SIGINT", stop); process.on("SIGTERM", stop);
child.on("error", () => { stop(); process.exit(1); });
child.on("exit", code => { process.exit(stopping ? 0 : code ?? 1); });
