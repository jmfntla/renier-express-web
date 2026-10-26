"use client";
import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useMember } from "@/features/auth/member-session";
import { api } from "@/lib/api/client";
import { loadMaps, mapRequest } from "@/lib/maps/loader";
import {
  addressAt,
  createPlaceSearch,
  currentPosition,
  type PlaceSuggestion,
} from "@/lib/maps/places";
import { withinCoverage, type LocationSelection, type ShippingSettings } from "@/lib/api/shipping";
import { Button } from "@/components/ui/button";
import { Combobox } from "@/components/ui/combobox";
import { Dialog, DialogActions } from "@/components/ui/dialog";
import { Icon } from "@/components/ui/icon";

export type PickerKind = "pickup" | "delivery" | "address";

const titles: Record<PickerKind, string> = {
  pickup: "Choose pickup address",
  delivery: "Choose delivery address",
  address: "Choose address on the map",
};

export function useShippingSettings() {
  const member = useMember();
  return useQuery({
    queryKey: [member.id, "shipping-settings"],
    queryFn: ({ signal }) => api<ShippingSettings>("/api/customer/settings", { signal }),
  });
}

type Readout =
  | { state: "idle" }
  | { state: "finding" }
  | { state: "found"; location: LocationSelection }
  | { state: "unnamed" };

/**
 * The map picker (account-and-addresses.md §3.3, Figma screen 12). The pin is
 * fixed at the centre: the member pans the map, clicks a point or searches,
 * and the spot under the pin is named. One Cancel and one "Use this address".
 * No coordinates are shown.
 */
export function LocationPickerDialog({
  open,
  kind,
  initial,
  onCancel,
  onChoose,
}: {
  open: boolean;
  kind: PickerKind;
  initial?: LocationSelection;
  onCancel: () => void;
  onChoose: (location: LocationSelection) => void;
}) {
  const settings = useShippingSettings();
  const search = useRef<HTMLInputElement>(null);
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={titles[kind]}
      initialFocus={search}
      className="picker-dialog"
    >
      {open && (
        <PickerBody
          key={initial?.placeId ?? initial?.formattedAddress ?? "new"}
          initial={initial}
          settings={settings}
          searchRef={search}
          onCancel={onCancel}
          onChoose={onChoose}
        />
      )}
    </Dialog>
  );
}

