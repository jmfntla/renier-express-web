import { test, expect, signInAs, expectNoHorizontalScroll } from "./support";
import type { Page } from "@playwright/test";

async function expectBand(page: Page) {
  const frame = page.locator(".navbar-frame");
  const band = await frame.evaluate((element) => {
    const style = getComputedStyle(element, "::before");
    const frame = element.getBoundingClientRect();
    const pill = element.firstElementChild!.getBoundingClientRect();
    return {
      blur: style.backdropFilter || style.getPropertyValue("-webkit-backdrop-filter"),
      background: style.backgroundImage,
      mask: style.maskImage || style.getPropertyValue("-webkit-mask-image"),
      pointerEvents: style.pointerEvents,
      left: frame.left + parseFloat(style.left),
      width: parseFloat(style.width),
      bottom: frame.top + parseFloat(style.height),
      pillBottom: pill.bottom,
      top: frame.top,
      viewport: innerWidth,
    };
  });
  expect(band.blur).toContain("blur(12px)");
  expect(band.background).toContain("linear-gradient");
  expect(band.mask).toContain("linear-gradient");
  expect(band.pointerEvents).toBe("none");
  expect(band.left).toBe(0);
  expect(band.width).toBe(band.viewport);
  expect(band.top).toBe(0);
  expect(band.bottom).toBeGreaterThanOrEqual(band.pillBottom + 11);
  await expectNoHorizontalScroll(page);
}

for (const theme of ["light", "dark"] as const) {
  test(`navbar band covers scrolled booking content in ${theme} theme`, async ({
    page,
    context,
  }, testInfo) => {
    test.skip(
      testInfo.project.name === "mobile",
      "The navbar band only appears at desktop widths.",
    );
    await signInAs(context);
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/member/bookings/new");
    const field = page.getByRole("textbox", { name: /Recipient name/ });
    await expect(field).toBeVisible();
    await field.evaluate((element) => {
      const header = document.querySelector(".navbar-frame")!.getBoundingClientRect();
      window.scrollBy(0, element.getBoundingClientRect().top - header.bottom - 30);
    });
    await expectBand(page);
    await field.click();
    await expect(field).toBeFocused();
  });

  test(`phone navbar scrolls away without a band in ${theme} theme`, async ({
    page,
    context,
  }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "This checks the phone navbar behaviour.");
    await signInAs(context);
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/member/bookings/new");
    const frame = page.locator(".navbar-frame");
    await expect(frame).toHaveCSS("position", "static");
    const band = await frame.evaluate((element) => {
      const style = getComputedStyle(element, "::before");
      return { content: style.content, display: style.display };
    });
    expect(band.content === "none" || band.display === "none").toBe(true);
    await page.evaluate(() => window.scrollTo(0, 400));
    await expect.poll(async () => (await frame.boundingBox())!.y).toBeLessThan(0);
    await expectNoHorizontalScroll(page);
  });

  test(`signed-out Help keeps its static public header without a band in ${theme} theme`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: theme });
    await page.goto("/help-faqs");
    const header = page.locator(".public-bar");
    await expect(header).not.toHaveClass(/navbar-frame/);
    await expect(header).toHaveCSS("position", "static");
    const content = await header.evaluate(
      (element) => getComputedStyle(element, "::before").content,
    );
    expect(content).toBe("none");
    await expectNoHorizontalScroll(page);
  });
}
