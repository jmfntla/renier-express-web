import { notFound } from "next/navigation";
import { PublicShell } from "@/components/layout/public-shell";
import { FaqSections, SupportLinks, TermsSections } from "@/components/content/support-content";
import {
  guidelineSections,
  privacySections,
  supportTips,
  termsSections,
} from "@/lib/content/support-pages";

const pages = {
  "delivery-guidelines": {
    title: "Delivery guidelines",
    body: () => <FaqSections sections={guidelineSections} />,
  },
  "privacy-policy": {
    title: "Privacy Policy",
    body: () => <FaqSections sections={privacySections} />,
  },
  "terms-of-service": {
    title: "Terms of Service",
    body: () => <TermsSections sections={termsSections} />,
  },
  "contact-support": {
    title: "Contact support",
    body: () => (
      <>
        {/* The app's support email and phone numbers do not work yet; see docs/PLAN.md. */}
        <p className="notice">Support contact details are not available yet.</p>
        <h2>When you contact support, include</h2>
        <ul>
          {supportTips.map((tip) => (
            <li key={tip}>{tip}</li>
          ))}
        </ul>
      </>
    ),
  },
} as const;

type Slug = keyof typeof pages;

export async function generateMetadata({ params }: { params: Promise<{ content: string }> }) {
  const { content } = await params;
  return Object.hasOwn(pages, content) ? { title: pages[content as Slug].title } : {};
}

export default async function Page({ params }: { params: Promise<{ content: string }> }) {
  const { content } = await params;
  if (!Object.hasOwn(pages, content)) notFound();
  const page = pages[content as Slug];
  return (
    <PublicShell>
      <article className="card prose">
        <h1>{page.title}</h1>
        {page.body()}
        <SupportLinks current={`/${content}`} />
      </article>
    </PublicShell>
  );
}
