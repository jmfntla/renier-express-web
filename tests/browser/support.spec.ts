// Checks the shared browser-test support itself (tests/browser/support).
import { test, expect, factories, signInAs, expectRequests, setAccountFields } from "./support";
import { takeProblems } from "./support/problems";

test("factories refuse fields and values outside the website contract", () => {
  expect(factories.orderDetailOf({ referenceCode: "REF-X" }).referenceCode).toBe("REF-X");
  expect(() =>
    factories.orderSummaryOf({ refrenceCode: "typo" } as Parameters<
      typeof factories.orderSummaryOf
    >[0]),
  ).toThrow(/unknown fields: refrenceCode/);
  expect(() => factories.settings({ cutoffTime: "8pm" })).toThrow(/does not match/);
  expect(() => factories.capacity({ date: "2030-02-30" })).toThrow(/does not match/);
});

test("unanswered API requests are reported and the page receives an error", async ({
  page,
  context,
}) => {
  await signInAs(context);
  await page.goto("/member");
  const status = await page.evaluate(async () => {
    const response = await fetch("/api/customer/bookings/unknown-order", {
      headers: { "x-renier-request": "1" },
    });
    return response.status;
  });
  expect(status).toBe(501);
  expect(takeProblems(context)).toEqual([
    "Unhandled API request: GET /api/customer/bookings/unknown-order",
  ]);
});

test("request logs count and read bodies, and the defaults answer an empty member", async ({
  page,
  context,
  api,
}) => {
  await signInAs(context);
  const reads = expectRequests(context, "GET", "/api/customer/bookings");
  const writes = expectRequests(page, "PATCH", "/api/customer/notifications/:id/read");
  api.set({
    "PATCH /api/customer/notifications/:id/read": ({ params }) => ({
      json: factories.notification({ id: params.id, isRead: true }),
    }),
  });
  await page.goto("/member");
  await expect(page.getByRole("region", { name: "Book your first delivery" })).toBeVisible();
  await reads.toHaveCount(1);
  await page.evaluate(() =>
    fetch("/api/customer/notifications/notice-9/read", {
      method: "PATCH",
      headers: { "x-renier-request": "1" },
    }),
  );
  await writes.toHaveBodies([null]);
});

test("the fixture server can change an account during a test", async ({ page, context }) => {
  const member = await signInAs(context, "pending");
  expect(member.registrationStatus).toBe("pending");
  await page.goto("/member");
  await expect(page.getByRole("heading", { name: "We're checking your membership" })).toBeVisible();
  await setAccountFields(member.id, { fullName: "Renamed Member" });
  const session = await page.evaluate(() =>
    fetch("/api/auth/session").then((response) => response.json()),
  );
  expect(session.profile).toMatchObject({ id: member.id, fullName: "Renamed Member" });
});

// These two must fail: test.fail() turns the guards' failure into a pass.
test("guards fail a test that logs a console error", async ({ page }) => {
  test.fail();
  await page.goto("/login");
  await page.evaluate(() => console.error("Unexpected failure in the page"));
});

test("guards fail a test that reaches another host", async ({ page }) => {
  test.fail();
  await page.route("https://tracker.example.invalid/**", (route) => route.fulfill({ body: "" }));
  await page.goto("/login");
  await page.evaluate(() => fetch("https://tracker.example.invalid/pixel", { mode: "no-cors" }));
});
