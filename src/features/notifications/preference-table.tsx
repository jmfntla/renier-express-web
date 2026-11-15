"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { preferences, type Preferences } from "@/lib/api/notifications";
import { useMember } from "@/features/auth/member-session";
import { useOnline } from "@/features/auth/connectivity";
import { Button } from "@/components/ui/button";
import { useBrowserPush } from "./browser-push";

// Names and descriptions from mobile notification_preferences_screen.dart.
const CATEGORIES = [
  {
    id: "booking",
    title: "Booking updates",
    text: "Confirmations, reschedules and booking changes.",
  },
  {
    id: "delivery",
    title: "Delivery updates",
    text: "Status changes, pickups and proof of delivery.",
  },
  { id: "account", title: "Account and security", text: "Sign-in, profile and account alerts." },
  { id: "marketing", title: "Promotions", text: "News, offers and announcements." },
] as const;
type Category = (typeof CATEGORIES)[number]["id"];
type Channel = "inApp" | "push" | "email";
const CHANNEL_NAMES: Record<Channel, string> = { inApp: "In-app", push: "Push", email: "Email" };
type RowState = { saving?: boolean; message?: string; failed?: boolean };

function Switch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <span className="switch">
      <input
        type="checkbox"
        role="switch"
        aria-label={label}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className="switch-track" aria-hidden="true" />
    </span>
  );
}

/**
 * Notifications on Profile (Figma 14): one row per kind of update. A switch
 * saves at once and only its own row waits; each write carries only the one
 * changed channel, so rows never overwrite each other.
 */
export function PreferenceTable() {
  const member = useMember();
  const client = useQueryClient();
  const online = useOnline();
  const key = [member.id, "notification-preferences"];
  const [rows, setRows] = useState<Partial<Record<Category, RowState>>>({});
  const query = useQuery({
    queryKey: key,
    queryFn: async ({ signal }) =>
      preferences.parse(await api("/api/customer/me/notification-preferences", { signal })),
  });

  function setRow(category: Category, state: RowState) {
    setRows((current) => ({ ...current, [category]: state }));
  }

  async function update(category: Category, channel: Channel, value: boolean) {
    const before = query.data?.[category];
    if (!before || rows[category]?.saving) return;
    await client.cancelQueries({ queryKey: key });
    const apply = (channels: Preferences[Category]) =>
      client.setQueryData<Preferences>(key, (current) =>
        current ? { ...current, [category]: channels } : current,
      );
    apply({ ...before, [channel]: value });
    setRow(category, { saving: true, message: "Saving…" });
    try {
      const saved = preferences.parse(
        await api("/api/customer/me/notification-preferences", {
          method: "PATCH",
          body: { [category]: { [channel]: value } },
        }),
      );
      apply(saved[category]);
      setRow(category, { message: "Saved" });
      setTimeout(() => {
        setRows((current) =>
          current[category]?.message === "Saved" ? { ...current, [category]: {} } : current,
        );
      }, 2000);
    } catch (e) {
      apply(before);
      setRow(category, {
        failed: true,
        message: (e as Error).message || "Couldn't save. Try again.",
      });
    }
  }

  // The backend adds an opt-in email switch per category (renier-express
  // d06bdd5); the column shows only when every category reports one.
  const withEmail = Boolean(
    query.data && CATEGORIES.every((category) => query.data[category.id].email !== undefined),
  );
  const channels: Channel[] = withEmail ? ["inApp", "push", "email"] : ["inApp", "push"];

  return (
    <section className="card profile-card" id="notifications" aria-labelledby="notifications-title">
      <h2 id="notifications-title" className="type-heading-2">
        Notifications
      </h2>
      <p className="muted type-small">
        Choose how you hear about each kind of update. Changes save as you make them.
      </p>
      {query.isPending && (
        <div className="stack" role="status" aria-label="Loading notification settings">
          {CATEGORIES.map((category) => (
            <span key={category.id} className="skeleton skeleton-row" />
          ))}
        </div>
      )}
      {query.isError && (
        <div className="notice notice-danger" role="alert">
          <p>{query.error.message.trim() || "Couldn't load notification settings."}</p>
          <Button variant="secondary" small onClick={() => query.refetch()}>
            Try again
          </Button>
        </div>
      )}
      {query.data && (
        <table className="preference-table">
          <thead>
            <tr>
              <th scope="col">Updates</th>
              {channels.map((channel) => (
                <th key={channel} scope="col">
                  {CHANNEL_NAMES[channel]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {CATEGORIES.map((category) => {
              const row = rows[category.id] ?? {};
              const disabled = Boolean(row.saving) || !online;
              return (
                <tr key={category.id}>
                  <th scope="row">
                    <span className="type-body-strong">{category.title}</span>
                    <span className="muted type-small">{category.text}</span>
                    <span
                      className={row.failed ? "field-error" : "muted type-small"}
                      role={row.failed ? "alert" : "status"}
                    >
                      {row.message}
                    </span>
                  </th>
                  {channels.map((channel) => (
                    <td key={channel}>
                      <Switch
                        label={`${category.title}: ${CHANNEL_NAMES[channel]}`}
                        checked={query.data[category.id][channel] ?? false}
                        disabled={disabled}
                        onChange={(value) => void update(category.id, channel, value)}
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
            <BrowserAlertsRow withEmail={withEmail} />
          </tbody>
        </table>
      )}
      {withEmail && member.emailVerifiedAt === null && (
        <p className="muted type-small">Emails go only to a confirmed email address.</p>
      )}
    </section>
  );
}

/** Push in this browser: a row only when it can be turned on here. */
export function BrowserAlertsRow({ withEmail = false }: { withEmail?: boolean }) {
  const push = useBrowserPush();
  if (!push?.status?.available || !push.supported || push.permission === "denied") return null;
  const enabled = push.status.registered;
  return (
    <tr>
      <th scope="row">
        <span className="type-body-strong">Alerts in this browser</span>
        <span className="muted type-small">Only on this browser.</span>
        {push.error && !push.busy ? (
          <span className="field-error" role="alert">
            {push.error}
          </span>
        ) : (
          <span className="muted type-small" role="status">
            {push.busy ? "Saving…" : ""}
          </span>
        )}
      </th>
      <td />
      <td>
        <Switch
          label="Alerts in this browser"
          checked={enabled}
          disabled={push.busy}
          onChange={(value) => void push.change(value)}
        />
      </td>
      {withEmail && <td />}
    </tr>
  );
}
