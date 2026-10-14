// Answers the website's own /api routes in browser tests. Every request needs an
// answer: from the defaults below (an empty but valid member), from a test's
// overrides, or from the fixture server ("passthrough"). Anything else is
// recorded as unhandled and fails the test (see guards in ./test.ts).
import type { BrowserContext, Page, Request, Route } from "@playwright/test";
import * as factories from "./factories";
import { TEST_ORIGIN } from "./constants";
import { reportProblem } from "./problems";

export type Reply = {
  status?: number;
  json?: unknown;
  body?: string;
  contentType?: string;
  headers?: Record<string, string>;
  /** Abort the request instead, for example "failed" for a lost response. */
  abort?: string;
  /** Let the fixture server answer, for example after holding the request. */
  passthrough?: true;
};

export type ApiCall = {
  method: string;
  path: string;
  params: Record<string, string>;
  query: URLSearchParams;
  body: unknown;
  request: Request;
};

/** A reply, a function returning one, or "passthrough" to let the fixture server answer. */
export type Handler = Reply | ((call: ApiCall) => Reply | Promise<Reply>) | "passthrough";

/** Keys are "METHOD /api/path", with `:name` matching one path segment. */
export type Overrides = Record<string, Handler>;

const defaults: Overrides = {
  // Answered by the test server and tests/fixtures/upstream.cjs.
  "GET /api/auth/session": "passthrough",
  "POST /api/auth/logout": "passthrough",
  "POST /api/auth/login": "passthrough",
  "GET /api/push": "passthrough",
  "POST /api/customer/me/onboarding/complete": "passthrough",
  // An approved member with no orders, notifications or saved addresses.
  "GET /api/customer/bookings": ({ query }) => ({
    json: factories.ordersPage([], { limit: Number(query.get("limit") ?? 200) }),
  }),
  "GET /api/customer/notifications": { json: [] },
  "GET /api/customer/addresses": { json: [] },
  "GET /api/customer/settings": { json: factories.settings() },
  "GET /api/customer/ai/capacity/:date": ({ params }) => ({
    json: factories.capacity({ date: params.date }),
  }),
  "GET /api/customer/me/notification-preferences": { json: factories.preferences() },
};

type Entry = { method: string; segments: string[]; handler: Handler };

function compile(key: string, handler: Handler): Entry {
  const [method, path] = key.split(" ");
  if (!method || !path?.startsWith("/api/")) throw new Error(`Invalid mockApi key: ${key}`);
  return { method, segments: path.split("/"), handler };
}

/** Path parameters when `path` matches `segments`, otherwise undefined. */
export function matchPath(segments: string[], path: string) {
  const parts = path.split("/");
  if (parts.length !== segments.length) return undefined;
  const params: Record<string, string> = {};
  for (const [index, segment] of segments.entries()) {
    const part = parts[index];
    if (segment.startsWith(":")) {
      if (!part) return undefined;
      params[segment.slice(1)] = decodeURIComponent(part);
    } else if (segment !== part) {
      return undefined;
    }
  }
  return params;
}

function requestBody(request: Request) {
  try {
    return request.postDataJSON();
  } catch {
    return request.postData();
  }
}

async function fulfill(route: Route, reply: Reply) {
  if (reply.abort) return route.abort(reply.abort);
  if (reply.passthrough) return route.fallback();
  return route.fulfill({
    status: reply.status ?? 200,
    json: reply.json,
    body: reply.body,
    contentType: reply.contentType,
    headers: reply.headers,
  });
}

export type MockApi = {
  /** Adds or replaces answers. Later calls win. */
  set(overrides: Overrides): void;
};

const isWebsiteApi = (url: URL) => url.origin === TEST_ORIGIN && url.pathname.startsWith("/api/");

/**
 * Installs answers for every website /api route. Install on the context so that
 * routes a test adds later with page.route or context.route still take precedence.
 */
export async function mockApi(
  target: Page | BrowserContext,
  overrides: Overrides = {},
): Promise<MockApi> {
  const context = "context" in target ? target.context() : target;
  let entries: Entry[] = [];
  const set = (next: Overrides) => {
    const added = Object.entries(next).map(([key, handler]) => compile(key, handler));
    entries = [...added, ...entries];
  };
  set(defaults);
  set(overrides);
  await target.route(isWebsiteApi, async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    for (const entry of entries) {
      if (entry.method !== method) continue;
      const params = matchPath(entry.segments, url.pathname);
      if (!params) continue;
      if (entry.handler === "passthrough") return route.fallback();
      try {
        const reply =
          typeof entry.handler === "function"
            ? await entry.handler({
                method,
                path: url.pathname,
                params,
                query: url.searchParams,
                body: requestBody(request),
                request,
              })
            : entry.handler;
        return await fulfill(route, reply);
      } catch (error) {
        reportProblem(context, `mockApi handler for ${method} ${url.pathname} failed: ${error}`);
        return route.fulfill({ status: 500, json: { message: "Fixture handler failed." } });
      }
    }
    reportProblem(context, `Unhandled API request: ${method} ${url.pathname}${url.search}`);
    return route.fulfill({ status: 501, json: { message: "No fixture answers this request." } });
  });
  return { set };
}
