// Interaction inventory and accessibility checks for every page state
// (docs/FRONTEND-TEST-PLAN.md sections 5 and 8, QA case WEB-A11Y-01). Each
// state opens once and gets:
// - a reviewed aria snapshot of every landmark, heading and control
//   (tests/browser/inventory/<project>/<state>.aria.yml), compared on WebKit
//   (locally and in CI);
// - axe with WCAG 2.2 A and AA rules: serious and critical findings fail,
//   moderate and minor ones are attached to the report;
// - the rules every control must follow, on every browser;
// - on the phone project, 320 px reflow and reduced motion.
// Accept an intended change with:
//   npm run test:e2e -- inventory --update-snapshots
// then update tests/browser/inventory/coverage.json and run
// npm run test:inventory-coverage.
import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { test, expect, expectNoHorizontalScroll } from "./support";
import {
  brokenLinks,
  markupProblems,
  smallTargets,
  unnamedControls,
  unreachableControls,
} from "./support/controls";
import { openState, pageStates } from "./inventory/states";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"];

/** Serious and critical axe findings; the rest are attached to the report. */
async function seriousAccessibilityIssues(page: Page) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  const describe = (violations: typeof results.violations) =>
    violations.map(
      (violation) =>
        `${violation.impact} ${violation.id}: ${violation.help} — ` +
        violation.nodes.map((node) => node.target.join(" ")).join(", "),
    );
  const blocking = results.violations.filter((violation) =>
    ["serious", "critical"].includes(violation.impact ?? ""),
  );
  const other = results.violations.filter((violation) => !blocking.includes(violation));
  if (other.length) {
    const info = test.info();
    await info.attach("moderate and minor accessibility findings", {
      body: describe(other).join("\n"),
      contentType: "text/plain",
    });
    info.annotations.push({ type: "a11y", description: describe(other).join("; ") });
  }
  return describe(blocking);
}

/** WCAG 1.4.10 reflow at 320 CSS px, and no running animation under reduced motion. */
async function checkReflowAndMotion(page: Page) {
  const size = page.viewportSize();
  await page.setViewportSize({ width: 320, height: 640 });
  await expectNoHorizontalScroll(page);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect
    .poll(() =>
      page.evaluate(
        () =>
          document.getAnimations().filter((animation) => animation.playState === "running").length,
      ),
    )
    .toBe(0);
  if (size) await page.setViewportSize(size);
}

for (const state of pageStates)
  test(`${state.id} ${state.title} @inventory @a11y`, async ({
    page,
    context,
    api,
    guards,
    request,
    browserName,
  }, info) => {
    await openState(state, { page, context, api, guards });
    const body = page.locator("body");
    if (browserName === "webkit")
      await expect.soft(body).toMatchAriaSnapshot({ name: `${state.id}.aria.yml` });
    // A button that has just been enabled fades its background for 120ms while
    // its text is already white; axe must measure the settled colours.
    await page.evaluate(() =>
      Promise.all(
        document
          .getAnimations()
          .filter((a) => a.effect?.getComputedTiming().endTime !== Infinity)
          .map((a) => a.finished.catch(() => undefined)),
      ),
    );
    expect.soft(await seriousAccessibilityIssues(page), "axe").toEqual([]);
    const snapshot = await body.ariaSnapshot();
    const problems = [
      ...unnamedControls(snapshot),
      ...(await markupProblems(page)),
      ...(state.id === "FE-SHELL-06" ? [] : await brokenLinks(page, request, state.account ?? "")),
      ...(info.project.name === "mobile" ? await smallTargets(page) : []),
    ];
    if (info.project.name === "mobile") await checkReflowAndMotion(page);
    // Last: the keyboard walk moves focus, which closes open menus.
    problems.push(...(await unreachableControls(page)));
    expect(problems, "control rules").toEqual([]);
  });
