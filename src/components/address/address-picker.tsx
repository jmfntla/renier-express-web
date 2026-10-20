"use client";
import { useEffect, useRef, useState } from "react";
import { toLocation, type LocationSelection, type SavedAddress } from "@/lib/api/shipping";
import {
  addressAt,
  createPlaceSearch,
  currentPosition,
  type PlaceSuggestion,
} from "@/lib/maps/places";
import { Button } from "@/components/ui/button";
import { Combobox, type ComboOption } from "@/components/ui/combobox";
import { FieldLabel } from "@/components/ui/form-controls";
import { Icon } from "@/components/ui/icon";
import { LocationPickerDialog } from "@/components/address/location-picker-dialog";

/**
 * One address control per leg (ui-structure.md reconciled decisions). Typing
 * searches saved addresses first, then places; choosing a result commits it.
 * "Adjust on map" opens the shared map picker.
 */
export function AddressPicker({
  id,
  leg,
  label,
  value,
  savedLabel,
  saved,
  error,
  hint,
  disabled,
  onChoose,
}: {
  id: string;
  leg: "pickup" | "delivery";
  label: string;
  value?: LocationSelection;
  /** The saved address's label when the value came from one. */
  savedLabel?: string;
  saved: SavedAddress[];
  error?: string;
  hint?: React.ReactNode;
  disabled?: boolean;
  onChoose: (location: LocationSelection, from?: SavedAddress) => void;
}) {
  const [editing, setEditing] = useState(!value);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [places, setPlaces] = useState<PlaceSuggestion[]>([]);
  const [searchProblem, setSearchProblem] = useState("");
  const [busy, setBusy] = useState("");
  const [searchAttempt, setSearchAttempt] = useState(0);
  const [searcher] = useState(() => createPlaceSearch());
  const input = useRef<HTMLInputElement>(null);
  const change = useRef<HTMLButtonElement>(null);
  const focusInput = useRef(false);
  const focusChange = useRef(false);

  // A value set from outside (the saved pickup on load) closes the search.
  const [seen, setSeen] = useState(value);
  if (seen !== value) {
    setSeen(value);
    if (value) setEditing(false);
  }

  useEffect(() => {
    if (editing && focusInput.current) {
      focusInput.current = false;
      input.current?.focus();
    }
    if (!editing && focusChange.current) {
      focusChange.current = false;
      change.current?.focus();
    }
  }, [editing]);

  useEffect(() => {
    const text = query.trim();
    if (text.length < 3) return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const results = await searcher(text);
        if (!current) return;
        setPlaces(results);
        setSearchProblem("");
      } catch {
        if (current)
          setSearchProblem(
            saved.length
              ? "Address search is unavailable. Choose a saved address, or try again."
              : "Address search is unavailable. Choose the place on the map, or try again.",
          );
      }
    }, 300);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [query, searcher, searchAttempt, saved.length]);

  function commit(location: LocationSelection, from?: SavedAddress) {
    onChoose(location, from);
    setOpen(false);
    setQuery("");
    setPlaces([]);
    focusChange.current = true;
    setEditing(false);
  }

  async function locateMe() {
    setBusy("Finding your location…");
    setSearchProblem("");
    try {
      const point = await currentPosition();
      const location = await addressAt(point.lat, point.lng);
      if (!location)
        throw new Error("Search for the address or move the pin so we can name this spot.");
      commit(location);
    } catch (e) {
      setSearchProblem((e as Error).message);
    } finally {
      setBusy("");
    }
  }

  const text = query.trim().toLowerCase();
  const savedMatches = saved.filter(
    (address) =>
      !text ||
      address.label.toLowerCase().includes(text) ||
      address.formattedAddress.toLowerCase().includes(text),
  );
  const options: ComboOption[] = [
    ...savedMatches.map((address) => ({
      id: address.id,
      group: "Saved",
      label: address.label,
      detail: address.formattedAddress,
      onChoose: () => commit(toLocation(address), address),
    })),
    ...(text.length >= 3 ? places : []).map((place) => ({
      id: place.id,
      group: "Search results",
      label: place.text,
      icon: "search" as const,
      onChoose: async () => {
        setBusy("Loading the address…");
        try {
          commit(await place.select());
        } catch (e) {
          setSearchProblem((e as Error).message);
        } finally {
          setBusy("");
        }
      },
    })),
    ...(leg === "pickup"
      ? [
          {
            id: "current",
            group: "More ways",
            label: "Use my current location",
            icon: "pin" as const,
            onChoose: () => void locateMe(),
          },
        ]
      : []),
    {
      id: "map",
      group: "More ways",
      label: "Choose on the map",
      icon: "pin" as const,
      onChoose: () => {
        setOpen(false);
        setMapOpen(true);
      },
    },
  ];
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ");

  return (
    <div className="field address-picker">
      {!editing && value ? (
        <span className="field-label" id={`${id}-label`}>
          {label}
          <span className="required-mark" aria-hidden="true">
            *
          </span>
        </span>
      ) : (
        <FieldLabel htmlFor={id} label={label} markRequired />
      )}
      {!editing && value ? (
        <div
          className="address-chosen"
          role="group"
          aria-labelledby={`${id}-label`}
          aria-describedby={describedBy || undefined}
        >
          <Icon name="pin" size={20} />
          <div>
            <p className="type-body-strong">{savedLabel ?? value.formattedAddress}</p>
            {savedLabel && <p className="muted type-small">{value.formattedAddress}</p>}
          </div>
          <div className="address-chosen-actions">
            <Button variant="text" small disabled={disabled} onClick={() => setMapOpen(true)}>
              Adjust on map
            </Button>
            <Button
              ref={change}
              variant="text"
              small
              disabled={disabled}
              aria-label={`Change ${label.toLowerCase()}`}
              onClick={() => {
                focusInput.current = true;
                setEditing(true);
              }}
            >
              Change
            </Button>
          </div>
        </div>
      ) : (
        <Combobox
          id={id}
          inputRef={input}
          value={query}
          onValueChange={(next) => {
            setQuery(next);
            if (next.trim().length < 3) setPlaces([]);
          }}
          open={open}
          onOpenChange={setOpen}
          options={options}
          disabled={disabled}
          invalid={Boolean(error)}
          describedBy={describedBy || undefined}
          placeholder={saved.length ? "Choose a saved address or search" : "Search for an address"}
          onEscape={() => {
            if (value) {
              focusChange.current = true;
              setEditing(false);
            }
          }}
          status={
            busy ||
            (searchProblem ? (
              <>
                {searchProblem}{" "}
                <Button
                  variant="text"
                  small
                  onClick={() => {
                    setSearchProblem("");
                    setSearchAttempt((value) => value + 1);
                  }}
                >
                  Try again
                </Button>
              </>
            ) : text.length >= 3 && !places.length ? (
              "Searching…"
            ) : undefined)
          }
        />
      )}
      {hint && (
        <small id={`${id}-hint`} className="field-hint">
          {hint}
        </small>
      )}
      {error && (
        <small id={`${id}-error`} className="field-error">
          {error}
        </small>
      )}
      <LocationPickerDialog
        open={mapOpen}
        kind={leg}
        initial={value}
        onCancel={() => setMapOpen(false)}
        onChoose={(location) => {
          setMapOpen(false);
          commit(location);
        }}
      />
    </div>
  );
}
