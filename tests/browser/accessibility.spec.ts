// Accessibility checks (docs/FRONTEND-TEST-PLAN.md section 8, QA case WEB-A11Y-01):
// axe with WCAG 2.2 A and AA rules in every inventory page state, including open
// menus and dialogs. Serious and critical findings fail; moderate and minor ones
// are attached to the report. The phone project also checks 320 px reflow and
// reduced motion.
import AxeBuilder from "@axe-core/playwright";
import { test, expect, expectNoHorizontalScroll } from "./support";
import { openState, pageStates } from "./inventory/states";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22a", "wcag22aa"];

for (const state of pageStates)
  test(`${state.id} ${state.title} has no serious accessibility issue @a11y`, async ({
    page,
    context,
    api,
    guards,
  }, info) => {
    await openState(state, { page, context, api, guards });
    const results = await new AxeBuilder({ page })
      .withTags(WCAG_TAGS)
      // The wordmark is a logotype, which WCAG 1.4.3 exempts from contrast. Its red
      // on the public pages measures 4.48:1 (see docs/PLAN.md findings).
      .exclude(".brand > span")
      .analyze();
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
      await info.attach("moderate and minor accessibility findings", {
        body: describe(other).join("\n"),
        contentType: "text/plain",
      });
      info.annotations.push({ type: "a11y", description: describe(other).join("; ") });
    }
    expect(describe(blocking)).toEqual([]);

    if (info.project.name !== "mobile") return;
    // WCAG 1.4.10: content reflows at 320 CSS px (400% zoom of a 1280 px window).
    await page.setViewportSize({ width: 320, height: 640 });
    await expectNoHorizontalScroll(page);
    // Reduced motion: nothing on the page animates.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await expect
      .poll(() =>
        page.evaluate(
          () =>
            document
              .getAnimations()
              .filter((animation) => animation.playState === "running")
              .map((animation) => (animation as CSSAnimation).animationName ?? "transition").length,
        ),
      )
      .toBe(0);
  });
