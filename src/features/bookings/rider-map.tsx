"use client";

import { useEffect, useRef, useState } from "react";
import { loadMaps, mapRequest } from "@/lib/maps/loader";

export function RiderMap({
  latitude,
  longitude,
  retry,
}: {
  latitude: number;
  longitude: number;
  retry: () => void;
}) {
  const element = useRef<HTMLDivElement>(null);
  const marker = useRef<google.maps.marker.AdvancedMarkerElement | null>(null);
  const point = useRef<google.maps.Circle | null>(null);
  const map = useRef<google.maps.Map | null>(null);
  const [initial] = useState({ lat: latitude, lng: longitude });
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let disposed = false;
    const authorizationFailure = () =>
      setError("The map could not be authorized. Use the recorded-location link instead.");
    window.addEventListener("renier-maps-error", authorizationFailure);
    void (async () => {
      try {
        await loadMaps();
        const libraries = await mapRequest(
          Promise.all([google.maps.importLibrary("maps"), google.maps.importLibrary("marker")]),
        );
        if (disposed || !element.current) return;
        const { Map, Circle } = libraries[0] as google.maps.MapsLibrary;
        const { AdvancedMarkerElement } = libraries[1] as google.maps.MarkerLibrary;
        map.current = new Map(element.current, {
          center: initial,
          zoom: 15,
          mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID,
          streetViewControl: false,
          mapTypeControl: false,
          fullscreenControl: true,
        });
        if (process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID)
          marker.current = new AdvancedMarkerElement({
            map: map.current,
            position: initial,
            title: "Last recorded rider location",
          });
        else
          point.current = new Circle({
            map: map.current,
            center: initial,
            radius: 12,
            strokeColor: "#ffffff",
            strokeWeight: 2,
            fillColor: "#0b5563",
            fillOpacity: 1,
            clickable: false,
          });
        setReady(true);
      } catch {
        if (!disposed)
          setError(
            "The map is unavailable. You can open the recorded location using the link above.",
          );
      }
    })();
    return () => {
      disposed = true;
      window.removeEventListener("renier-maps-error", authorizationFailure);
      if (marker.current) {
        marker.current.map = null;
        marker.current = null;
      }
      point.current?.setMap(null);
      point.current = null;
      map.current = null;
    };
  }, [initial]);
  useEffect(() => {
    if (marker.current) marker.current.position = { lat: latitude, lng: longitude };
    point.current?.setCenter({ lat: latitude, lng: longitude });
  }, [latitude, longitude, ready]);
  return (
    <div className="section-gap">
      {error ? (
        <div role="alert">
          <p>{error}</p>
          <button type="button" className="text-button" onClick={retry}>
            Retry map
          </button>
        </div>
      ) : (
        <>
          {!ready && <p role="status">Loading rider map...</p>}
          <div ref={element} className="rider-map" aria-label="Last recorded rider location map" />
          {ready && (
            <button
              type="button"
              className="text-button"
              onClick={() => map.current?.setCenter({ lat: latitude, lng: longitude })}
            >
              Center on rider
            </button>
          )}
        </>
      )}
    </div>
  );
}
