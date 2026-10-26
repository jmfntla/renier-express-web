import { SiteShell } from "@/components/layout/site-shell";
import { DocumentPage, faqDocument } from "@/components/content/support-content";
import { helpSections } from "@/lib/content/support-pages";

export const metadata = { title: "Help" };

export default function Page() {
  return (
    <SiteShell>
      <DocumentPage
        title="Help"
        intro="Answers to common questions about booking, deliveries and your account."
        sections={faqDocument(helpSections)}
      />
    </SiteShell>
  );
}
