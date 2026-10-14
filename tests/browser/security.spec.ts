import { test, expect } from "./support";

test("CSP allows hydration and navigation while blocking untrusted inline script", async ({
  page,
  guards,
}) => {
  // The test injects a script that the policy must refuse.
  guards.allowConsoleError(/Content Security Policy|Refused to/);
  const violations: string[] = [];
  page.on("console", (message) => {
    if (/Content Security Policy|Refused to/.test(message.text())) violations.push(message.text());
  });
  const response = await page.goto("/login");
  const policy = response!.headers()["content-security-policy"];
  expect(policy).toContain("'strict-dynamic'");
  expect(policy).not.toContain("'unsafe-eval'");
  expect(response!.headers()["x-frame-options"]).toBe("DENY");
  expect(response!.headers()["referrer-policy"]).toBe("strict-origin-when-cross-origin");
  expect(response!.headers()["permissions-policy"]).toContain("geolocation=(self)");
  expect(response!.headers()["cache-control"]).toContain("no-store");
  const nonce = /'nonce-([^']+)'/.exec(policy)![1];
  expect(
    await page
      .locator("script")
      .evaluateAll((scripts) =>
        scripts
          .filter((s) => (s as HTMLScriptElement).src || s.textContent)
          .every((s) => Boolean((s as HTMLScriptElement).nonce)),
      ),
  ).toBe(true);
  expect(
    await page
      .locator("script[nonce]")
      .first()
      .evaluate((s) => (s as HTMLScriptElement).nonce),
  ).toBe(nonce);
  await page.getByRole("button", { name: "Show password", exact: true }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
  await page.getByRole("link", { name: "Help", exact: true }).click();
  await expect(page).toHaveURL(/help-faqs/);
  expect(violations).toEqual([]);
  // Insert into the actual response: DevTools evaluate runs outside page CSP.
  await page.route("**/login", async (route) => {
    const original = await route.fetch();
    await route.fulfill({
      response: original,
      body: (await original.text()).replace(
        "</body>",
        "<script>window.untrustedScriptRan = true</script></body>",
      ),
    });
  });
  await page.goto("/login");
  expect(
    await page.evaluate(
      () => (window as unknown as { untrustedScriptRan?: boolean }).untrustedScriptRan,
    ),
  ).toBeUndefined();
  await expect.poll(() => violations.length).toBeGreaterThan(0);
  const next = await page.goto("/login");
  expect(next!.headers()["content-security-policy"]).not.toContain(`'nonce-${nonce}'`);
});

test("health is sanitized and both API and missing-page responses retain security headers", async ({
  request,
}) => {
  const health = await request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(await health.json()).toEqual({ status: "ok", api: "reachable" });
  for (const response of [
    health,
    await request.get("/api/auth/session"),
    await request.get("/missing-security-page"),
  ]) {
    expect(response.headers()["x-content-type-options"]).toBe("nosniff");
    expect(response.headers()["x-frame-options"]).toBe("DENY");
    expect(response.headers()["cache-control"]).toContain("no-store");
    expect(response.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  }
});
