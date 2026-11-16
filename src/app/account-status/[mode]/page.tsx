import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AuthShell } from "@/components/layout/auth-shell";
import { ButtonLink } from "@/components/ui/button";
import { AuthPin } from "@/features/auth/auth-pin";
import { DirectSignOut } from "@/features/auth/logout-button";
import { optionalPageSession, pageSession, TERMS_UPDATE_PATH } from "@/lib/server/session";
import { ApiError } from "@/lib/server/http";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  if (mode === "rejected") return { title: "Registration not approved" };
  if (mode === "suspended") return { title: "Account suspended" };
  return {};
}

export default async function AccountStatusPage({ params }: { params: Promise<{ mode: string }> }) {
  const { mode } = await params;
  if (mode === "suspended") return <Suspended />;
  if (mode !== "rejected") notFound();
  return <Rejected />;
}

/**
 * Registration not approved (Figma 38). The reason is the admin's, required
 * since renier-express#122; older rejections may have none. Shared account settings remain available.
 */
async function Rejected() {
  const session = await pageSession().catch((error) => {
    if (error instanceof ApiError && [401, 403].includes(error.status)) redirect("/login");
    throw error;
  });
  if (session.profile.registrationStatus !== "rejected") redirect("/member");
  // As in the app, new terms are accepted before anything else is shown.
  if (session.profile.termsAcceptanceRequired === true) redirect(TERMS_UPDATE_PATH);
  return (
    <AuthShell minimal>
      <div className="form auth-form">
        <div className="auth-head">
          <AuthPin />
          <h1>Registration not approved</h1>
        </div>
        <div className="notice notice-danger reason">
          <p className="type-small reason-label">Reason from our team</p>
          <p>
            {session.profile.rejectionReason?.trim() ||
              "Your DCPH membership could not be verified."}
          </p>
        </div>
        <dl className="facts account-facts">
          <div>
            <dt>Email</dt>
            <dd>{session.profile.email}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd>Not approved</dd>
          </div>
        </dl>
        <p>
          <span className="muted">To ask about this decision, contact</span>{" "}
          <Link className="text-link" href="/contact-support">
            Support
          </Link>
        </p>
        <ButtonLink href="/member/profile" block>
          Manage account
        </ButtonLink>
        <DirectSignOut destination="/login" block />
      </div>
    </AuthShell>
  );
}

/**
 * Account suspended (Figma 39). Sign in refuses a suspended account, so there
 * is no session here: no email and no Sign out, unlike mobile. The backend
 * gives no reason for a suspension, so none is shown.
 */
async function Suspended() {
  const session = await optionalPageSession();
  if (session?.profile.isActive) redirect("/member");
  return (
    <AuthShell minimal>
      <div className="form auth-form">
        <div className="auth-head">
          <AuthPin />
          <h1>Account suspended</h1>
          <p className="muted">
            You can&apos;t sign in or book deliveries while your account is suspended. Contact the
            Renier Express team to resolve it.
          </p>
        </div>
        <ButtonLink href="/contact-support" block>
          Go to Support
        </ButtonLink>
        <p className="auth-foot">
          <Link className="text-link" href="/login">
            Sign in with a different account
          </Link>
        </p>
      </div>
    </AuthShell>
  );
}
