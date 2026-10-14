"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { loadMaps, mapRequest } from "@/lib/maps/loader";
import {
  locationSchema,
  withinCoverage,
  type LocationSelection,
  type ShippingSettings,
} from "@/lib/api/shipping";
import { api } from "@/lib/api/client";
import { useMember } from "@/features/auth/member-session";
import { FormMessage } from "@/components/ui/form-controls";
import { normalizePhilippinePlaceNames, selectGeocodedAddress } from "@/lib/maps/geocoding";

export function LocationField({
  label,
  value,
  onChange,
}: {
  label: string;
  value?: LocationSelection;
  onChange: (value?: LocationSelection) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [original, setOriginal] = useState(value);
  const heading = useRef<HTMLHeadingElement>(null),
    trigger = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);
  useEffect(() => {
    if (editing) heading.current?.focus();
    else if (wasEditing.current) trigger.current?.focus();
    wasEditing.current = editing;
  }, [editing]);
  return (
    <section className="location-field" aria-label={label}>
      <h3 ref={heading} tabIndex={-1}>
        {label}
      </h3>
      {editing ? (
        <LocationPicker
          initial={original}
          onConfirm={(location) => {
            onChange(location);
            setEditing(false);
          }}
          onCancel={() => {
            onChange(original);
            setEditing(false);
          }}
        />
      ) : (
        <>
          {value ? <p>{value.formattedAddress}</p> : <p className="muted">Choose a location.</p>}
          <button
            ref={trigger}
            type="button"
            className="button secondary"
            onClick={() => {
              setOriginal(value);
              onChange(undefined);
              setEditing(true);
            }}
          >
            {value ? "Change location" : "Choose location"}
          </button>
        </>
      )}
    </section>
  );
}

