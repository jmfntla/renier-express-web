"use client";
import Link from "next/link";
import { useState } from "react";
import { isCancelledError, useQuery, useQueryClient } from "@tanstack/react-query";
import { MemberAvatar } from "@/components/brand/member-avatar";
import { useMember } from "@/features/auth/member-session";
import { api } from "@/lib/api/client";
import type { MemberProfile } from "@/lib/api/contracts";
import type { MemberOrderSummary } from "@/lib/server/customer-policy";
import { AvatarUpload } from "./avatar-upload";

export function ProfileOverview({ queryV1 }: { queryV1: boolean }) {
  const member = useMember();
  const cache = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [version, setVersion] = useState(0);
  const approved = member.registrationStatus === "approved";
  const stats = useQuery({
    queryKey: [member.id, "order-summary"],
    queryFn: ({ signal }) => api<MemberOrderSummary>("/api/customer/bookings/summary", { signal }),
    enabled: queryV1 && approved,
  });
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
          <button className="text-button" disabled={busy} onClick={refreshPhoto}>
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
      {queryV1 && approved && (
        <div className="profile-statistics">
          {stats.isPending && <p role="status">Loading order statistics...</p>}
          {stats.error && (
            <p className="notice danger" role="alert">
              Order statistics could not be refreshed.{" "}
              <button className="text-button" onClick={() => stats.refetch()}>
                Retry statistics
              </button>
            </p>
          )}
          {stats.data && (
            <dl className="profile-stats">
              {(
                [
                  ["Total orders", stats.data.total, "all"],
                  ["Active orders", stats.data.active, "active"],
                  ["Delivered orders", stats.data.completed, "delivered"],
                  ["Cancelled orders", stats.data.cancelled, "cancelled"],
                ] as const
              ).map(([label, count, view]) => (
                <div key={view}>
                  <dt>{label}</dt>
                  <dd>
                    <Link href={`/member/orders?view=${view}`} aria-label={`${label}: ${count}`}>
                      {count}
                    </Link>
                  </dd>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
    </section>
  );
}
