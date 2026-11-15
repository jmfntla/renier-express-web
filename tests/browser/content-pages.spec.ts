// Every Help, guidelines, privacy, terms and Support item (FE-PUB-09, FE-PUB-10).
// Questions come from the website's own content, so a new one is covered automatically.
import { test, expect, signInAs, expectNoHorizontalScroll } from "./support";
import {
  guidelineSections,
  helpSections,
  privacySections,
  termsSections,
  type FaqSection,
  type Part,
} from "@/lib/content/support-pages";
import { TERMS_VERSION_LABEL } from "@/lib/content/legal";
import { supportHours, supportTips } from "@/lib/content/support-contacts";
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
    const parts = section.blocks.flatMap((block) => (Array.isArray(block) ? [block] : block.list));
    for (const item of parts.filter((part) => part.every((text) => typeof text === "string")))
      await expect(page.getByText(item.join(""), { exact: true })).toBeVisible();
    for (const link of parts.flatMap(links)) {
      await expect(
        page.getByRole("main").getByRole("link", { name: link.label }).first(),
      ).toHaveAttribute("href", link.href);
      hrefs.push(link.href);
    }
  }
  await expectIndex(page, headings);
  await expect(page.getByText(TERMS_VERSION_LABEL)).toBeVisible();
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
  // Only the owner-approved contacts are published.
  await expect(main.getByRole("heading", { name: "Contact channels" })).toBeVisible();
  // The app's business hours and tips (ContactSupportScreen).
  const hours = main.getByRole("region", { name: "Business hours" });
  for (const row of supportHours) {
    await expect(hours.getByText(row.day, { exact: true })).toBeVisible();
    await expect(hours.getByText(row.hours, { exact: true }).first()).toBeVisible();
  }
  const tips = main.getByRole("region", { name: "Tips for faster support" });
  await expect(tips.getByRole("listitem")).toHaveText([...supportTips]);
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

for (const colorScheme of ["light", "dark"] as const)
  test(`Support contact channels contain only the approved links in ${colorScheme} theme`, async ({
    page,
  }, info) => {
    if (info.project.name === "mobile") {
      await page.setViewportSize({ width: 375, height: 812 });
    }
    await page.emulateMedia({ colorScheme });
    await page.goto("/contact-support");
    await expectIndex(page, [
      "Contact channels",
      "Business hours",
      "Tips for faster support",
      "Find help for your problem",
    ]);
    const section = page.getByRole("region", { name: "Contact channels", exact: true });
    await expect(section.locator("ul")).toHaveCount(1);
    await expect(section.getByRole("link")).toHaveCount(2);
    await expect(section.getByRole("listitem")).toHaveCount(2);
    await expect(section.locator("p")).toHaveCount(0);
    for (const [name, href] of [
      ["Renier Alvarez", "https://www.facebook.com/renier.alvarez.1"],
      ["Nette Flores", "https://www.facebook.com/borjnethe"],
    ]) {
      const link = section.getByRole("link", { name: `${name} (opens in a new tab)`, exact: true });
      await expect(link).toHaveClass("text-link");
      await expect(link).toHaveAttribute("href", href);
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", /noopener/);
      await expect(link).toHaveAttribute("rel", /noreferrer/);
      const box = await link.boundingBox();
      expect(box?.height).toBeGreaterThanOrEqual(24);
    }
    await expect(page.getByText(/Lorem/i)).toHaveCount(0);
    await expectNoHorizontalScroll(page);
  });
