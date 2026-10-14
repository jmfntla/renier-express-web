import type { Locator, Page } from "@playwright/test";

function isWebKit(page: Page) {
  return page.context().browser()?.browserType().name() === "webkit";
}

/**
 * Moves focus to the next control. WebKit follows macOS, where Tab alone skips
 * links and buttons unless the "Press Tab to highlight each item" setting is on,
 * and Option+Tab reaches every control. Members on Safari use Option+Tab.
 */
export async function tab(page: Page, options: { shift?: boolean } = {}) {
  const keys = [isWebKit(page) ? "Alt" : "", options.shift ? "Shift" : "", "Tab"];
  await page.keyboard.press(keys.filter(Boolean).join("+"));
}

/**
 * Focuses a control and presses Enter, the way a keyboard user opens it. Use this
 * when the test then checks where focus returns: WebKit, like Safari, does not
 * focus a button that is clicked with the mouse.
 */
export async function pressEnterOn(control: Locator) {
  await control.focus();
  await control.page().keyboard.press("Enter");
}
