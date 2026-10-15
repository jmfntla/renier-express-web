// The browser tests' `test`. Every test gets two automatic fixtures:
// - `api`: answers the website's /api routes with an empty but valid member
//   (see mock-api.ts); tests add answers with `api.set` or page.route.
// - `guards`: fails the test on uncaught page errors, console errors, requests
//   to hosts other than the test server, failed asset loads, and unhandled API calls.
import {
  test as base,
  expect,
  type BrowserContext,
  type ConsoleMessage,
  type Page,
} from "@playwright/test";
import { mockApi, type MockApi } from "./mock-api";
import { TEST_HOST, TEST_ORIGIN } from "./constants";
import { takeProblems } from "./problems";

const ASSET_TYPES = new Set(["script", "stylesheet", "image", "font", "media"]);

// WebKit reports a same-origin request that a navigation cut short (a Next.js
// route prefetch, or an API read when a test calls page.goto), or that a test
// aborts on purpose, as "Fetch API cannot load <url> due to access control
// checks", even when the page handles the failure. Other hosts still fail.
const CANCELLED_REQUEST =
  /^(?:\S*Error: )?Fetch API cannot load http: ?\/\/?localhost:3002\/\S* due to access control checks\.?$/;

// Next.js logs this when a navigation cuts short its fetch of the next page,
// then completes the navigation itself. Error statuses are not included.
const CANCELLED_ROUTE_FETCH =
  /^Failed to fetch RSC payload for http:\/\/localhost:3002\/\S+\. Falling back to browser navigation\. TypeError: Load failed/;

// A script chunk cut off by a reload. A missing chunk still fails the test
// through its error status (see assetFailures).
const CANCELLED_CHUNK =
  /^ChunkLoadError: Failed to load chunk \/_next\/static\/chunks\/\S+\.js from module \d+ \(http:\/\/localhost:3002\//;

type Finding = {
  kind: "console" | "pageerror" | "host";
  text: string;
  host?: string;
  source?: string;
};

export class Guards {
  private readonly hosts: (string | RegExp)[] = [TEST_HOST];
  private readonly allowedConsole: RegExp[] = [];
  private readonly allowedPageErrors: RegExp[] = [];
  private readonly findings: Finding[] = [];
  private readonly assetFailures: string[] = [];
  private readonly errorDocuments = new Set<string>();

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
      // Tests open missing pages on purpose and assert what the page shows.
      if (request.resourceType() === "document" && response.status() >= 400)
        this.errorDocuments.add(request.url());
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
  allowHost(host: string | RegExp) {
    this.hosts.push(host);
  }

  private hostAllowed(host: string) {
    return this.hosts.some((allowed) =>
      typeof allowed === "string" ? allowed === host : allowed.test(host),
    );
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
    this.findings.push({ kind: "console", text: `${message.text()} (${source})`, source });
  }

  private consoleAllowed(finding: Finding) {
    if (finding.source && this.errorDocuments.has(finding.source)) return true;
    if (CANCELLED_ROUTE_FETCH.test(finding.text)) return true;
    if (CANCELLED_CHUNK.test(finding.text)) return true;
    return this.allowedConsole.some((pattern) => pattern.test(finding.text));
  }

  private pageErrorAllowed(text: string) {
    if (CANCELLED_REQUEST.test(text)) return true;
    return this.allowedPageErrors.some((pattern) => pattern.test(text));
  }

  problems(context: BrowserContext) {
    const problems = takeProblems(context);
    for (const finding of this.findings) {
      if (finding.kind === "host" && !this.hostAllowed(finding.host!))
        problems.push(`Request to unexpected host: ${finding.text}`);
      if (finding.kind === "console" && !this.consoleAllowed(finding))
        problems.push(`Console error: ${finding.text}`);
      if (finding.kind === "pageerror" && !this.pageErrorAllowed(finding.text))
        problems.push(`Page error: ${finding.text}`);
    }
    for (const failure of this.assetFailures) problems.push(`Asset failed to load: ${failure}`);
    return [...new Set(problems)];
  }
}

/**
 * Waits until React has attached to every link, button and field. A test that
 * types or clicks earlier acts on the server-rendered page and loses its input,
 * which happens on slow CI machines.
 */
export async function waitForInteractive(page: Page) {
  try {
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll("a[href], button, input, select, textarea")].every(
          (element) => Object.keys(element).some((key) => key.startsWith("__reactProps$")),
        ),
      undefined,
      { timeout: 15_000 },
    );
  } catch (error) {
    throw new Error(`The page did not become interactive (React never attached): ${error}`);
  }
}

/** page.goto and page.reload wait for the page to become interactive. */
function waitAfterNavigation(page: Page) {
  const goto = page.goto.bind(page);
  const reload = page.reload.bind(page);
  page.goto = async (...args) => {
    const response = await goto(...args);
    await waitForInteractive(page);
    return response;
  };
  page.reload = async (...args) => {
    const response = await reload(...args);
    await waitForInteractive(page);
    return response;
  };
}

export const test = base.extend<{ guards: Guards; api: MockApi }>({
  // Every page in the test's context, including extra tabs a test opens.
  context: async ({ context }, provide) => {
    context.on("page", waitAfterNavigation);
    await provide(context);
  },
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
