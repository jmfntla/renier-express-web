"use client";
import { loadMaps, mapRequest } from "./loader";
import { normalizePhilippinePlaceNames, selectGeocodedAddress } from "./geocoding";
import type { LocationSelection } from "@/lib/api/shipping";

export type PlaceSuggestion = {
  id: string;
  text: string;
  select: () => Promise<LocationSelection>;
};

let places: Promise<google.maps.PlacesLibrary> | undefined;
async function placesLibrary() {
  await loadMaps();
  places ??= mapRequest(google.maps.importLibrary("places")) as Promise<google.maps.PlacesLibrary>;
  return places.catch((error) => {
    places = undefined;
    throw error;
  });
}

/**
 * Address suggestions in the Philippines for what the member typed. One
 * session token covers the typing and the place they choose.
 */
export function createPlaceSearch() {
  let token: google.maps.places.AutocompleteSessionToken | undefined;
  return async function search(input: string): Promise<PlaceSuggestion[]> {
    const library = await placesLibrary();
    token ??= new library.AutocompleteSessionToken();
    const { suggestions } = await mapRequest(
      library.AutocompleteSuggestion.fetchAutocompleteSuggestions({
        input,
        includedRegionCodes: ["ph"],
        sessionToken: token,
      }),
    );
    return suggestions.flatMap((suggestion) => {
      const prediction = suggestion.placePrediction;
      if (!prediction) return [];
      return [
        {
          id: prediction.placeId,
          text: normalizePhilippinePlaceNames(prediction.text.toString()),
          select: async () => {
            const place = prediction.toPlace();
            await mapRequest(place.fetchFields({ fields: ["formattedAddress", "location", "id"] }));
            token = undefined;
            if (!place.location || !place.formattedAddress)
              throw new Error("The address could not be loaded. Choose it again.");
            return {
              formattedAddress: normalizePhilippinePlaceNames(place.formattedAddress),
              latitude: place.location.lat(),
              longitude: place.location.lng(),
              placeId: place.id,
            };
          },
        },
      ];
    });
  };
}

let geocoder: google.maps.Geocoder | undefined;
/** The named address at a point, or undefined for an unnamed spot. */
export async function addressAt(lat: number, lng: number) {
  await loadMaps();
  if (!geocoder) {
    const { Geocoder } = (await mapRequest(
      google.maps.importLibrary("geocoding"),
    )) as google.maps.GeocodingLibrary;
    geocoder = new Geocoder();
  }
  const result = await mapRequest(
    geocoder.geocode({ location: { lat, lng }, language: "en", region: "ph" }),
  );
  const selected = selectGeocodedAddress(result.results);
  if (!selected) return undefined;
  return {
    formattedAddress: selected.address,
    latitude: lat,
    longitude: lng,
    placeId: selected.candidate.place_id,
  } satisfies LocationSelection;
}

/** The browser's position, as a promise. */
export function currentPosition() {
  return new Promise<{ lat: number; lng: number }>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Location access is off. Search or move the map instead."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => resolve({ lat: position.coords.latitude, lng: position.coords.longitude }),
      () => reject(new Error("Location access is off. Search or move the map instead.")),
      { timeout: 12000, maximumAge: 0, enableHighAccuracy: true },
    );
  });
}
