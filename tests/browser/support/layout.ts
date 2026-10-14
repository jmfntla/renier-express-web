import { expect, type Page } from "@playwright/test";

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
