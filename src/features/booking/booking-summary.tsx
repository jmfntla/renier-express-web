"use client";
import { useState } from "react";
import type { BookingDraft } from "@/features/bookings/booking-draft";
import { moneyCentavos, type ShippingSettings } from "@/lib/api/shipping";
import { timeWindowLabel } from "@/lib/api/order-status";
import { LiveMap } from "@/components/map/live-map";
import { mapsConfigured } from "@/lib/maps/loader";
import { longDate, money } from "@/lib/format";
import type { Service } from "./booking-rules";

/**
 * Summary beside the steps (orders-and-booking.md §3.2): the route on the
 * map, where and when, the fee and what the recipient pays. The backend
 * collects the delivery fee and any item amount from the recipient
 * (totalCollectionAmount), as the app's "Recipient total due" says. On the
 * review step only the map stays: the review lists everything itself.
 */
export function BookingSummary({
  draft,
  service,
  settings,
  pickupLabel,
  mapOnly = false,
}: {
  draft: BookingDraft;
  service: Service;
  settings?: ShippingSettings;
  pickupLabel?: string;
  mapOnly?: boolean;
}) {
  const [mapFailed, setMapFailed] = useState(false);
  const fee = settings?.deliveryFeePhp;
  const centavos = draft.cod ? (moneyCentavos(draft.itemAmount) ?? 0) : 0;
  const total = fee === undefined ? undefined : (Math.round(fee * 100) + centavos) / 100;
  const pickup = draft.pickup
    ? [pickupLabel, draft.pickup.formattedAddress].filter(Boolean).join(" · ")
    : "Not chosen yet";
  const dropoff = draft.dropoff
    ? [draft.recipientName.trim(), draft.dropoff.formattedAddress].filter(Boolean).join(" · ")
    : "Not chosen yet";
  const pickupDate =
    service === "intraday"
      ? "Today"
      : draft.pickupDate
        ? longDate(draft.pickupDate)
        : "Not chosen yet";
  const deliveryDate = draft.deliveryDate
    ? `${longDate(draft.deliveryDate)}${service === "scheduled" ? `, ${timeWindowLabel(draft.timeWindow).toLowerCase()}` : ""}`
    : "Not chosen yet";
  const showMap = mapsConfigured() && !mapFailed && Boolean(draft.pickup && draft.dropoff);
  if (mapOnly && !showMap) return null;
  return (
    <aside
      className="booking-summary"
      aria-label={mapOnly ? "Map" : undefined}
      aria-labelledby={mapOnly ? undefined : "summary-title"}
    >
      {showMap && (
        <div className="summary-map">
          <LiveMap
            key={`${draft.pickup!.formattedAddress}|${draft.dropoff!.formattedAddress}`}
            origin={{ lat: draft.pickup!.latitude, lng: draft.pickup!.longitude }}
            destination={{ lat: draft.dropoff!.latitude, lng: draft.dropoff!.longitude }}
            label="Map of the pickup and delivery addresses"
            onUnavailable={() => setMapFailed(true)}
          />
        </div>
      )}
      {!mapOnly && (
        <div className="card summary-card">
          <h2 id="summary-title" className="type-heading-2">
            Summary
          </h2>
          <dl className="facts summary-facts">
            <div>
              <dt>From</dt>
              <dd>{pickup}</dd>
            </div>
            <div>
              <dt>To</dt>
              <dd>{dropoff}</dd>
            </div>
            <div>
              <dt>Pickup</dt>
              <dd>{pickupDate}</dd>
            </div>
            <div>
              <dt>Delivery</dt>
              <dd>{deliveryDate}</dd>
            </div>
          </dl>
          <dl className="summary-money">
            <div>
              <dt>Delivery fee</dt>
              <dd>{fee === undefined ? "Shown before you book" : money(fee)}</dd>
            </div>
            {draft.cod && (
              <div>
                <dt>Item amount</dt>
                <dd>{centavos ? money(centavos / 100) : "Not entered yet"}</dd>
              </div>
            )}
            <div className="summary-total">
              <dt>Recipient pays</dt>
              <dd>{total === undefined ? "Shown before you book" : money(total)}</dd>
            </div>
          </dl>
          <p className="muted type-small">Paid by the recipient on delivery.</p>
        </div>
      )}
    </aside>
  );
}
