import { expect, type Page } from "@playwright/test";

/** Dispatch without unloading: browsers suppress custom text for this event. */
export async function expectUnloadGuard(page: Page, dirty: boolean) {
  await expect
    .poll(() =>
      page.evaluate(() => {
        const event = new Event("beforeunload", { cancelable: true });
        window.dispatchEvent(event);
        return event.defaultPrevented;
      }),
    )
    .toBe(dirty);
}
