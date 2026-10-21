import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import {
  budgets,
  navigationFailures,
  navigationMetrics,
  interactionFailures,
} from "./performance-budgets.mjs";

if (process.argv.includes("--self-test")) {
  assert.deepEqual(navigationFailures({ lcpMs: 2499, cls: 0.099 }), []);
  assert.equal(navigationFailures({ lcpMs: 2500, cls: 0.1 }).length, 2);
  assert.equal(navigationFailures({}).length, 2);
  assert.equal(navigationFailures({ lcpMs: 0, cls: -0.1 }).length, 2);
  assert.equal(interactionFailures([]).length, 1);
  assert.deepEqual(interactionFailures([], 8), []);
  assert.equal(interactionFailures([{ name: "click", duration: 200 }]).length, 1);
  assert.deepEqual(interactionFailures([{ name: "click", duration: 16 }]), []);
  assert.equal(
    navigationMetrics({ audits: { "total-blocking-time": { numericValue: 0 } } }).lcpMs,
    undefined,
  );
  console.log(
    "Performance budget checks passed, including missing evidence and strict boundaries.",
  );
} else {
  await run();
}

async function freePort() {
  const server = createServer();
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const port = server.address().port;
  await new Promise((done) => server.close(done));
  return port;
}

async function run() {
  if (process.platform !== "linux") {
    throw new Error(
      "Lighthouse runs on Linux CI only. Use the WebKit network suite locally; no Chrome installation is needed.",
    );
  }
  const [{ chromium, expect }, { default: lighthouse }, { build }] = await Promise.all([
    import("@playwright/test"),
    import("lighthouse"),
    import("esbuild"),
  ]);
  const artifacts = resolve(process.env.RENIER_PERFORMANCE_ARTIFACTS || "test-results/performance");
  await mkdir(artifacts, { recursive: true });
  const temporary = await mkdtemp(join(tmpdir(), "renier-performance-"));
  const sitePort = await freePort();
  const debugPort = await freePort();
  const origin = `http://localhost:${sitePort}`;
  const cases = [
    { name: "signin", path: "/login", heading: "Sign in", member: false },
    { name: "home", path: "/member", heading: "Your deliveries", member: true },
    { name: "orders", path: "/member/orders", heading: "Orders", member: true },
    { name: "book", path: "/member/bookings/new", heading: "Book a delivery", member: true },
  ];
  const records = [];
  const failures = [];
  let context;
  let exited = false;
  let serverLog = "";
  const server = spawn(
    process.execPath,
    ["--require", "./tests/fixtures/upstream.cjs", "./.next/standalone/server.js"],
    {
      env: {
        ...process.env,
        PORT: String(sitePort),
        HOSTNAME: "127.0.0.1",
        WEB_ORIGIN: origin,
        RENIER_API_BASE_URL: "https://api.example.invalid",
        RENIER_API_PUSH_V1: "false",
        RENIER_API_INTRADAY_V1: "false",
        FIXTURE_CONTROL_PORT: "0",
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  const serverDone = new Promise((done) => {
    server.once("exit", () => {
      exited = true;
      done();
    });
    server.once("error", (error) => {
      serverLog += String(error);
      exited = true;
      done();
    });
  });
  server.stdout.on("data", (data) => {
    serverLog += data;
  });
  server.stderr.on("data", (data) => {
    serverLog += data;
  });
  try {
    let ready = false;
    for (let attempt = 0; attempt < 120 && !exited; attempt++) {
      try {
        ready = (await fetch(`${origin}/login`)).ok;
      } catch {
        /* The fixture server is still starting. */
      }
      if (ready) break;
      await pause(500);
    }
    if (!ready) throw new Error(`Fixture server did not start. ${serverLog}`);
    const fixtureBundle = join(temporary, "factories.mjs");
    await build({
      entryPoints: ["tests/browser/support/factories.ts"],
      outfile: fixtureBundle,
      bundle: true,
      format: "esm",
      platform: "node",
    });
    const factories = await import(pathToFileURL(fixtureBundle).href);
    const orders = Array.from({ length: 20 }, (_, index) =>
      factories.orderSummaryOf({
        id: `order-${index + 1}`,
        referenceCode: `REF-${String(index + 1).padStart(3, "0")}`,
      }),
    );
    context = await chromium.launchPersistentContext(join(temporary, "chrome"), {
      headless: true,
      args: [`--remote-debugging-port=${debugPort}`],
      viewport: { width: 390, height: 844 },
      isMobile: true,
      deviceScaleFactor: 1,
    });
    // Browser traffic is allowlisted. Server traffic uses the fixture preload.
    await context.route("**/*", async (route) => {
      const url = new URL(route.request().url());
      if (!["http:", "https:"].includes(url.protocol)) return route.continue();
      if (url.origin !== origin) {
        failures.push(`Unexpected external request: ${url.origin}`);
        return route.abort();
      }
      if (!url.pathname.startsWith("/api/")) return route.continue();
      let json;
      if (url.pathname === "/api/customer/bookings")
        json = factories.ordersPage(orders, {
          limit: Number(url.searchParams.get("limit") ?? 200),
        });
      else if (url.pathname === "/api/customer/notifications") json = [];
      else if (url.pathname === "/api/customer/addresses")
        json = [
          factories.address(),
          factories.address({
            id: "recipient-1",
            label: "Office",
            addressType: "recipient",
            formattedAddress: "Test recipient address",
            latitude: 14.553,
            longitude: 121.022,
            personName: "Test Recipient",
            contactNumber: "09123456789",
          }),
        ];
      else if (url.pathname === "/api/customer/settings") json = factories.settings();
      else if (url.pathname.startsWith("/api/customer/ai/capacity/")) json = factories.capacity();
      else if (url.pathname.startsWith("/api/auth/") || url.pathname === "/api/push")
        return route.continue();
      else {
        failures.push(`Unhandled fixture API: ${url.pathname}`);
        return route.fulfill({ status: 501, json: { message: "No performance fixture." } });
      }
      return route.fulfill({ json });
    });
    for (const item of cases) {
      await context.clearCookies();
      if (item.member)
        await context.addCookies([
          {
            name: "renier-session-dev",
            value: "fixture-member-performance",
            url: origin,
            httpOnly: true,
            sameSite: "Lax",
          },
        ]);
      for (let runIndex = 1; runIndex <= 3; runIndex++) {
        // Keep the fixture session while explicitly starting each audit cold.
        const cachePage = await context.newPage();
        const session = await context.newCDPSession(cachePage);
        await session.send("Network.clearBrowserCache");
        await session.detach();
        await cachePage.close();
        const result = await lighthouse(
          `${origin}${item.path}`,
          {
            port: debugPort,
            hostname: "127.0.0.1",
            output: ["json", "html"],
            logLevel: "error",
            onlyCategories: ["performance"],
            disableStorageReset: true,
          },
          {
            extends: "lighthouse:default",
            settings: {
              formFactor: "mobile",
              throttlingMethod: "simulate",
              screenEmulation: {
                mobile: true,
                width: 390,
                height: 844,
                deviceScaleFactor: 1,
                disabled: false,
              },
            },
          },
        );
        const prefix = `${item.name}-${runIndex}`;
        await writeFile(join(artifacts, `${prefix}.json`), result.report[0]);
        await writeFile(join(artifacts, `${prefix}.html`), result.report[1]);
        const metrics = navigationMetrics(result.lhr);
        const errors = navigationFailures(metrics);
        if (result.lhr.runtimeError) errors.push(JSON.stringify(result.lhr.runtimeError));
        if (new URL(result.lhr.finalDisplayedUrl).pathname !== item.path)
          errors.push(`Unexpected final page: ${result.lhr.finalDisplayedUrl}`);
        failures.push(...errors.map((error) => `${prefix}: ${error}`));
        records.push({
          page: item.name,
          run: runIndex,
          metrics,
          lighthouseVersion: result.lhr.lighthouseVersion,
          settings: result.lhr.configSettings,
          errors,
        });
      }
      const page = await context.newPage();
      const pageErrors = [];
      page.on("pageerror", (error) => pageErrors.push(String(error)));
      await page.addInitScript(() => {
        window.__performanceInteractions = [];
        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            if (entry.interactionId)
              window.__performanceInteractions.push({
                name: entry.name,
                duration: entry.duration,
                interactionId: entry.interactionId,
              });
          }
        }).observe({ type: "event", buffered: true, durationThreshold: 16 });
      });
      await page.goto(`${origin}${item.path}`);
      await expect(page.getByRole("heading", { name: item.heading, exact: true })).toBeVisible();
      if (!item.member) {
        await page
          .getByLabel("Email", { exact: true })
          .pressSequentially("member@example.invalid", { delay: 50 });
        await page
          .getByLabel("Password", { exact: true })
          .pressSequentially("Fixture-pass1", { delay: 50 });
        // Toggle the real password control; do not submit or navigate away from observed entries.
        await page.getByRole("button", { name: /Show password/ }).click();
      } else {
        if (item.name === "home" || item.name === "orders") {
          // The navbar's order search, on every member page.
          const search = page.getByRole("searchbox", { name: "Search orders" });
          await search.focus();
          for (let index = 0; index < 8; index++) {
            await page.keyboard.press("R");
            await page.keyboard.press("Backspace");
          }
        }
        if (item.name === "orders") {
          await page.getByRole("button", { name: "Ongoing", exact: true }).click();
          await expect(page.getByRole("button", { name: "Ongoing", exact: true })).toHaveAttribute(
            "aria-pressed",
            "true",
          );
        }
        if (item.name === "book") {
          // One-page form: the saved pickup is preselected; choose the saved recipient.
          await expect(page.getByRole("group", { name: "Pickup address" })).toContainText("Home");
          await page.getByRole("combobox", { name: "Delivery address" }).click();
          await page.getByRole("option", { name: /^Office/ }).click();
          await page
            .getByLabel("What are you sending?")
            .pressSequentially("Fixture parcel", { delay: 50 });
          await expect(page.getByLabel("What are you sending?")).toHaveValue("Fixture parcel");
        }
        for (let index = 0; index < 8; index++) {
          await page.getByRole("button", { name: "Account", exact: true }).click();
          await page.keyboard.press("Escape");
        }
      }
      await pause(250);
      const evidence = await page.evaluate(() => ({
        samples: window.__performanceInteractions,
        interactionCount: performance.interactionCount,
      }));
      const samples = evidence.samples;
      const errors = interactionFailures(samples, evidence.interactionCount);
      errors.push(...pageErrors);
      failures.push(...errors.map((error) => `${item.name} interactions: ${error}`));
      records.push({
        page: item.name,
        interactionSamples: samples,
        interactionCount: evidence.interactionCount,
        observerMinimumDurationMs: 16,
        interactionScope:
          "Synthetic Event Timing samples; no CPU/network throttle and no field INP verdict",
        errors,
      });
      await page.close();
    }
  } catch (error) {
    failures.push(String(error));
    throw error;
  } finally {
    try {
      await context?.close();
    } catch (error) {
      failures.push(`Browser cleanup failed: ${error}`);
    }
    if (!exited) server.kill("SIGTERM");
    await serverDone;
    await writeFile(join(artifacts, "server.log"), serverLog);
    await writeFile(
      join(artifacts, "summary.json"),
      JSON.stringify(
        {
          budgets,
          records,
          failures,
          fieldINP:
            "NOT MEASURED: requires representative real-user visits; navigation Lighthouse/TBT cannot supply INP",
          fixtureOnly: true,
        },
        null,
        2,
      ),
    );
    await rm(temporary, { recursive: true, force: true });
  }
  if (failures.length) throw new Error(failures.join("\n"));
  console.log(
    `Performance budgets passed. Reports: ${artifacts}. Field INP remains a separate release check.`,
  );
}
