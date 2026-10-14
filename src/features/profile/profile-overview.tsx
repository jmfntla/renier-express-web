"use client";
import Link from "next/link";
import { useState } from "react";
import { isCancelledError, useQueryClient } from "@tanstack/react-query";
import { MemberAvatar } from "@/components/brand/member-avatar";
import { useMember } from "@/features/auth/member-session";
import { api } from "@/lib/api/client";
import type { MemberProfile } from "@/lib/api/contracts";
import { matchesOrderView, RECENT_ORDER_LIMIT, type OrderView } from "@/lib/api/bookings";
import { useRecentOrders } from "@/features/bookings/recent-orders";
import { AvatarUpload } from "./avatar-upload";

export function ProfileOverview() {
  const member = useMember();
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const approved = member.registrationStatus === "approved";
  // Counted from the member's recent orders, as the mobile profile does.
  const stats = useRecentOrders("", approved);
  const count = (view: OrderView) =>
    stats.data?.items.filter((order) => matchesOrderView(order.currentStatus, view)).length ?? 0;
  const joined = new Date(member.createdAt);
  async function refreshPhoto() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await cache.fetchQuery({
        queryKey: [member.id, "session"],
        queryFn: ({ signal }) => api<{ profile: MemberProfile }>("/api/auth/session", { signal }),
        staleTime: 0,
      });
      if (result.profile.id !== member.id) {
        window.location.reload();
        return;
      }
      setVersion((value) => value + 1);
    } catch (error) {
      if (!isCancelledError(error))
        setError("Your profile photo could not be refreshed. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="card profile-overview" aria-label="Account overview">
      <div className="profile-identity">
        <MemberAvatar key={version} name={member.fullName} url={member.avatarUrl} large />
        <div>
          <h2>{member.fullName}</h2>
          {Number.isFinite(joined.getTime()) && (
            <p className="muted">
              Member since{" "}
              <time dateTime={member.createdAt}>
                {new Intl.DateTimeFormat("en-PH", {
                  dateStyle: "long",
                  timeZone: "Asia/Manila",
                }).format(joined)}
              </time>
            </p>
          )}
          <button type="button" className="text-button" disabled={busy} onClick={refreshPhoto}>
            {busy ? "Refreshing photo..." : "Refresh profile photo"}
          </button>
        </div>
      </div>
      {error && (
        <p className="notice danger" role="alert">
          {error}
        </p>
      )}
      <AvatarUpload />
      {approved && (
        <div className="profile-statistics">
          {stats.isPending && <p role="status">Loading order statistics...</p>}
          {stats.error && (
            <p className="notice danger" role="alert">
              Order statistics could not be refreshed.{" "}
              <button type="button" className="text-button" onClick={() => stats.refetch()}>
                Retry statistics
              </button>
            </p>
          )}
          {stats.data && (
            <>
              <dl className="profile-stats">
                {(
                  [
                    ["Total orders", stats.data.total, "all"],
                    ["Ongoing orders", count("active"), "active"],
                    ["Delivered orders", count("delivered"), "delivered"],
                    ["Cancelled orders", count("cancelled"), "cancelled"],
                  ] as const
                ).map(([label, value, view]) => (
                  <div key={view}>
                    <dt>{label}</dt>
                    <dd>
                      <Link
                        href={view === "all" ? "/member/orders" : `/member/orders?view=${view}`}
                        aria-label={`${label}: ${value}`}
                      >
                        {value}
                      </Link>
                    </dd>
                  </div>
                ))}
              </dl>
              {stats.data.hasMore && (
                <p className="muted">
                  Counts by status cover your {RECENT_ORDER_LIMIT} most recent orders.
                </p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
