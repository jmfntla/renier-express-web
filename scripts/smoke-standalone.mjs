import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createServer } from "node:net";
import { join } from "node:path";
import assert from "node:assert/strict";
const target = (await readFile("releases/latest.txt", "utf8")).trim();
const reservation = createServer();
await new Promise(resolve => reservation.listen(0, "127.0.0.1", resolve));
const port = reservation.address().port;
await new Promise(resolve => reservation.close(resolve));
const base = `http://127.0.0.1:${port}`;
const child = spawn(process.execPath, [join(target, "scripts/container-entry.mjs")], {
  cwd: target, env: { ...process.env, HOSTNAME: "127.0.0.1", PORT: String(port), WEB_ORIGIN: base, RENIER_API_BASE_URL: "https://api.example.invalid", RENIER_API_QUERY_V1: "false", RENIER_API_INTRADAY_V1: "false", RENIER_API_PUSH_V1: "false" }, stdio: "ignore",
});
try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    try { if ((await fetch(`${base}/api/live`)).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.ok(ready, "Packaged server starts independently");
  const response = await fetch(`${base}/login`);
  assert.equal(response.status, 200);
  assert.match(response.headers.get("content-security-policy"), /nonce-/);
  assert.match(response.headers.get("cache-control"), /no-store/);
  const html = await response.text();
  const assets = [...new Set([...html.matchAll(/(?:src|href)="([^" ]*\/_next\/static\/[^" ]+)"/g)].map(match => match[1]))];
  assert.ok(assets.length);
  for (const asset of assets) assert.equal((await fetch(new URL(asset.replaceAll("&amp;", "&"), base))).status, 200);
  assert.equal((await fetch(`${base}/push/worker.js`)).status, 200);
  assert.match((await fetch(`${base}/member`, { redirect: "manual" })).headers.get("location"), /login/);
  const health = await fetch(`${base}/api/health`);
  assert.equal(health.status, 503); assert.deepEqual(await health.json(), { status: "unavailable" });
  console.log(`PASS: standalone startup, ${assets.length} static assets, worker, guards, CSP, cache headers and failed API readiness`);
} finally { child.kill(); }
