import Link from "next/link";
import type { FaqSection, Part, TermsBlock, TermsSection } from "@/lib/content/support-pages";

export function Parts({ parts }: { parts: Part[] }) {
  return parts.map((part, index) =>
    typeof part === "string" ? (
      part
    ) : (
      <Link key={index} className="text-link" href={part.href}>
        {part.label}
      </Link>
    ),
  );
}

/** "Why is my account pending?" becomes "why-is-my-account-pending". */
export function slug(text: string) {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export type DocumentSection = { heading: string; body: React.ReactNode };

/** Questions as h3 with the answer visible (no disclosures, Figma 30 and 31). */
export function faqDocument(sections: FaqSection[]): DocumentSection[] {
  return sections.map((section) => ({
    heading: section.heading,
    body: section.questions.map((item) => (
      <div key={item.question} className="doc-item" id={slug(item.question)}>
        <h3>{item.question}</h3>
        <p>
          <Parts parts={item.answer} />
        </p>
      </div>
    )),
  }));
}

function TermsBlocks({ blocks }: { blocks: TermsBlock[] }) {
  return blocks.map((block, index) =>
    Array.isArray(block) ? (
      <p key={index}>
        <Parts parts={block} />
      </p>
    ) : (
      <ul key={index}>
        {block.list.map((item, itemIndex) => (
          <li key={itemIndex}>
            <Parts parts={item} />
          </li>
        ))}
      </ul>
    ),
  );
}

/** Numbered terms with paragraphs and lists, as the app numbers them. */
export function termsDocument(sections: TermsSection[]): DocumentSection[] {
  return sections.map((section, index) => ({
    heading: `${index + 1}. ${section.heading}`,
    body: <TermsBlocks blocks={section.blocks} />,
  }));
}

/**
 * Help, the guidelines, the legal pages and Support share one layout: the
 * heading and an "On this page" index on the left (on top on a phone), the
 * sections on the right at reading width.
 */
export function DocumentPage({
  title,
  intro,
  version,
  sections,
}: {
  title: string;
  intro?: string;
  /** The legal pages' version line, as the app shows it under the title. */
  version?: string;
  sections: DocumentSection[];
}) {
  return (
    <div className="page doc-page">
      <aside className="doc-aside">
        <h1>{title}</h1>
        {version && <p className="muted type-small doc-version">{version}</p>}
        {intro && <p className="muted">{intro}</p>}
        <nav className="doc-index" aria-label="On this page">
          <p className="muted type-small">On this page</p>
          <ul>
            {sections.map((section) => (
              <li key={section.heading}>
                <a className="text-link" href={`#${slug(section.heading)}`}>
                  {section.heading}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
      <div className="doc-body">
        {sections.map((section) => (
          <section
            key={section.heading}
            id={slug(section.heading)}
            aria-labelledby={`${slug(section.heading)}-title`}
          >
            <h2 id={`${slug(section.heading)}-title`}>{section.heading}</h2>
            {section.body}
          </section>
        ))}
      </div>
    </div>
  );
}