function LocationPicker({
  initial,
  onConfirm,
  onCancel,
}: {
  initial?: LocationSelection;
  onConfirm: (value: LocationSelection) => void;
  onCancel: () => void;
}) {
  const member = useMember();
  const settings = useQuery({
    queryKey: [member.id, "shipping-settings"],
    queryFn: ({ signal }) => api<ShippingSettings>("/api/customer/settings", { signal }),
  });
  const [attempt, setAttempt] = useState(0);
  const [selection, setSelection] = useState<LocationSelection | undefined>(initial);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("Loading map...");
  const [ready, setReady] = useState(false);
  const mapElement = useRef<HTMLDivElement>(null),
    searchElement = useRef<HTMLDivElement>(null);
  const locate = useRef<(() => void) | undefined>(undefined);
  const selectCenter = useRef<(() => void) | undefined>(undefined);
  // Keep map setup independent of form rerenders, settings refreshes and input callbacks.
  const startingPoint = useRef(initial);
  const areas = settings.data?.coverageAreas;
  useEffect(() => {
    if (!areas || !mapElement.current || !searchElement.current) return;
    let disposed = false,
      authorizationFailed = false,
      sequence = 0;
    let marker: google.maps.marker.AdvancedMarkerElement | undefined;
    let point: google.maps.Circle | undefined;
    let autocomplete: google.maps.places.PlaceAutocompleteElement | undefined;
    let map: google.maps.Map | undefined;
    const listeners: google.maps.MapsEventListener[] = [];
    const authError = () => {
      authorizationFailed = true;
      startingPoint.current = undefined;
      sequence++;
      setReady(false);
      setSelection(undefined);
      setStatus("");
      setError("The map could not be authorized. Please try again later.");
    };
    window.addEventListener("renier-maps-error", authError);
    async function initialize() {
      try {
        await loadMaps();
        const libraries = await mapRequest(
          Promise.all([
            google.maps.importLibrary("maps"),
            google.maps.importLibrary("marker"),
            google.maps.importLibrary("places"),
            google.maps.importLibrary("geocoding"),
          ]),
        );
        if (disposed || authorizationFailed) return;
        const { Map, Circle } = libraries[0] as google.maps.MapsLibrary;
        const { AdvancedMarkerElement } = libraries[1] as google.maps.MarkerLibrary;
        const { PlaceAutocompleteElement } = libraries[2] as google.maps.PlacesLibrary;
        const { Geocoder } = libraries[3] as google.maps.GeocodingLibrary;
        const center = startingPoint.current ?? areas![0];
        map = new Map(mapElement.current!, {
          center: { lat: center.latitude, lng: center.longitude },
          zoom: startingPoint.current ? 17 : 10,
          mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID,
          streetViewControl: false,
          mapTypeControl: false,
        });
        if (process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID) {
          marker = new AdvancedMarkerElement({
            map,
            gmpDraggable: true,
            title: "Selected location. Drag or use arrow keys to adjust.",
            ...(startingPoint.current
              ? { position: { lat: center.latitude, lng: center.longitude } }
              : {}),
          });
        } else {
          point = new Circle({
            map,
            radius: 12,
            strokeColor: "#ffffff",
            strokeWeight: 2,
            fillColor: "#0b5563",
            fillOpacity: 1,
            draggable: true,
            ...(startingPoint.current
              ? { center: { lat: center.latitude, lng: center.longitude } }
              : {}),
          });
        }
        const geocoder = new Geocoder();
        const begin = () => {
          if (disposed || authorizationFailed) return -1;
          startingPoint.current = undefined;
          const id = ++sequence;
          setSelection(undefined);
          setError("");
          setStatus("Finding address...");
          return id;
        };
        const commit = (id: number, location: LocationSelection) => {
          if (disposed || authorizationFailed || id !== sequence) return;
          const checked = locationSchema.parse(location);
          startingPoint.current = checked;
          const position = { lat: checked.latitude, lng: checked.longitude };
          if (marker) marker.position = position;
          point?.setCenter(position);
          map!.panTo(position);
          map!.setZoom(17);
          setSelection(checked);
          setStatus("");
        };
        const failed = (id: number, message: string) => {
          if (!disposed && !authorizationFailed && id === sequence) {
            setStatus("");
            setError(message);
          }
        };
        async function reverse(lat: number, lng: number, id = begin()) {
          if (id < 0) return;
          try {
            const result = await mapRequest(
              geocoder.geocode({ location: { lat, lng }, language: "en", region: "ph" }),
            );
            const selected = selectGeocodedAddress(result.results);
            if (!selected) throw new Error();
            commit(id, {
              formattedAddress: selected.address,
              latitude: lat,
              longitude: lng,
              placeId: selected.candidate.place_id,
            });
          } catch {
            failed(id, "No address was found here. Search or choose another point.");
          }
        }
        autocomplete = new PlaceAutocompleteElement({ includedRegionCodes: ["ph"] });
        autocomplete.setAttribute("aria-label", "Search for an address");
        autocomplete.addEventListener("input", () => {
          if (begin() >= 0) setStatus("Select an address from the suggestions.");
        });
        autocomplete.addEventListener("gmp-error", () => {
          failed(begin(), "Address search is unavailable. Try the map or retry later.");
        });
        autocomplete.addEventListener("gmp-select", async (event) => {
          const id = begin();
          if (id < 0) return;
          try {
            const place = (
              event as google.maps.places.PlacePredictionSelectEvent
            ).placePrediction.toPlace();
            await mapRequest(place.fetchFields({ fields: ["formattedAddress", "location", "id"] }));
            if (!place.location || !place.formattedAddress) throw new Error();
            commit(id, {
              formattedAddress: normalizePhilippinePlaceNames(place.formattedAddress),
              latitude: place.location.lat(),
              longitude: place.location.lng(),
              placeId: place.id,
            });
          } catch {
            failed(id, "The address could not be loaded. Please select it again.");
          }
        });
        searchElement.current!.replaceChildren(autocomplete);
        listeners.push(
          map.addListener("click", (event: google.maps.MapMouseEvent) => {
            if (event.latLng) void reverse(event.latLng.lat(), event.latLng.lng());
          }),
        );
        const selectedPoint = marker ?? point!;
        listeners.push(
          selectedPoint.addListener("dragstart", () => {
            begin();
          }),
        );
        listeners.push(
          selectedPoint.addListener("dragend", () => {
            const position = marker?.position ?? point?.getCenter();
            if (position) {
              const point = new google.maps.LatLng(position);
              void reverse(point.lat(), point.lng());
            }
          }),
        );
        selectCenter.current = () => {
          const center = map?.getCenter();
          if (center) void reverse(center.lat(), center.lng());
        };
        locate.current = () => {
          const id = begin();
          if (id < 0) return;
          if (!navigator.geolocation) {
            failed(
              id,
              "Your browser does not support location access. Use address search instead.",
            );
            return;
          }
          navigator.geolocation.getCurrentPosition(
            (position) => {
              if (!disposed && id === sequence)
                void reverse(position.coords.latitude, position.coords.longitude, id);
            },
            () =>
              failed(
                id,
                "Location access was denied or unavailable. Use address search or the map instead.",
              ),
            { timeout: 12000, maximumAge: 0, enableHighAccuracy: true },
          );
        };
        setSelection(startingPoint.current);
        setStatus("");
        setReady(true);
      } catch (e) {
        if (!disposed) {
          setStatus("");
          setError(e instanceof Error ? e.message : "The map is unavailable. Please try again.");
        }
      }
    }
    void initialize();
    return () => {
      disposed = true;
      sequence++;
      locate.current = undefined;
      selectCenter.current = undefined;
      listeners.forEach((listener) => listener.remove());
      if (marker) marker.map = null;
      point?.setMap(null);
      autocomplete?.remove();
      window.removeEventListener("renier-maps-error", authError);
    };
  }, [areas, attempt]);
  const covered = selection && areas && withinCoverage(selection, areas);
  return (
    <div className="form-stack map-picker">
      <p>
        Search for an address, choose a point on the map, or use your current location. Check the
        pin before confirming.
      </p>
      {settings.error && (
        <FormMessage>
          Coverage could not be checked.{" "}
          <button type="button" className="text-button" onClick={() => settings.refetch()}>
            Retry coverage
          </button>
        </FormMessage>
      )}
      {error && (
        <FormMessage>
          {error}{" "}
          <button
            type="button"
            className="text-button"
            onClick={() => {
              setReady(false);
              setError("");
              setStatus("Loading map...");
              setAttempt((value) => value + 1);
            }}
          >
            Retry map
          </button>
        </FormMessage>
      )}
      <div ref={searchElement} />
      <div
        className="map-canvas"
        ref={mapElement}
        role="group"
        aria-label="Choose a location on the map"
      />
      <button
        type="button"
        className="text-button"
        disabled={!ready || Boolean(status)}
        onClick={() => selectCenter.current?.()}
      >
        Use center of map
      </button>
      <button
        type="button"
        className="text-button"
        disabled={!ready || Boolean(status)}
        onClick={() => locate.current?.()}
      >
        Use my current location
      </button>
      {status && !settings.error && <p role="status">{status}</p>}
      {selection && <p>{selection.formattedAddress}</p>}
      {selection && areas && !covered && (
        <FormMessage>
          This location is outside the service area. Choose another location.
        </FormMessage>
      )}
      <div className="actions">
        <button
          type="button"
          className="button"
          disabled={
            !ready ||
            !covered ||
            Boolean(status) ||
            Boolean(error) ||
            settings.isFetching ||
            Boolean(settings.error)
          }
          onClick={() => selection && onConfirm(selection)}
        >
          Confirm location
        </button>
        <button type="button" className="button secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}
