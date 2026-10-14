// The browser tests' `test`. Every test gets two automatic fixtures:
// - `api`: answers the website's /api routes with an empty but valid member
//   (see mock-api.ts); tests add answers with `api.set` or page.route.
// - `guards`: fails the test on uncaught page errors, console errors, requests
//   to hosts other than the test server, failed asset loads, and unhandled API calls.
import { test as base, expect, type BrowserContext, type ConsoleMessage } from "@playwright/test";
import { mockApi, type MockApi } from "./mock-api";
import { TEST_HOST, TEST_ORIGIN } from "./constants";
import { takeProblems } from "./problems";

const ASSET_TYPES = new Set(["script", "stylesheet", "image", "font", "media"]);

type Finding = { kind: "console" | "pageerror" | "host"; text: string; host?: string };

export class Guards {
  private readonly hosts = new Set([TEST_HOST]);
  private readonly allowedConsole: RegExp[] = [];
  private readonly allowedPageErrors: RegExp[] = [];
  private readonly findings: Finding[] = [];
  private readonly assetFailures: string[] = [];

  constructor(context: BrowserContext) {
    context.on("weberror", (error) =>
      this.findings.push({ kind: "pageerror", text: String(error.error()) }),
    );
    context.on("console", (message) => this.console(message));
    context.on("request", (request) => {
      const url = new URL(request.url());
      if (!["http:", "https:"].includes(url.protocol)) return;
      this.findings.push({ kind: "host", host: url.host, text: request.url() });
    });
    context.on("response", (response) => {
      const request = response.request();
      if (!this.isAsset(request.url(), request.resourceType())) return;
      if (response.status() >= 400)
        this.assetFailures.push(`${response.status()} ${request.url()}`);
    });
    context.on("requestfailed", (request) => {
      if (!this.isAsset(request.url(), request.resourceType())) return;
      const reason = request.failure()?.errorText ?? "";
      if (/cancel|aborted/i.test(reason)) return;
      this.assetFailures.push(`${reason} ${request.url()}`);
    });
  }

  /** Allows requests to another host, for example one a test answers with page.route. */
  allowHost(host: string) {
    this.hosts.add(host);
  }

  /** Allows console errors matching `pattern` that the test causes on purpose. */
  allowConsoleError(pattern: RegExp) {
    this.allowedConsole.push(pattern);
  }

  /** Allows uncaught page errors matching `pattern`. */
  allowPageError(pattern: RegExp) {
    this.allowedPageErrors.push(pattern);
  }

  private isAsset(url: string, type: string) {
    return new URL(url).origin === TEST_ORIGIN && ASSET_TYPES.has(type);
  }

  private console(message: ConsoleMessage) {
    if (message.type() !== "error") return;
    const source = message.location().url;
    // Error statuses from the website's own API are what many tests set up on
    // purpose; the page's handling of them is what those tests assert.
    if (/^Failed to load resource/.test(message.text()) && source) {
      const url = new URL(source);
      if (url.origin === TEST_ORIGIN && url.pathname.startsWith("/api/")) return;
    }
    this.findings.push({ kind: "console", text: `${message.text()} (${source})` });
  }

  problems(context: BrowserContext) {
    const problems = takeProblems(context);
    for (const finding of this.findings) {
      if (finding.kind === "host" && !this.hosts.has(finding.host!))
        problems.push(`Request to unexpected host: ${finding.text}`);
      if (finding.kind === "console" && !this.allowedConsole.some((p) => p.test(finding.text)))
        problems.push(`Console error: ${finding.text}`);
      if (finding.kind === "pageerror" && !this.allowedPageErrors.some((p) => p.test(finding.text)))
        problems.push(`Page error: ${finding.text}`);
    }
    for (const failure of this.assetFailures) problems.push(`Asset failed to load: ${failure}`);
    return [...new Set(problems)];
  }
}

export const test = base.extend<{ guards: Guards; api: MockApi }>({
  guards: [
    async ({ context }, use) => {
      const guards = new Guards(context);
      await use(guards);
      expect(guards.problems(context), "page guards (see tests/browser/support/test.ts)").toEqual(
        [],
      );
    },
    { auto: true },
  ],
  api: [
    async ({ context }, use) => {
      await use(await mockApi(context));
    },
    { auto: true },
  ],
});

export { expect };
