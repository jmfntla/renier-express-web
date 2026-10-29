import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteShell } from "@/components/layout/site-shell";
import {
  DocumentPage,
  faqDocument,
  termsDocument,
  type DocumentSection,
} from "@/components/content/support-content";
import { guidelineSections, privacySections, termsSections } from "@/lib/content/support-pages";
import { optionalPageSession } from "@/lib/server/session";

type Page = { title: string; intro?: string; sections: (member: boolean) => DocumentSection[] };

const pages: Record<string, Page> = {
  "delivery-guidelines": {
    title: "Delivery guidelines",
    sections: () => faqDocument(guidelineSections),
  },
  "privacy-policy": { title: "Privacy Policy", sections: () => faqDocument(privacySections) },
  "terms-of-service": { title: "Terms of Service", sections: () => termsDocument(termsSections) },
  "contact-support": {
    title: "Support",
    intro: "Most problems can be solved from the right page. Pick yours below.",
    sections: (member) => supportSections(member),
  },
};

/** One problem and the page that solves it (shell-and-public.md §4.6). */
function Route({ problem, children }: { problem: string; children: React.ReactNode }) {
  return (
    <div className="doc-item">
      <h3>{problem}</h3>
      <p>{children}</p>
    </div>
  );
}

/** Support routes each common problem to the page that solves it. */
function supportSections(member: boolean): DocumentSection[] {
  const orders = member ? (
    <Link className="text-link" href="/member/orders">
      Open it from the Orders page
    </Link>
  ) : (
    <Link className="text-link" href="/login?returnTo=%2Fmember%2Forders">
      Sign in to see your orders
    </Link>
  );
  return [
    {
      heading: "Find help for your problem",
      body: (
        <>
          <Route problem="A delivery is late, failed or needs a new date">
            {orders}. Rescheduling and cancelling are on the order.
          </Route>
          <Route problem="Change or cancel a booking">{orders}.</Route>
          <Route problem="Forgot your password">
            {member ? (
              <Link className="text-link" href="/member/profile#security">
                Change it on the Profile page
              </Link>
            ) : (
              <Link className="text-link" href="/forgot-password">
                Reset your password
              </Link>
            )}{" "}
            with a code sent to your email.
          </Route>
          <Route problem="Waiting for account approval">
            Approval usually takes 1 to 2 business days. See{" "}
            <Link className="text-link" href="/help-faqs#why-is-my-account-pending">
              Why is my account pending?
            </Link>
          </Route>
          <Route problem="Packaging, size limits and prohibited items">
            See the{" "}
            <Link className="text-link" href="/delivery-guidelines">
              Delivery guidelines
            </Link>
            .
          </Route>
          <Route problem="Fees and cash on delivery">
            See{" "}
            <Link className="text-link" href="/help-faqs#payments-and-fees">
              Payments and fees
            </Link>{" "}
            in Help.
          </Route>
        </>
      ),
    },
    {
      heading: "Contact channels",
      body: (
        <ul>
          <li>
            <a
              className="text-link"
              href="https://www.facebook.com/renier.alvarez.1"
              target="_blank"
              rel="noopener noreferrer"
            >
              Renier Alvarez<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
          <li>
            <a
              className="text-link"
              href="https://www.facebook.com/borjnethe"
              target="_blank"
              rel="noopener noreferrer"
            >
              Nette Flores<span className="sr-only"> (opens in a new tab)</span>
            </a>
          </li>
        </ul>
      ),
    },
  ];
}

export async function generateMetadata({ params }: { params: Promise<{ content: string }> }) {
  const { content } = await params;
  return Object.hasOwn(pages, content) ? { title: pages[content].title } : {};
}

export default async function ContentPage({ params }: { params: Promise<{ content: string }> }) {
  const { content } = await params;
  if (!Object.hasOwn(pages, content)) notFound();
  const page = pages[content];
  const session = content === "contact-support" ? await optionalPageSession() : undefined;
  const member = session?.profile.registrationStatus === "approved";
  return (
    <SiteShell>
      <DocumentPage title={page.title} intro={page.intro} sections={page.sections(member)} />
    </SiteShell>
  );
}
