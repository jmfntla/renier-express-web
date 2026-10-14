// Records requests to one website endpoint without answering them, so a test can
// assert "exactly one POST with this body" or "no request at all".
import { expect, type BrowserContext, type Page, type Request } from "@playwright/test";
import { matchPath } from "./mock-api";
import { TEST_ORIGIN } from "./constants";

export class RequestLog {
  readonly requests: Request[] = [];

  constructor(
    readonly method: string,
    readonly path: string,
  ) {}

  get count() {
    return this.requests.length;
  }

  bodies(): unknown[] {
    return this.requests.map((request) => {
      try {
        return request.postDataJSON();
      } catch {
        return request.postData();
      }
    });
  }

  /** Waits until exactly `count` requests were sent (and fails if more were). */
  async toHaveCount(count: number) {
    await expect
      .poll(() => this.count, { message: `${this.method} ${this.path} request count` })
      .toBe(count);
  }

  /** Waits for exactly these request bodies, in order. */
  async toHaveBodies(bodies: unknown[]) {
    await this.toHaveCount(bodies.length);
    expect(this.bodies()).toEqual(bodies);
  }
}

/**
 * Starts recording `method` requests to `path` (query ignored; `:name` matches one
 * segment). Record on the context to include every tab.
 */
export function expectRequests(target: Page | BrowserContext, method: string, path: string) {
  const log = new RequestLog(method, path);
  const segments = path.split("/");
  target.on("request", (request: Request) => {
    const url = new URL(request.url());
    if (url.origin !== TEST_ORIGIN || request.method() !== method) return;
    if (matchPath(segments, url.pathname)) log.requests.push(request);
  });
  return log;
}
