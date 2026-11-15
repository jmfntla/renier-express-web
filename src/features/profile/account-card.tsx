"use client";
import { Button, ButtonLink } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useDataExport } from "./data-export";

/**
 * Download my data and Delete account, the last two rows of the app's
 * Account Settings (member_profile_screen.dart). Pending members get both.
 */
export function AccountCard() {
  const exporter = useDataExport();
  return (
    <section className="card profile-card" id="account" aria-labelledby="account-title">
      <h2 id="account-title" className="type-heading-2">
        Your account
      </h2>
      <div className="security-row">
        <div className="security-row-head">
          <div>
            <p className="type-body-strong">Download my data</p>
            <p className="muted type-small">
              A file with your profile, addresses, bookings and notifications.
            </p>
          </div>
          <Button
            variant="secondary"
            small
            busy={exporter.busy}
            busyLabel="Preparing your data…"
            onClick={() => void exporter.download()}
          >
            <Icon name="download" size={18} />
            Download my data
          </Button>
        </div>
        {exporter.error && (
          <p className="field-error" role="alert">
            {exporter.error}
          </p>
        )}
        <p className="status-line success" role="status">
          {exporter.saved && `Your data is ready: ${exporter.saved}`}
        </p>
      </div>
      <div className="security-row">
        <div className="security-row-head">
          <div>
            <p className="type-body-strong">Delete account</p>
            <p className="muted type-small">
              Ask an administrator to delete your account. Booking records are kept.
            </p>
          </div>
          <ButtonLink href="/member/delete-account" variant="danger-outline" small>
            <Icon name="delete" size={18} />
            Delete account
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
