import { expect, type Locator, type Page } from "@playwright/test";

/** The page is no wider than the viewport, so members never scroll sideways. */
export async function expectNoHorizontalScroll(page: Page) {
  const widths = await page.evaluate(() => ({
    page: document.documentElement.scrollWidth,
    viewport: innerWidth,
  }));
  expect(widths.page, "page width must not exceed the viewport").toBeLessThanOrEqual(
    widths.viewport,
  );
}

/**
 * Waits until React has attached to `control`. On a slow machine a test can
 * otherwise type into a server-rendered field, or click a button, before the
 * page's scripts take over, and the input is lost.
 */
export async function expectInteractive(control: Locator) {
  await expect
    .poll(() =>
      control.evaluate((element) =>
        Object.keys(element).some((key) => key.startsWith("__reactProps$")),
      ),
    )
    .toBe(true);
}
