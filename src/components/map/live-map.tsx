"use client";
import { useEffect, useRef, useState } from "react";
import { loadMaps, mapRequest } from "@/lib/maps/loader";

type Point = { lat: number; lng: number };

// Map colours from tokens.css (--map-*): the cool neutrals, a navy rider. Used when no cloud
// map style is configured; a configured map ID carries its own style.
const BRAND_STYLE: google.maps.MapTypeStyle[] = [
  { elementType: "geometry", stylers: [{ color: "#f1f3f5" }] },
  { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: "#e0e3e6" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#ffffff" }] },
  { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#e8eaef" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#e8eaef" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#646872" }] },
  { featureType: "poi", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
  { featureType: "poi.business", stylers: [{ visibility: "off" }] },
  { featureType: "transit", stylers: [{ visibility: "off" }] },
];

function riderMarker() {
  const element = document.createElement("div");
  element.className = "map-rider";
  return element;
}

function originMarker() {
  const element = document.createElement("div");
  element.className = "map-origin";
  return element;
}

function destinationMarker() {
  const element = document.createElement("div");
  element.className = "map-destination";
  return element;
}

/**
 * A map with the rider's last location and the delivery point (Brand kit C:
 * rider in dark brown, destination in brand red). It shows no coordinates or
 * accuracy. When the map cannot load it calls `onUnavailable` and renders
 * nothing, so the page shows its text instead of a blank canvas.
 */
export function LiveMap({
  rider,
  origin,
  destination,
  label,
  onUnavailable,
  className,
}: {
  rider?: Point;
  /** The pickup address, drawn as a ring. */
  origin?: Point;
  destination?: Point;
  label: string;
  onUnavailable: () => void;
  className?: string;
}) {
  const element = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const markers = useRef<{ rider?: { setPosition: (point: Point) => void } }>({});
  const [failed, setFailed] = useState(false);
  const [initial] = useState(() => ({ rider, origin, destination }));
  const unavailable = useRef(onUnavailable);
  useEffect(() => {
    unavailable.current = onUnavailable;
  }, [onUnavailable]);

  useEffect(() => {
    let disposed = false;
    const cleanups: (() => void)[] = [];
    const fail = () => {
      if (disposed) return;
      setFailed(true);
      unavailable.current();
    };
    window.addEventListener("renier-maps-error", fail);
    void (async () => {
      try {
        await loadMaps();
        const [maps, markerLibrary] = (await mapRequest(
          Promise.all([google.maps.importLibrary("maps"), google.maps.importLibrary("marker")]),
        )) as [google.maps.MapsLibrary, google.maps.MarkerLibrary];
        if (disposed || !element.current) return;
        const mapId = process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID;
        const start = initial.rider ??
          initial.origin ??
          initial.destination ?? { lat: 14.5995, lng: 120.9842 };
        map.current = new maps.Map(element.current, {
          center: start,
          zoom: 15,
          mapId,
          styles: mapId ? undefined : BRAND_STYLE,
          disableDefaultUI: true,
          zoomControl: true,
          gestureHandling: "cooperative",
          clickableIcons: false,
        });
        const place = (point: Point, kind: "rider" | "origin" | "destination") => {
          if (mapId) {
            const content =
              kind === "rider"
                ? riderMarker()
                : kind === "origin"
                  ? originMarker()
                  : destinationMarker();
            const title =
              kind === "rider"
                ? "Rider"
                : kind === "origin"
                  ? "Pickup address"
                  : "Delivery address";
            const marker = new markerLibrary.AdvancedMarkerElement({
              map: map.current,
              position: point,
              content,
              title,
            });
            cleanups.push(() => (marker.map = null));
            return { setPosition: (next: Point) => (marker.position = next) };
          }
          const circle = new maps.Circle({
            map: map.current,
            center: point,
            radius: kind === "rider" ? 18 : 14,
            strokeColor: kind === "origin" ? "#172033" : "#ffffff",
            strokeWeight: 3,
            fillColor: kind === "rider" ? "#172033" : kind === "origin" ? "#ffffff" : "#d33f49",
            fillOpacity: 1,
            clickable: false,
          });
          cleanups.push(() => circle.setMap(null));
          return { setPosition: (next: Point) => circle.setCenter(next) };
        };
        if (initial.origin) place(initial.origin, "origin");
        if (initial.destination) place(initial.destination, "destination");
        if (initial.rider) markers.current.rider = place(initial.rider, "rider");
        const points = [initial.rider, initial.origin, initial.destination].filter(
          (point): point is Point => Boolean(point),
        );
        if (points.length > 1) {
          const bounds = new google.maps.LatLngBounds();
          points.forEach((point) => bounds.extend(point));
          map.current.fitBounds(bounds, 64);
        }
      } catch {
        fail();
      }
    })();
    return () => {
      disposed = true;
      window.removeEventListener("renier-maps-error", fail);
      cleanups.forEach((cleanup) => cleanup());
      markers.current = {};
      map.current = null;
    };
  }, [initial]);

  useEffect(() => {
    if (rider) markers.current.rider?.setPosition(rider);
  }, [rider]);

  if (failed) return null;
  return (
    <div
      ref={element}
      className={className ? `live-map ${className}` : "live-map"}
      role="img"
      aria-label={label}
    />
  );
}
