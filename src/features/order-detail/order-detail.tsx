"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useMember } from "@/features/auth/member-session";
import { useOnline } from "@/features/auth/connectivity";
import { api, ClientError } from "@/lib/api/client";
import type { OrderDetail as Detail } from "@/lib/api/bookings";
import { dropoffPoint, isClosedOrder } from "@/lib/api/order-rules";
import { Button, ButtonLink } from "@/components/ui/button";
import { LiveMap } from "@/components/map/live-map";
import { mapsConfigured } from "@/lib/maps/loader";
import { clockTime, mobileNumber } from "@/lib/format";
import { OrderHistory, OrderSummary, RouteInfo } from "./order-facts-blocks";
import { ProofSection } from "./order-proof";
import { LiveStatus, RiderRow, trackingDenied, useTracking } from "./live-delivery";
import { StatusBlock, type StatusNotice } from "./status-block";
import { sameDayWaiting } from "./order-story";
import { bookingKey, bookingPath } from "./use-order-write";
import { UnsavedAddresses } from "@/features/booking/unsaved-addresses";

function useOrder(id: string) {
  const member = useMember();
  return useQuery({
    queryKey: bookingKey(member.id, id),
    queryFn: ({ signal }) => api<Detail>(bookingPath(id), { signal }),
    // 10 s while a same-day request waits, 30 s otherwise; stops when closed.
    refetchInterval: (query) => {
      const order = query.state.data;
      if (!order) return 30000;
      if (isClosedOrder(order.currentStatus)) return false;
      return sameDayWaiting(order) ? 10000 : 30000;
    },
    refetchIntervalInBackground: false,
  });
}

function useClock() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/**
 * Order detail (orders-and-booking.md §4, Figma screens 07 to 10, 16 and 42).
 * Out for delivery, the page is the map with a solid panel over it; otherwise
 * the status block leads, with history and proof beside the details.
 */
export function OrderDetail({ id }: { id: string }) {
  const query = useOrder(id);
  const online = useOnline();
  const now = useClock();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const heading = useRef<HTMLHeadingElement>(null);
  const [notice, setNotice] = useState<StatusNotice>();
  const [action] = useState(() => params.get("action"));
  const booked = params.get("booked") === "1";
  const order = query.data;

  // "Booking created" shows once: the flag leaves the address so a reload does not repeat it.
  const [bookedNotice] = useState(booked);
  useEffect(() => {
    if (!booked && !params.get("action")) return;
    router.replace(pathname, { scroll: false });
  }, [booked, params, pathname, router]);

  function done(next: StatusNotice) {
    setNotice(next);
  }
  // After a change, focus the heading once the page shows the new status
  // (the control that started it may be gone). A rating keeps focus on the
  // rating it replaced the form with.
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => {
      if (document.activeElement?.id === "rating-summary") return;
      heading.current?.focus();
    }, 50);
    return () => clearTimeout(timer);
  }, [notice]);

  if (query.isPending)
    return (
      <div className="page" role="status" aria-label="Loading order">
        <div className="order-layout">
          <span className="skeleton skeleton-block" />
          <span className="skeleton skeleton-side" />
        </div>
      </div>
    );

  // Lost access (403/404) removes the cached order too, so its recipient and
  // proof are not left on screen.
  const missing =
    query.error instanceof ClientError && [401, 403, 404].includes(query.error.status);
  if (query.error && (!order || missing)) {
    return (
      <div className="page page-narrow state-page">
        <h1>{missing ? "Order not found" : "This order could not be loaded"}</h1>
        <p className="muted">
          {missing ? "Check the reference, or find it on the Orders page." : query.error.message}
        </p>
        <div className="button-row stack-on-phone">
          {missing ? (
            <ButtonLink href="/member/orders">Go to the Orders page</ButtonLink>
          ) : (
            <Button onClick={() => query.refetch()}>Try again</Button>
          )}
        </div>
      </div>
    );
  }

  if (!order) return null;
  const shownNotice =
    notice ??
    (bookedNotice
      ? {
          tone: "info" as const,
          title: "Booking created.",
          text: sameDayWaiting(order)
            ? "We asked a nearby rider. This page updates when they answer."
            : "We'll update this page when a rider is assigned.",
        }
      : undefined);
  const updated = (
    <p className="muted type-caption updated-line">
      {query.isError
        ? "Couldn't update. Trying again."
        : `Updated ${clockTime(query.dataUpdatedAt)}`}
    </p>
  );
  const proofs = (
    <>
      {order.pod && (
        <ProofSection proof={order.pod} kind="delivery" reread={() => query.refetch()} />
      )}
      {order.pickupProof && (
        <ProofSection proof={order.pickupProof} kind="pickup" reread={() => query.refetch()} />
      )}
    </>
  );
  const statusProps = {
    order,
    now,
    notice: shownNotice,
    headingRef: heading,
    online,
    action,
    onDone: done,
  };

  if (order.currentStatus === "out_for_delivery")
    return <MapLayout order={order} updated={updated} proofs={proofs} statusProps={statusProps} />;

  return (
    <div className="page">
      <div className="order-layout">
        <div className="order-main">
          {bookedNotice && <UnsavedAddresses orderId={order.id} />}
          <div className="card">
            <StatusBlock {...statusProps} />
            {updated}
          </div>
          {(order.pod || order.pickupProof) && (
            <section className="card stack" aria-label="Proof">
              {proofs}
            </section>
          )}
          <div className="card">
            <OrderHistory order={order} />
          </div>
        </div>
        <aside className="order-aside" aria-label="Order details">
          <div className="card">
            <OrderSummary order={order} />
          </div>
          <div className="card">
            <RouteInfo order={order} />
          </div>
        </aside>
      </div>
    </div>
  );
}

