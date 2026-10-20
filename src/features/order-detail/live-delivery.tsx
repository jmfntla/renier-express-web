"use client";
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useMember } from "@/features/auth/member-session";
import { trackingKey } from "@/features/home/live-order-panel";
import { api, ClientError } from "@/lib/api/client";
import type { OrderDetail } from "@/lib/api/bookings";
import type { OrderTracking } from "@/lib/api/order-evidence";
import { ButtonLink } from "@/components/ui/button";
import { dataAge } from "@/lib/format";

/** Tracking for an order out for delivery, every 10 s (BUSINESS-RULES §15.2). */
export function useTracking(order: OrderDetail) {
  const member = useMember();
  return useQuery({
    queryKey: trackingKey(member.id, order.id),
    queryFn: ({ signal }) =>
      api<OrderTracking>(`/api/customer/bookings/${encodeURIComponent(order.id)}/tracking`, {
        signal,
      }),
    enabled: order.currentStatus === "out_for_delivery",
    refetchInterval: (query) =>
      query.state.data && query.state.data.status !== "out_for_delivery" ? false : 10000,
  });
}

export function trackingDenied(error: unknown) {
  return error instanceof ClientError && [401, 403, 404].includes(error.status);
}

function useNow(interval = 15000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(timer);
  }, [interval]);
  return now;
}

function initials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
}

/** The rider: photo or initials, name, plate, rating, and Call rider. */
export function RiderRow({
  tracking,
  denied = false,
}: {
  tracking: OrderTracking | undefined;
  denied?: boolean;
}) {
  const rider = !denied && tracking?.available ? tracking.rider : null;
  const [photoFailed, setPhotoFailed] = useState(false);
  if (!rider) return null;
  const phone = rider.contactNumber.replace(/[\s()-]/g, "");
  const callable = /^\+?\d{7,15}$/.test(phone);
  const rating =
    rider.ratingCount > 0 && rider.ratingAverage != null
      ? `${rider.ratingAverage.toFixed(1)} (${rider.ratingCount})`
      : undefined;
  return (
    <div className="rider">
      <div className="rider-who">
        {rider.photoUrl && !photoFailed ? (
          <>
            {/* Signed rider photo; private, so no shared optimizer cache. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              className="rider-photo"
              src={rider.photoUrl}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setPhotoFailed(true)}
            />
          </>
        ) : (
          <span className="rider-photo" aria-hidden="true">
            {initials(rider.fullName)}
          </span>
        )}
        <div>
          <p className="type-body-strong">{rider.fullName}</p>
          <p className="muted type-small">
            {[rider.vehiclePlate && `Plate ${rider.vehiclePlate}`, rating && `Rating ${rating}`]
              .filter(Boolean)
              .join(" · ") || "Your rider"}
          </p>
        </div>
      </div>
      {callable ? (
        <ButtonLink href={`tel:${phone}`} block>
          Call rider
        </ButtonLink>
      ) : (
        <p className="muted type-small">The rider&apos;s number isn&apos;t available.</p>
      )}
    </div>
  );
}

/** "Live · updated 1 min ago", "Waiting for GPS", or the tracking problem. */
export function LiveStatus({ query }: { query: ReturnType<typeof useTracking> }) {
  const now = useNow();
  if (query.isError && !query.data)
    return (
      <p className="live-pill" role="status">
        Live location is unavailable right now. We&apos;ll keep trying.
      </p>
    );
  const tracking = query.data;
  if (!tracking) return null;
  if (!tracking.available)
    return (
      <p className="live-pill" role="status">
        Live location appears once the rider starts the delivery route.
      </p>
    );
  const recorded = tracking.location?.recordedAt;
  if (!recorded)
    return (
      <p className="live-pill" role="status">
        Waiting for GPS
      </p>
    );
  const stale = now - Date.parse(recorded) > 5 * 60_000;
  return (
    <p className="live-pill" role="status">
      <span className="live-dot" aria-hidden="true" />
      Live · updated {dataAge(recorded, now)}
      {stale && ". The rider may have moved since then."}
    </p>
  );
}
