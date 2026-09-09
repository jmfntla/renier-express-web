import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
const image = process.argv[2] ?? "renier-web:release-local";
const name = `renier-release-${process.pid}`;
const docker = (...args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
try {
  docker("run", "-d", "--name", name, "--read-only", "--tmpfs", "/tmp", "--cap-drop=ALL", "--security-opt", "no-new-privileges", "-p", "127.0.0.1::3000", "-e", "WEB_ORIGIN=http://localhost:3000", "-e", "RENIER_API_BASE_URL=https://api.example.invalid", image);
  const mapping = docker("port", name, "3000/tcp");
  const base = `http://${mapping}`;
  let live;
  for (let attempt = 0; attempt < 60; attempt++) {
    try { live = await fetch(`${base}/api/live`, { signal: AbortSignal.timeout(2000) }); if (live.ok) break; } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  assert.equal(live?.status, 200, "container must become live");
  assert.deepEqual(await live.json(), { status: "ok" });
  const login = await fetch(`${base}/login`);
  assert.equal(login.status, 200);
  assert.equal(login.headers.get("x-frame-options"), "DENY");
  assert.match(login.headers.get("content-security-policy"), /nonce-/);
  assert.match(login.headers.get("cache-control"), /no-store/);
  const html = await login.text();
  const assets = [...new Set([...html.matchAll(/(?:src|href)="([^" ]*\/_next\/static\/[^" ]+)"/g)].map(match => match[1]))];
  assert.ok(assets.length > 0, "rendered page must include static assets");
  for (const asset of assets) assert.equal((await fetch(new URL(asset.replaceAll("&amp;", "&"), base))).status, 200, asset);
  assert.equal((await fetch(`${base}/push/worker.js`)).status, 200);
  const member = await fetch(`${base}/member`, { redirect: "manual" });
  assert.ok([302, 303, 307, 308].includes(member.status));
  assert.match(member.headers.get("location"), /login/);
  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 503);
  assert.deepEqual(await health.json(), { status: "unavailable" });
  assert.notEqual(docker("exec", name, "id", "-u"), "0");
  docker("exec", name, "node", "scripts/container-health.mjs");
  const files = docker("exec", name, "node", "-e", "const f=require('fs'); console.log(JSON.stringify(['.env','.env.local','tests','Dockerfile'].filter(p=>f.existsSync(p))))");
  assert.deepEqual(JSON.parse(files), []);
  docker("stop", "--time", "10", name);
  assert.equal(docker("inspect", "--format", "{{.State.ExitCode}}", name), "0");
  console.log(`PASS: production image, ${assets.length} assets, worker, guards, headers, liveness/readiness, non-root read-only runtime and graceful shutdown`);
} finally { try { docker("rm", "-f", name); } catch {} }
// Invalid configuration must exit before serving. Never use real credentials.
for (const env of [[], ["WEB_ORIGIN=http://public.example", "RENIER_API_BASE_URL=https://api.example.invalid"], ["WEB_ORIGIN=http://localhost:3000", "RENIER_API_BASE_URL=https://api.example.invalid", "RENIER_API_PUSH_V1=true"]]) {
  let failed = false;
  try { docker("run", "--rm", ...env.flatMap(value => ["-e", value]), image); }
  catch (error) { failed = true; assert.match(error.stderr.toString(), /Startup refused:/); }
  assert.ok(failed, "invalid runtime configuration must fail");
}
console.log("PASS: missing config, public HTTP and incomplete push config are rejected");
