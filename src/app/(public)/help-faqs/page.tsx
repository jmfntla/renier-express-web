import { SiteShell } from "@/components/layout/site-shell";
import { FaqSections, SupportLinks } from "@/components/content/support-content";
import { helpSections } from "@/lib/content/support-pages";

export const metadata = { title: "Help" };

export default function Page() {
  return (
    <SiteShell>
      <article className="card prose">
        <h1>Help</h1>
        <FaqSections sections={helpSections} />
        <SupportLinks current="/help-faqs" />
      </article>
    </SiteShell>
  );
}
