import { SiteShell } from "@/components/layout/site-shell";
import { DocumentPage, faqDocument } from "@/components/content/support-content";
import { helpSections } from "@/lib/content/support-pages";
import { redirectWhileTermsPending } from "@/lib/server/session";

export const metadata = { title: "Help" };

export default async function Page() {
  await redirectWhileTermsPending();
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
