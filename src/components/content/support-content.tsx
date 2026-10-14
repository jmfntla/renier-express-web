import Link from "next/link";
import type { FaqSection, Part, TermsSection } from "@/lib/content/support-pages";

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

/** Question-and-answer sections, each answer behind a disclosure. */
export function FaqSections({ sections }: { sections: FaqSection[] }) {
  return sections.map((section) => (
    <section key={section.heading} aria-labelledby={slug(section.heading)}>
      <h2 id={slug(section.heading)}>{section.heading}</h2>
      {section.questions.map((item) => (
        <details key={item.question}>
          <summary>{item.question}</summary>
          <p>
            <Parts parts={item.answer} />
          </p>
        </details>
      ))}
    </section>
  ));
}

/** Numbered terms sections with paragraphs and lists. */
export function TermsSections({ sections }: { sections: TermsSection[] }) {
  return sections.map((section, index) => (
    <section key={section.heading} aria-labelledby={slug(section.heading)}>
      <h2 id={slug(section.heading)}>
        {index + 1}. {section.heading}
      </h2>
      {section.paragraphs?.map((paragraph, paragraphIndex) => (
        <p key={paragraphIndex}>
          <Parts parts={paragraph} />
        </p>
      ))}
      {section.list && (
        <ul>
          {section.list.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </section>
  ));
}

/** Links between the support pages, shown at the end of each. */
export function SupportLinks({ current }: { current: string }) {
  const pages = [
    ["/help-faqs", "Help"],
    ["/delivery-guidelines", "Delivery guidelines"],
    ["/terms-of-service", "Terms of Service"],
    ["/privacy-policy", "Privacy Policy"],
    ["/contact-support", "Contact support"],
  ].filter(([href]) => href !== current);
  return (
    <nav className="support-links" aria-label="More information">
      {pages.map(([href, label]) => (
        <Link key={href} className="text-link" href={href}>
          {label}
        </Link>
      ))}
    </nav>
  );
}

function slug(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}
