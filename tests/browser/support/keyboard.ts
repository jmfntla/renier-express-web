import type { Locator, Page } from "@playwright/test";

// The browser runs on the same machine as the test runner.
const macOS = process.platform === "darwin";

function isWebKit(page: Page) {
  return page.context().browser()?.browserType().name() === "webkit";
}

/**
 * Moves focus to the next control. WebKit on macOS follows the system setting,
 * where Tab alone skips links and buttons unless "Press Tab to highlight each
 * item" is on, and Option+Tab reaches every control; members on Safari use
 * Option+Tab. Other browsers, and WebKit on Linux (CI), use Tab.
 */
export async function tab(page: Page, options: { shift?: boolean } = {}) {
  const option = macOS && isWebKit(page);
  const keys = [option ? "Alt" : "", options.shift ? "Shift" : "", "Tab"];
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
