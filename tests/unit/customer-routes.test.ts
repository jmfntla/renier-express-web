import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { matchCustomerRoute, validatedQuery } from "@/lib/server/customer-policy";
import { customerRoutes } from "@/lib/server/customer-routes";

const split = (path: string) => path.split("/").filter(Boolean);

describe("customer route allowlist", () => {
  it("lists exactly the backend endpoints the website may call", () => {
    // Changing this list changes what the browser can reach on the backend.
    // Every entry must exist on renier-express main (see AGENTS.md).
    expect(customerRoutes.map((route) => `${route.method} ${route.path}`).sort()).toEqual(
      [
        "DELETE /addresses/:id",
        "DELETE /me/change-email",
        "DELETE /notifications",
        "DELETE /notifications/:id",
        "GET /addresses",
        "GET /ai/capacity/:date",
        "GET /bookings",
        "GET /bookings/:id",
        "GET /bookings/:id/tracking",
        "GET /me/notification-preferences",
        "GET /me/export",
        "GET /me/deletion-request",
        "POST /me/deletion-request",
        "DELETE /me/deletion-request",
        "POST /me/accept-terms",
        "PATCH /bookings/:id/contacts",
        "GET /notifications",
        "GET /settings",
        "PATCH /addresses/:id",
        "PATCH /bookings/:id/cancel",
        "PATCH /bookings/:id/reschedule",
        "PATCH /me/notification-preferences",
        "PATCH /me/profile",
        "PATCH /notifications/:id/read",
        "PATCH /notifications/read/all",
        "POST /addresses",
        "POST /bookings",
        "POST /bookings/:id/rating",
        "POST /bookings/intraday",
        "POST /me/change-email",
        "POST /me/change-email/confirm",
        "POST /me/onboarding/complete",
        "POST /me/resend-verification",
        "POST /me/verify-email",
        "POST /me/change-password",
      ].sort(),
    );
  });

  it("has no duplicate method and path pairs", () => {
    const keys = customerRoutes.map((route) => `${route.method} ${route.path}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it.each([
    ["GET", "bookings/order-1", "/bookings/:id"],
    ["POST", "bookings/intraday", "/bookings/intraday"],
    ["PATCH", "notifications/read/all", "/notifications/read/all"],
    ["PATCH", "notifications/n-1/read", "/notifications/:id/read"],
    ["GET", "ai/capacity/2026-10-01", "/ai/capacity/:date"],
  ])("%s %s resolves to %s", (method, path, expected) => {
    const match = matchCustomerRoute(method, split(path));
    expect(match?.route.path).toBe(expected);
    expect(match?.upstreamPath).toBe(`/${path}`);
  });

  it.each([
    ["GET", "admin/bookings"],
    ["GET", "me"],
    ["GET", "notifications/unread-count"],
    ["PUT", "addresses/a-1"],
    ["DELETE", "bookings/order-1"],
    ["POST", "notifications/device-token"],
    ["GET", "bookings/order-1/rating"],
    ["GET", "ai/capacity/tomorrow"],
    ["GET", "bookings/order-1/tracking/extra"],
    ["GET", "bookings/..%2Fadmin"],
    ["GET", "bookings/a.b"],
  ])("refuses %s %s", (method, path) => {
    expect(matchCustomerRoute(method, split(path))).toBeUndefined();
  });

  it("forwards only allowed query parameters", () => {
    const list = matchCustomerRoute("GET", ["bookings"])!.route;
    expect(validatedQuery(list, new URLSearchParams("limit=20&offset=0&search=REF"))).toBe(
      "?limit=20&offset=0&search=REF",
    );
    expect(() => validatedQuery(list, new URLSearchParams("limit=0"))).toThrow();
    expect(() => validatedQuery(list, new URLSearchParams("token=x"))).toThrow();
    expect(() => validatedQuery(list, new URLSearchParams("limit=1&limit=2"))).toThrow();

    const detail = matchCustomerRoute("GET", ["bookings", "order-1"])!.route;
    expect(validatedQuery(detail, new URLSearchParams())).toBe("");
    expect(() => validatedQuery(detail, new URLSearchParams("limit=1"))).toThrow();
  });
});

it("explicitly allows rejected members only shared account endpoints", () => {
  expect(
    customerRoutes
      .filter((route) => route.rejected)
      .map((route) => `${route.method} ${route.path}`)
      .sort(),
  ).toEqual(
    [
      "PATCH /me/profile",
      "POST /me/change-email",
      "POST /me/change-email/confirm",
      "DELETE /me/change-email",
      "POST /me/change-password",
      "POST /me/verify-email",
      "POST /me/resend-verification",
      "POST /me/accept-terms",
      "GET /me/export",
      "GET /me/deletion-request",
      "POST /me/deletion-request",
      "DELETE /me/deletion-request",
      "GET /me/notification-preferences",
      "PATCH /me/notification-preferences",
    ].sort(),
  );
});
