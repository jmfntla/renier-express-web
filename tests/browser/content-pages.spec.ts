// Every Help, guidelines, privacy, terms and contact item (FE-PUB-09, FE-PUB-10).
// Questions come from the website's own content, so a new one is covered automatically.
import { test, expect, tab } from "./support";
import {
  guidelineSections,
  helpSections,
  privacySections,
  supportTips,
  termsSections,
  type FaqSection,
  type Part,
} from "@/lib/content/support-pages";
import type { APIRequestContext, Page } from "@playwright/test";

const links = (parts: Part[]) =>
  parts.filter((part): part is Exclude<Part, string> => typeof part !== "string");

async function expectPagesLoad(request: APIRequestContext, hrefs: Iterable<string>) {
  for (const href of new Set(hrefs)) {
    const response = await request.get(href);
    expect(response.ok(), `${href} answers ${response.status()}`).toBe(true);
  }
}

async function expectMoreInformation(page: Page, request: APIRequestContext, current: string) {
  const navigation = page.getByRole("navigation", { name: "More information" });
  const hrefs = await navigation
    .getByRole("link")
    .evaluateAll((items) => items.map((item) => item.getAttribute("href")!));
  expect(hrefs).toHaveLength(4);
  expect(hrefs).not.toContain(current);
  await expectPagesLoad(request, hrefs);
}

const faqPages: [string, string, FaqSection[]][] = [
  ["/help-faqs", "Help", helpSections],
  ["/delivery-guidelines", "Delivery guidelines", guidelineSections],
  ["/privacy-policy", "Privacy Policy", privacySections],
];

for (const [path, title, sections] of faqPages)
  test(`every ${title} question opens and closes from the keyboard and its links resolve`, async ({
    page,
    request,
  }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    const hrefs: string[] = [];
    for (const section of sections) {
      await expect(page.getByRole("heading", { name: section.heading, level: 2 })).toBeVisible();
      for (const item of section.questions) {
        const summary = page.locator("summary").getByText(item.question, { exact: true });
        const details = page.locator("details").filter({ has: summary });
        const answer = details.locator("p");
        await expect(details).toHaveCount(1);
        await expect(answer).toBeHidden();
        await summary.focus();
        expect(
          await summary.evaluate((element) => getComputedStyle(element).outlineStyle),
        ).not.toBe("none");
        await page.keyboard.press("Enter");
        await expect(details).toHaveAttribute("open", "");
        await expect(answer).toBeVisible();
        for (const link of links(item.answer)) {
          await expect(details.getByRole("link", { name: link.label })).toHaveAttribute(
            "href",
            link.href,
          );
          hrefs.push(link.href);
        }
        await page.keyboard.press("Space");
        await expect(details).not.toHaveAttribute("open", "");
        await expect(answer).toBeHidden();
      }
    }
    await expectPagesLoad(request, hrefs);
    await expectMoreInformation(page, request, path);
  });

test("the Help questions are reached in order with the keyboard", async ({ page }) => {
  await page.goto("/help-faqs");
  const questions = helpSections.flatMap((section) =>
    section.questions.map((item) => item.question),
  );
  const reached: string[] = [];
  for (let index = 0; index < 60 && reached.length < questions.length; index += 1) {
    await tab(page);
    const text = await page.evaluate(() =>
      document.activeElement?.tagName === "SUMMARY" ? document.activeElement.textContent : null,
    );
    if (text) reached.push(text);
  }
  expect(reached).toEqual(questions);
});

test("every Terms of Service section is shown and its links resolve", async ({ page, request }) => {
  await page.goto("/terms-of-service");
  await expect(page.getByRole("heading", { name: "Terms of Service", level: 1 })).toBeVisible();
  const hrefs: string[] = [];
  for (const [index, section] of termsSections.entries()) {
    await expect(
      page.getByRole("heading", { name: `${index + 1}. ${section.heading}`, level: 2 }),
    ).toBeVisible();
    for (const item of section.list ?? [])
      await expect(page.getByText(item, { exact: true })).toBeVisible();
    for (const link of (section.paragraphs ?? []).flatMap(links)) {
      await expect(
        page.getByRole("main").getByRole("link", { name: link.label }).first(),
      ).toHaveAttribute("href", link.href);
      hrefs.push(link.href);
    }
  }
  await expectPagesLoad(request, hrefs);
  await expectMoreInformation(page, request, "/terms-of-service");
});

test("Contact support lists what to include and no unavailable contacts", async ({
  page,
  request,
}) => {
  await page.goto("/contact-support");
  await expect(page.getByText("Support contact details are not available yet.")).toBeVisible();
  for (const tip of supportTips) await expect(page.getByText(tip, { exact: true })).toBeVisible();
  await expect(
    page.getByRole("main").getByRole("link", { name: /@|\+63|tel:|mailto:/ }),
  ).toHaveCount(0);
  await expectMoreInformation(page, request, "/contact-support");
});
