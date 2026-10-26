// Every Help, guidelines, privacy, terms and Support item (FE-PUB-09, FE-PUB-10).
// Questions come from the website's own content, so a new one is covered automatically.
import { test, expect, signInAs } from "./support";
import {
  guidelineSections,
  helpSections,
  privacySections,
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

/** The "On this page" index names every section and jumps to it. */
async function expectIndex(page: Page, headings: string[]) {
  const index = page.getByRole("navigation", { name: "On this page" });
  await expect(index.getByRole("link")).toHaveText(headings);
  const last = headings[headings.length - 1];
  await index.getByRole("link", { name: last, exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`#${encodeURIComponent(slug(last))}$`));
  await expect(page.getByRole("heading", { name: last, level: 2 })).toBeInViewport();
}

function slug(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const faqPages: [string, string, FaqSection[]][] = [
  ["/help-faqs", "Help", helpSections],
  ["/delivery-guidelines", "Delivery guidelines", guidelineSections],
  ["/privacy-policy", "Privacy Policy", privacySections],
];

for (const [path, title, sections] of faqPages)
  test(`every ${title} answer is visible under its question, with the index and working links`, async ({
    page,
    request,
  }) => {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: title, level: 1 })).toBeVisible();
    // No disclosures and no in-card link lists: answers are read straight away.
    await expect(page.locator("details")).toHaveCount(0);
    await expect(page.getByRole("navigation", { name: "More information" })).toHaveCount(0);
    const hrefs: string[] = [];
    for (const section of sections) {
      await expect(page.getByRole("heading", { name: section.heading, level: 2 })).toBeVisible();
      for (const item of section.questions) {
        const question = page.getByRole("heading", { name: item.question, level: 3 });
        await expect(question).toBeVisible();
        const block = page.locator(".doc-item").filter({ has: question });
        await expect(block.locator("p")).toBeVisible();
        for (const link of links(item.answer)) {
          await expect(block.getByRole("link", { name: link.label })).toHaveAttribute(
            "href",
            link.href,
          );
          hrefs.push(link.href);
        }
      }
    }
    await expectIndex(
      page,
      sections.map((section) => section.heading),
    );
    await expectPagesLoad(request, hrefs);
  });

test("Help has no My account or Sign in buttons in its body", async ({ page, context }) => {
  await page.goto("/help-faqs");
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: /Sign in|My account/ })).toHaveCount(0);
  await expect(main.getByRole("heading", { name: "Can I use my existing account?" })).toHaveCount(
    0,
  );
  await signInAs(context);
  await page.goto("/help-faqs");
  await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
  await expect(main.getByRole("link", { name: /Sign in|My account/ })).toHaveCount(0);
});

test("every Terms of Service section is shown and its links resolve", async ({ page, request }) => {
  await page.goto("/terms-of-service");
  await expect(page.getByRole("heading", { name: "Terms of Service", level: 1 })).toBeVisible();
  const hrefs: string[] = [];
  const headings = termsSections.map((section, index) => `${index + 1}. ${section.heading}`);
  for (const [index, section] of termsSections.entries()) {
    await expect(page.getByRole("heading", { name: headings[index], level: 2 })).toBeVisible();
    for (const item of section.list ?? [])
      await expect(page.getByText(item, { exact: true })).toBeVisible();
    for (const link of (section.paragraphs ?? []).flatMap(links)) {
      await expect(
        page.getByRole("main").getByRole("link", { name: link.label }).first(),
      ).toHaveAttribute("href", link.href);
      hrefs.push(link.href);
    }
  }
  await expectIndex(page, headings);
  await expectPagesLoad(request, hrefs);
});

test("Support sends each problem to the page that solves it, for visitors and members", async ({
  page,
  context,
  request,
}) => {
  await page.goto("/contact-support");
  await expect(page.getByRole("heading", { name: "Support", level: 1 })).toBeVisible();
  const main = page.getByRole("main");
  const expected: [string, string][] = [
    ["Sign in to see your orders", "/login?returnTo=%2Fmember%2Forders"],
    ["Reset your password", "/forgot-password"],
    ["Why is my account pending?", "/help-faqs#why-is-my-account-pending"],
    ["Delivery guidelines", "/delivery-guidelines"],
    ["Payments and fees", "/help-faqs#payments-and-fees"],
  ];
  for (const [name, href] of expected)
    await expect(main.getByRole("link", { name, exact: true }).first()).toHaveAttribute(
      "href",
      href,
    );
  // Placeholder channels by owner decision; never the app's non-working contacts.
  await expect(main.getByRole("heading", { name: "Contact channels" })).toBeVisible();
  await expect(main.getByRole("link", { name: /@|\+63|tel:|mailto:/ })).toHaveCount(0);
  await expect(main.getByText(/renierexpress\.com|\+63/)).toHaveCount(0);
  await expectPagesLoad(
    request,
    expected.map(([, href]) => href.split("#")[0]),
  );
  await signInAs(context);
  await page.goto("/contact-support");
  await expect(
    main.getByRole("link", { name: "Open it from the Orders page" }).first(),
  ).toHaveAttribute("href", "/member/orders");
  await expect(main.getByRole("link", { name: "Change it on the Profile page" })).toHaveAttribute(
    "href",
    "/member/profile#security",
  );
});
