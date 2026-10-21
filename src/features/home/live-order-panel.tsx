"use client";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ButtonLink } from "@/components/ui/button";
import { StatusChip } from "@/components/ui/status-chip";
import { LiveMap } from "@/components/map/live-map";
import { orderHref } from "@/components/orders/order-card";
import { useMember } from "@/features/auth/member-session";
import { api } from "@/lib/api/client";
import { dropoffPoint, estimatedArrival } from "@/lib/api/order-rules";
import type { OrderTracking } from "@/lib/api/order-evidence";
import { orderMeta, type OrderListItem } from "@/lib/api/order-facts";
import { mapsConfigured } from "@/lib/maps/loader";

export function trackingKey(memberId: string, id: string) {
  return [memberId, "tracking", id] as const;
}

/**
 * Home's lead while an order is out for delivery (proposal C, map-first): the
 * map with the rider and the destination, and a solid white panel over it that
 * leads with the arrival time. Without a location or a map, the panel stands alone.
 */
export function LiveOrderPanel({ order }: { order: OrderListItem }) {
  const member = useMember();
  const [mapFailed, setMapFailed] = useState(false);
  const tracking = useQuery({
    queryKey: trackingKey(member.id, order.id),
    queryFn: ({ signal }) =>
      api<OrderTracking>(`/api/customer/bookings/${encodeURIComponent(order.id)}/tracking`, {
        signal,
      }),
    refetchInterval: (query) =>
      query.state.data && query.state.data.status !== "out_for_delivery" ? false : 10000,
  });
  const location = tracking.data?.available ? tracking.data.location : null;
  const rider = location ? { lat: location.latitude, lng: location.longitude } : undefined;
  const destination = dropoffPoint(order);
  const showMap = mapsConfigured() && !mapFailed && Boolean(rider ?? destination);
  const arrival = estimatedArrival(order);
  return (
    <section
      className={showMap ? "live-panel with-map" : "live-panel"}
      aria-label={`Out for delivery: ${order.recipientName}`}
    >
      {showMap && (
        <LiveMap
          key={rider ? "rider" : "destination"}
          rider={rider}
          destination={destination}
          label={`Map of the delivery to ${order.recipientName}`}
          onUnavailable={() => setMapFailed(true)}
        />
      )}
      <div className="live-card overlay">
        <div className="live-card-top">
          <p className="muted type-small">
            {arrival && !arrival.passed ? "Arriving around" : "Out for delivery"}
          </p>
          <StatusChip status={order.currentStatus} />
        </div>
        <p className="type-metric">
          {!arrival ? "Today" : arrival.passed ? "Running late" : arrival.time}
        </p>
        <div className="live-card-body">
          <div>
            <p className="type-small-strong">{order.recipientName}</p>
            <p className="muted type-small">{orderMeta(order)}</p>
          </div>
          <ButtonLink
            href={orderHref(order)}
            aria-label={`Track the delivery to ${order.recipientName}`}
          >
            Track
          </ButtonLink>
        </div>
      </div>
    </section>
  );
}
