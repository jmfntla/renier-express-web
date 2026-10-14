"use client";
import { useOnline } from "@/features/auth/connectivity";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useMember } from "@/features/auth/member-session";
import { api, ClientError } from "@/lib/api/client";
import { estimatedArrival, type OrderDetail as Detail } from "@/lib/api/bookings";
import { ParcelLines } from "@/components/orders/parcel-lines";
import { FormMessage } from "@/components/ui/form-controls";
import { OrderActions } from "./order-actions";
import { OrderProofSection } from "./order-proof";
import { recordedTime } from "@/lib/api/order-evidence";
import { IntradayMessage } from "./intraday-progress";
import { OrderTracking } from "./order-tracking";
import { orderStatusTone } from "@/lib/api/order-actions";
const money = (value: number) =>
  new Intl.NumberFormat("en-PH", { style: "currency", currency: "PHP" }).format(value);
export function OrderDetail({ id }: { id: string }) {
  const member = useMember();
  const online = useOnline();
  const query = useQuery({
    queryKey: [member.id, "booking", id],
    queryFn: ({ signal }) =>
      api<Detail>(`/api/customer/bookings/${encodeURIComponent(id)}`, { signal }),
    refetchInterval: (query) => (query.state.data?.intradayExpiresAt ? 15000 : 30000),
    refetchIntervalInBackground: false,
  });
  const denied = query.error instanceof ClientError && [401, 403, 404].includes(query.error.status);
  const order = denied ? undefined : query.data;
  return (
    <>
      <Link className="text-link" href="/member/orders">
        ← Orders
      </Link>
      {query.isPending && <p role="status">Loading order...</p>}
      {query.error && (
        <FormMessage>
          {query.error.message}{" "}
          <button type="button" className="text-button" onClick={() => query.refetch()}>
            Try again
          </button>
        </FormMessage>
      )}
      {order && (
        <>
          <div className="page-heading section-gap">
            <h1>{order.referenceCode}</h1>
            <span className={`status-badge ${orderStatusTone(order.currentStatus)}`}>
              {order.currentStatus.replaceAll("_", " ")}
            </span>
          </div>
          <IntradayMessage order={order} />
          <div className="settings-grid">
            <section className="card">
              <h2>Pickup</h2>
              {order.orderedByName && (
                <p>
                  {order.orderedByName}
                  {order.orderedByContact && (
                    <>
                      <br />
                      {order.orderedByContact}
                    </>
                  )}
                </p>
              )}
              <p>{order.pickupAddress}</p>
              <p className="muted">{order.preferredPickupDate.slice(0, 10)}</p>
            </section>
            <section className="card">
              <h2>Delivery</h2>
              <p>
                {order.recipientName}
                <br />
                {order.recipientContact}
              </p>
              <p>{order.dropoffAddress}</p>
              <p className="muted">
                {order.preferredDeliveryDate.slice(0, 10)}
                {order.timeWindowPreference ? ` · ${order.timeWindowPreference}` : ""}
              </p>
            </section>
            <section className="card">
              <h2>Package</h2>
              <p>{order.itemDescription}</p>
              <ParcelLines parcel={order} />
            </section>
            <section className="card">
              <h2>Payment</h2>
              <dl className="detail-list">
                <dt>Cash on delivery</dt>
                <dd>
                  {order.paymentOnDelivery === true || (order.codAmount ?? 0) > 0 ? "Yes" : "No"}
                </dd>
                {order.deliveryFeeAmount !== undefined && (
                  <>
                    <dt>Flat delivery fee</dt>
                    <dd>{money(order.deliveryFeeAmount)}</dd>
                  </>
                )}
                {(order.paymentOnDelivery === true || (order.codAmount ?? 0) > 0) &&
                  order.codAmount !== undefined && (
                    <>
                      <dt>Item amount to collect</dt>
                      <dd>{money(order.codAmount)}</dd>
                    </>
                  )}
                {order.totalCollectionAmount !== undefined && (
                  <>
                    <dt>Recipient total due</dt>
                    <dd>{money(order.totalCollectionAmount)}</dd>
                  </>
                )}
                {order.paymentStatus && (
                  <>
                    <dt>Payment status</dt>
                    <dd>{order.paymentStatus.replaceAll("_", " ")}</dd>
                  </>
                )}
              </dl>
              {order.totalCollectionAmount === undefined &&
                order.codAmount === undefined &&
                order.deliveryFeeAmount === undefined && (
                  <p className="muted">No payment amount recorded.</p>
                )}
            </section>
          </div>
          {(!online || query.error) && (
            <p className="notice">
              Read-only details last loaded{" "}
              {recordedTime(new Date(query.dataUpdatedAt).toISOString())} (Philippine time).
              Reconnect and refresh before making changes.
            </p>
          )}
          {online && !query.error && <OrderActions key={id} order={order} />}
          {online && !query.error && order.currentStatus === "out_for_delivery" && (
            <OrderTracking key={id} id={id} />
          )}
          {order.currentStatus === "out_for_delivery" && order.estimatedDeliveryMinutes != null && (
            <DeliveryEstimate order={order} />
          )}
          {order.failedAttemptCount !== undefined && order.failedAttemptCount > 0 && (
            <p className="section-gap">
              {order.failedAttemptCount} failed delivery{" "}
              {order.failedAttemptCount === 1 ? "attempt" : "attempts"}
            </p>
          )}
          {online && !query.error && order.pickupProof && (
            <OrderProofSection
              title="Pickup proof"
              proof={order.pickupProof}
              refresh={() => query.refetch({ throwOnError: true })}
            />
          )}
          {online && !query.error && order.pod && (
            <OrderProofSection
              title="Delivery proof"
              proof={order.pod}
              refresh={() => query.refetch({ throwOnError: true })}
            />
          )}
          <section className="card section-gap">
            <div className="page-heading">
              <h2>Order history</h2>
              <button
                type="button"
                className="text-button"
                disabled={query.isFetching}
                onClick={() => query.refetch()}
              >
                Refresh
              </button>
            </div>
            <ol className="timeline">
              {order.history.map((event) => (
                <li className={orderStatusTone(event.toStatus)} key={event.id}>
                  <strong>{event.toStatus.replaceAll("_", " ")}</strong>
                  <time dateTime={event.createdAt}>
                    {new Intl.DateTimeFormat("en-PH", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Asia/Manila",
                    }).format(new Date(event.createdAt))}
                  </time>
                  {event.remarks && <p>{event.remarks}</p>}
                </li>
              ))}
            </ol>
            {!order.history.length && <p className="muted">No updates recorded.</p>}
          </section>
        </>
      )}
    </>
  );
}

// The backend saves one estimate when the order goes out for delivery; its
// minutes count from etaComputedAt.
function DeliveryEstimate({ order }: { order: Detail }) {
  const arrival = estimatedArrival(order);
  const source =
    order.etaSource === "xgboost"
      ? "Model estimate"
      : order.etaSource === "rule_based"
        ? "Standard estimate"
        : "Delivery estimate";
  return (
    <section className="card section-gap" aria-label="Delivery estimate">
      <h2>Delivery estimate</h2>
      {arrival ? (
        <p>
          Expected around <strong>{arrival.time}</strong> (Philippine time)
        </p>
      ) : (
        <p>
          About {Math.round(order.estimatedDeliveryMinutes!)} minutes from when it was calculated
        </p>
      )}
      <p className="muted">
        {source}
        {order.etaComputedAt
          ? ` · Calculated ${recordedTime(order.etaComputedAt)} (Philippine time)`
          : " · Calculation time unavailable"}
      </p>
      {arrival?.passed && (
        <p className="muted">
          The expected time has passed. The rider may still be on the way; check the tracking above.
        </p>
      )}
    </section>
  );
}
