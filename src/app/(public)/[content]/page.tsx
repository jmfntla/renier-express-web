import { notFound } from "next/navigation";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
const titles: Record<string, string> = {
  "terms-of-service": "Terms of Service",
  "privacy-policy": "Privacy Policy",
  "contact-support": "Contact support",
  "delivery-guidelines": "Delivery guidelines",
};
export default async function Page({ params }: { params: Promise<{ content: string }> }) {
  const { content } = await params;
  if (!Object.hasOwn(titles, content)) notFound();
  return (
    <PublicShell>
      <article className="card prose">
        <h1>{titles[content]}</h1>
        <p>This information is currently unavailable. Please try again later.</p>
        <Link className="text-link" href="/help-faqs">
          Help
        </Link>
      </article>
    </PublicShell>
  );
}
