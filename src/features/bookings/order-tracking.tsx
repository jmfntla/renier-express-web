"use client";

import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ClientError } from "@/lib/api/client";
import { useMember } from "@/features/auth/member-session";
import { recordedTime, type OrderTracking as Tracking } from "@/lib/api/order-evidence";
import { RiderMap } from "./rider-map";

export function OrderTracking({ id }: { id: string }) {
  const member = useMember();
  const cache = useQueryClient();
  const [showMap, setShowMap] = useState(false);
  const [mapAttempt, setMapAttempt] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const query = useQuery({
    queryKey: [member.id, "tracking", id],
    queryFn: ({ signal }) =>
      api<Tracking>(`/api/customer/bookings/${encodeURIComponent(id)}/tracking`, { signal }),
    refetchInterval: (query) =>
      query.state.data && query.state.data.status !== "out_for_delivery" ? false : 15000,
  });
  const denied = query.error instanceof ClientError && [401, 403, 404].includes(query.error.status);
  const tracking =
    !denied && query.data?.available && query.data.status === "out_for_delivery"
      ? query.data
      : undefined;
  useEffect(() => {
    if (query.data && query.data.status !== "out_for_delivery")
      void cache.invalidateQueries({ queryKey: [member.id, "booking", id] });
  }, [query.data, cache, member.id, id]);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(timer);
  }, []);
  const location = tracking?.location;
  const time = location ? Date.parse(location.recordedAt) : NaN;
  const old = !Number.isFinite(time) || now - time > 120000 || time > now + 60000;
  const phone = tracking?.rider?.contactNumber.replace(/[\s()-]/g, "");
  const callable = phone && /^\+?\d{7,15}$/.test(phone);
  return (
    <section className="card section-gap" aria-label="Rider tracking">
      <div className="page-heading">
        <h2>Rider tracking</h2>
        <button
          type="button"
          className="text-button"
          disabled={query.isFetching}
          onClick={() => query.refetch()}
        >
          Refresh tracking
        </button>
      </div>
      {query.isPending && <p role="status">Loading rider location...</p>}
      {query.error && (
        <p className="notice danger" role="alert">
          Tracking could not be refreshed.
          {tracking
            ? " The details below are from the last successful update."
            : " Try refreshing again."}
        </p>
      )}
      {query.data && !tracking && !query.error && (
        <p>Rider tracking is not currently available for this order.</p>
      )}
      {tracking?.rider && (
        <div className="rider-identity">
          {tracking.rider.photoUrl && (
            <>
              {/* Signed rider photo is private and must not use a shared optimizer cache. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={tracking.rider.photoUrl}
                className="rider-photo"
                src={tracking.rider.photoUrl}
                alt="Rider photo"
                referrerPolicy="no-referrer"
                onError={(event) => {
                  event.currentTarget.hidden = true;
                }}
              />
            </>
          )}
          <div>
            <h3>{tracking.rider.fullName}</h3>
            {tracking.rider.vehiclePlate && <p>Vehicle: {tracking.rider.vehiclePlate}</p>}
            <p>
              {tracking.rider.ratingCount > 0 && tracking.rider.ratingAverage != null
                ? `${tracking.rider.ratingAverage}/5 · ${tracking.rider.ratingCount} ratings`
                : "No rider ratings yet"}
            </p>
            {callable ? (
              <a className="text-link" href={`tel:${phone}`}>
                Call rider
              </a>
            ) : (
              <p>Contact number unavailable.</p>
            )}
          </div>
        </div>
      )}
      {tracking && !location && <p>No rider location has been recorded yet.</p>}
      {location && (
        <>
          <p>
            Last recorded:{" "}
            <time dateTime={location.recordedAt}>{recordedTime(location.recordedAt)}</time>{" "}
            (Philippine time)
          </p>
          {(old || query.error) && (
            <p className="notice">
              This is an older or unverified location. The rider may have moved.
            </p>
          )}
          {location.accuracy != null && (
            <p className="muted">
              Reported accuracy: approximately {Math.round(location.accuracy)} metres
            </p>
          )}
          <div className="actions">
            <a
              className="text-link"
              href={`https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              Open recorded location
            </a>
            <button
              type="button"
              className="text-button"
              onClick={() => setShowMap((value) => !value)}
            >
              {showMap ? "Hide rider map" : "Show rider map"}
            </button>
          </div>
          {showMap && (
            <RiderMap
              key={mapAttempt}
              latitude={location.latitude}
              longitude={location.longitude}
              retry={() => setMapAttempt((value) => value + 1)}
            />
          )}
        </>
      )}
    </section>
  );
}
