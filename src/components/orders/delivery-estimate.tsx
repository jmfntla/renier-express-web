import { estimatedArrival, type OrderDetail as Detail } from "@/lib/api/bookings";
import { recordedTime } from "@/lib/api/order-evidence";

// The backend saves one estimate when the order goes out for delivery; its
// minutes count from etaComputedAt.
export function DeliveryEstimate({ order }: { order: Detail }) {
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