function MapLayout({
  order,
  updated,
  proofs,
  statusProps,
}: {
  order: Detail;
  updated: React.ReactNode;
  proofs: React.ReactNode;
  statusProps: React.ComponentProps<typeof StatusBlock>;
}) {
  const tracking = useTracking(order);
  const member = useMember();
  const cache = useQueryClient();
  const [mapFailed, setMapFailed] = useState(false);
  // Tracking sees the status change first; read the order again when it does.
  const trackedStatus = tracking.data?.status;
  useEffect(() => {
    if (trackedStatus && trackedStatus !== "out_for_delivery")
      void cache.invalidateQueries({ queryKey: bookingKey(member.id, order.id) });
  }, [trackedStatus, cache, member.id, order.id]);
  const denied = trackingDenied(tracking.error);
  const location = !denied && tracking.data?.available ? tracking.data.location : null;
  const rider = location ? { lat: location.latitude, lng: location.longitude } : undefined;
  const destination = dropoffPoint(order);
  const showMap = mapsConfigured() && !mapFailed && Boolean(rider ?? destination);
  const directions = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(order.dropoffAddress)}`;
  return (
    <div className={showMap ? "map-page with-map" : "map-page"}>
      {showMap && (
        <div className="map-page-map">
          <LiveMap
            key={rider ? "rider" : "destination"}
            rider={rider}
            destination={destination}
            label={`Map of the delivery to ${order.recipientName}`}
            onUnavailable={() => setMapFailed(true)}
          />
        </div>
      )}
      <div className="map-page-status">
        <LiveStatus query={tracking} />
        {mapFailed && (
          <p className="live-pill">Map unavailable. Your delivery details are shown below.</p>
        )}
      </div>
      <div className="map-panel overlay">
        <StatusBlock
          {...statusProps}
          rider={<RiderRow tracking={tracking.data} denied={trackingDenied(tracking.error)} />}
        />
        {updated}
        <section className="detail-section" aria-labelledby="delivering-to">
          <h2 id="delivering-to" className="type-heading-2">
            Delivering to
          </h2>
          <p className="type-body-strong">
            {order.recipientName} · {mobileNumber(order.recipientContact)}
          </p>
          <p className="muted">{order.dropoffAddress}</p>
          <a className="text-link" href={directions} target="_blank" rel="noopener noreferrer">
            Open in Google Maps
          </a>
        </section>
        {proofs}
        <OrderSummary order={order} />
        <RouteInfo order={order} compact />
        <OrderHistory order={order} />
      </div>
    </div>
  );
}
