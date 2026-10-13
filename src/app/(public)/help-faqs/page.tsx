import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
export default function Page() {
  return (
    <PublicShell>
      <article className="card prose">
        <h1>Help</h1>
        <details>
          <summary>Can I use my existing account?</summary>
          <p>Yes. Sign in with the email and password you use for Renier Express.</p>
        </details>
        <details>
          <summary>Why is my account pending?</summary>
          <p>
            Your DCPH ID needs to be reviewed before you can book deliveries. Check your account
            status on Home. You can update your name and mobile number in Profile while you wait.
          </p>
        </details>
        <details>
          <summary>I forgot my password.</summary>
          <p>
            <Link className="text-link" href="/forgot-password">
              Request a password reset
            </Link>
            . We email a 6-digit code to your account email. Enter it with your new password within
            10 minutes. If the code does not arrive, request a new one after a minute.
          </p>
        </details>
        <details>
          <summary>Where are my orders?</summary>
          <p>
            Sign in and open Orders. Search by booking reference, recipient or delivery address.
          </p>
        </details>
        <details>
          <summary>How do I change my account details?</summary>
          <p>
            Open Profile to edit your name and mobile number, or change your email and password.
            Changing your password signs out your other devices.
          </p>
        </details>
      </article>
    </PublicShell>
  );
}