function PickerBody({
  initial,
  settings,
  searchRef,
  onCancel,
  onChoose,
}: {
  initial?: LocationSelection;
  settings: ReturnType<typeof useShippingSettings>;
  searchRef: React.RefObject<HTMLInputElement | null>;
  onCancel: () => void;
  onChoose: (location: LocationSelection) => void;
}) {
  const mapElement = useRef<HTMLDivElement>(null);
  const map = useRef<google.maps.Map | null>(null);
  const skipNextIdle = useRef(Boolean(initial));
  const sequence = useRef(0);
  const [attempt, setAttempt] = useState(0);
  const [mapError, setMapError] = useState(false);
  const [ready, setReady] = useState(false);
  const [readout, setReadout] = useState<Readout>(
    initial ? { state: "found", location: initial } : { state: "idle" },
  );
  const [query, setQuery] = useState("");
  const [listOpen, setListOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [searchProblem, setSearchProblem] = useState("");
  const [locateProblem, setLocateProblem] = useState("");
  const [searcher] = useState(() => createPlaceSearch());
  const areas = settings.data?.coverageAreas;

  async function name(lat: number, lng: number) {
    const id = ++sequence.current;
    setReadout({ state: "finding" });
    try {
      const location = await addressAt(lat, lng);
      if (id !== sequence.current) return;
      setReadout(location ? { state: "found", location } : { state: "unnamed" });
    } catch {
      if (id === sequence.current) setReadout({ state: "unnamed" });
    }
  }

  useEffect(() => {
    if (!areas || !mapElement.current) return;
    let disposed = false;
    const naming = sequence;
    const listeners: google.maps.MapsEventListener[] = [];
    const failed = () => {
      if (!disposed) setMapError(true);
    };
    window.addEventListener("renier-maps-error", failed);
    void (async () => {
      try {
        await loadMaps();
        const { Map } = (await mapRequest(
          google.maps.importLibrary("maps"),
        )) as google.maps.MapsLibrary;
        if (disposed || !mapElement.current) return;
        const start = initial ?? areas[0];
        map.current = new Map(mapElement.current, {
          center: { lat: start.latitude, lng: start.longitude },
          zoom: initial ? 17 : 12,
          mapId: process.env.NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID,
          disableDefaultUI: true,
          zoomControl: true,
          clickableIcons: false,
        });
        listeners.push(
          map.current.addListener("click", (event: google.maps.MapMouseEvent) => {
            if (event.latLng) map.current?.panTo(event.latLng);
          }),
          map.current.addListener("idle", () => {
            if (skipNextIdle.current) {
              skipNextIdle.current = false;
              return;
            }
            const center = map.current?.getCenter();
            if (center) void name(center.lat(), center.lng());
          }),
        );
        setReady(true);
      } catch {
        failed();
      }
    })();
    return () => {
      disposed = true;
      naming.current++;
      listeners.forEach((listener) => listener.remove());
      window.removeEventListener("renier-maps-error", failed);
      map.current = null;
    };
  }, [areas, attempt, initial]);

  // Search as the member types (after a short pause).
  useEffect(() => {
    const text = query.trim();
    if (text.length < 3) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const results = await searcher(text);
        if (!current) return;
        setSuggestions(results);
        setSearchProblem("");
      } catch {
        if (current) setSearchProblem("Address search is unavailable. Move the map instead.");
      }
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, searcher]);

  function moveTo(location: LocationSelection) {
    sequence.current++;
    skipNextIdle.current = true;
    map.current?.setCenter({ lat: location.latitude, lng: location.longitude });
    map.current?.setZoom(17);
    setReadout({ state: "found", location });
  }

  async function locate() {
    setLocateProblem("");
    try {
      const point = await currentPosition();
      map.current?.setCenter(point);
      map.current?.setZoom(17);
    } catch (e) {
      setLocateProblem((e as Error).message);
    }
  }

  const location = readout.state === "found" ? readout.location : undefined;
  const outside = Boolean(location && areas && !withinCoverage(location, areas));
  const blocked = !location || outside || !areas;
  const reason = !location
    ? "Choose a point first."
    : outside
      ? "We don't deliver here yet. Choose a place inside the delivery area."
      : undefined;

  return (
    <div className="picker">
      <div className="field">
        <label htmlFor="picker-search">Search</label>
        <Combobox
          id="picker-search"
          inputRef={searchRef}
          value={query}
          onValueChange={(value) => {
            setQuery(value);
            if (value.trim().length < 3) setSuggestions([]);
          }}
          open={listOpen}
          onOpenChange={setListOpen}
          placeholder="Search for an address"
          options={suggestions.map((suggestion) => ({
            id: suggestion.id,
            label: suggestion.text,
            onChoose: async () => {
              setListOpen(false);
              setQuery(suggestion.text);
              try {
                moveTo(await suggestion.select());
              } catch (e) {
                setSearchProblem((e as Error).message);
              }
            },
          }))}
          status={searchProblem || undefined}
        />
      </div>
      {settings.isError ? (
        <div className="picker-problem" role="alert">
          <p>We couldn&apos;t check the delivery area.</p>
          <Button variant="secondary" small onClick={() => settings.refetch()}>
            Try again
          </Button>
        </div>
      ) : mapError ? (
        <div className="picker-problem" role="alert">
          <p>The map couldn&apos;t load.</p>
          <Button
            variant="secondary"
            small
            onClick={() => {
              setMapError(false);
              setReady(false);
              setAttempt((value) => value + 1);
            }}
          >
            Try again
          </Button>
        </div>
      ) : (
        <div className="picker-map">
          <div ref={mapElement} className="picker-canvas" aria-label="Map" role="application" />
          <span className="picker-pin" aria-hidden="true">
            <Icon name="pin" />
          </span>
          {!ready && <p className="picker-loading muted">Loading the map…</p>}
        </div>
      )}
      <div>
        <Button variant="text" onClick={() => void locate()} disabled={!ready}>
          Use my current location
        </Button>
        {locateProblem && <p className="field-error">{locateProblem}</p>}
      </div>
      <p className="picker-readout" role="status" id="picker-readout">
        <Icon name="pin" size={20} />
        <span>
          {readout.state === "finding"
            ? "Finding this address…"
            : readout.state === "unnamed"
              ? "Search for the address or move the pin so we can name this spot."
              : location
                ? location.formattedAddress
                : "Move the map so the pin is on the place."}
        </span>
      </p>
      {outside && (
        <p className="field-error" id="picker-reason">
          We don&apos;t deliver here yet. Choose a place inside the delivery area.
        </p>
      )}
      <DialogActions>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button
          disabled={blocked}
          aria-describedby={reason ? "picker-reason-text" : undefined}
          onClick={() => location && onChoose(location)}
        >
          Use this address
        </Button>
      </DialogActions>
      {reason && (
        <span id="picker-reason-text" hidden>
          {reason}
        </span>
      )}
    </div>
  );
}
