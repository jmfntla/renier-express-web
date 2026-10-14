"use client";
import { BrowserPushSettings } from "./browser-push";
import { useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { preferences, type Preferences } from "@/lib/api/notifications";
import { useMember } from "@/features/auth/member-session";
import { FormMessage } from "@/components/ui/form-controls";

const categories = [
  { id: "booking", title: "Booking updates" },
  { id: "delivery", title: "Delivery updates" },
  { id: "account", title: "Account and security" },
  { id: "marketing", title: "Promotions" },
] as const;
export function NotificationPreferences() {
  const member = useMember(),
    client = useQueryClient();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  const lock = useRef(false);
  const key = [member.id, "notification-preferences"];
  const query = useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      api<Preferences>("/api/customer/me/notification-preferences", { signal }),
    refetchOnWindowFocus: !busy,
  });
  async function update(category: keyof Preferences, channel: "inApp" | "push", value: boolean) {
    if (lock.current || !query.data) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setSaved(false);
    const previous = query.data;
    await client.cancelQueries({ queryKey: key });
    client.setQueryData(key, {
      ...previous,
      [category]: { ...previous[category], [channel]: value },
    });
    try {
      // Patch only the changed channel; do not overwrite another device's channel.
      const updated = preferences.parse(
        await api("/api/customer/me/notification-preferences", {
          method: "PATCH",
          body: { [category]: { [channel]: value } },
        }),
      );
      client.setQueryData(key, updated);
      setSaved(true);
    } catch {
      client.setQueryData(key, previous);
      setError("Your change could not be confirmed. Refresh your preferences before trying again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <div className="page-heading">
        <h1>Notification preferences</h1>
        <Link className="text-link" href="/member/notifications">
          Inbox
        </Link>
      </div>
      <p>
        These settings apply to your account, including the mobile app. In-app notifications appear
        in your inbox. Push settings apply to your registered devices.
      </p>
      <BrowserPushSettings />
      {query.isPending && <p role="status">Loading preferences...</p>}
      {(error || query.error) && <FormMessage>{error || query.error?.message}</FormMessage>}
      {saved && <FormMessage success>Preferences updated.</FormMessage>}
      {query.data && (
        <fieldset
          className="plain-fieldset settings-grid"
          disabled={busy || query.isFetching}
          aria-busy={busy}
        >
          <legend className="sr-only">Notification categories</legend>
          {categories.map((category) => (
            <section className="card" key={category.id}>
              <h2>{category.title}</h2>
              <div className="preference-channels">
                <label className="check-label">
                  <input
                    aria-label={`${category.title}: In-app`}
                    type="checkbox"
                    checked={query.data[category.id].inApp}
                    onChange={(event) => update(category.id, "inApp", event.target.checked)}
                  />
                  In-app
                </label>
                <label className="check-label">
                  <input
                    aria-label={`${category.title}: Push`}
                    type="checkbox"
                    checked={query.data[category.id].push}
                    onChange={(event) => update(category.id, "push", event.target.checked)}
                  />
                  Push
                </label>
              </div>
            </section>
          ))}
        </fieldset>
      )}
      {busy && <p role="status">Saving preferences...</p>}
      <button
        type="button"
        className="button secondary section-gap"
        disabled={busy || query.isFetching}
        onClick={async () => {
          setSaved(false);
          const result = await query.refetch();
          if (!result.error) setError("");
        }}
      >
        Refresh preferences
      </button>
    </>
  );
}
