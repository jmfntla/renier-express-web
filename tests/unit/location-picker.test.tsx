// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LocationField } from "@/features/addresses/location-picker";
import { ScheduledBooking } from "@/features/bookings/scheduled-booking";
import { loadMaps } from "@/lib/maps/loader";
import { api } from "@/lib/api/client";
import type { LocationSelection } from "@/lib/api/shipping";

vi.mock("@/lib/maps/loader", () => ({
  loadMaps: vi.fn(),
  mapRequest: (promise: Promise<unknown>) => promise,
}));
vi.mock("@/lib/api/client", () => ({ api: vi.fn(), ClientError: class extends Error {} }));
vi.mock("@/features/auth/member-session", () => ({
  useMember: () => ({ id: "member", fullName: "Sender", contactNumber: "09123456789" }),
}));
const settings = {
  deliveryFeePhp: 125,
  cutoffTime: "20:00",
  isPastCutoff: false,
  earliestBookablePickupDate: "2030-10-01",
  coverageAreas: [{ name: "Service area", latitude: 14.55, longitude: 121.02, radiusKm: 10 }],
};
const initial: LocationSelection = {
  formattedAddress: "Original address",
  latitude: 14.55,
  longitude: 121.02,
  placeId: "original",
};
const geocode = vi.fn();
const position = vi.fn();
type Callback = (event?: unknown) => void;
const maps: { handlers: Record<string, Callback> }[] = [];
const markers: {
  handlers: Record<string, Callback>;
  position?: { lat: number; lng: number };
  map: unknown;
}[] = [];
const removed = vi.fn();
const circles: { center?: { lat: number; lng: number }; map: unknown }[] = [];
const clients: QueryClient[] = [];

class Autocomplete extends HTMLElement {
  constructor() {
    super();
    const input = document.createElement("input");
    input.setAttribute("aria-label", "Search places");
    this.attachShadow({ mode: "open" }).appendChild(input);
  }
}
customElements.define("test-place-autocomplete", Autocomplete);
function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}
function providerResult(address = "Selected address") {
  return {
    results: [{ formatted_address: address, place_id: address, types: ["street_address"] }],
  };
}
let user: ReturnType<typeof userEvent.setup>;
beforeEach(() => {
  user = userEvent.setup();
  maps.length = 0;
  markers.length = 0;
  circles.length = 0;
  geocode.mockReset();
  position.mockReset();
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID", "test-map");
  vi.mocked(loadMaps).mockResolvedValue();
  geocode.mockResolvedValue(providerResult());
  vi.mocked(api).mockImplementation(async (path) => {
    if (path === "/api/customer/settings") return settings;
    if (path === "/api/customer/addresses") return [];
    if (path.includes("/capacity/")) return { date: path.split("/").pop(), remainingCapacity: 10 };
    if (path === "/api/customer/bookings")
      return {
        id: "created",
        referenceCode: "REF-MAP",
        currentStatus: "confirmed",
        deliveryFeeAmount: 125,
        codAmount: 250.5,
        totalCollectionAmount: 375.5,
      };
    throw new Error(`Unexpected path ${path}`);
  });
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition: position },
  });
  vi.stubGlobal("google", {
    maps: {
      LatLng: class {
        constructor(private point: { lat: number; lng: number }) {}
        lat() {
          return this.point.lat;
        }
        lng() {
          return this.point.lng;
        }
      },
      importLibrary: async (library: string) => {
        if (library === "maps")
          return {
            Map: class {
              handlers: Record<string, Callback> = {};
              constructor() {
                maps.push(this);
              }
              addListener(name: string, callback: Callback) {
                this.handlers[name] = callback;
                return { remove: removed };
              }
              panTo() {}
              setZoom() {}
              getCenter() {
                return { lat: () => 14.55, lng: () => 121.02 };
              }
            },
            Circle: class {
              center?: { lat: number; lng: number };
              map: unknown;
              constructor(options: { map: unknown; center?: { lat: number; lng: number } }) {
                this.map = options.map;
                this.center = options.center;
                circles.push(this);
              }
              setCenter(center: { lat: number; lng: number }) {
                this.center = center;
              }
              setMap(map: unknown) {
                this.map = map;
              }
              addListener() {
                return { remove: removed };
              }
            },
          };
        if (library === "marker")
          return {
            AdvancedMarkerElement: class {
              handlers: Record<string, Callback> = {};
              position?: { lat: number; lng: number };
              map: unknown;
              constructor(options: { map: unknown; position?: { lat: number; lng: number } }) {
                this.map = options.map;
                this.position = options.position;
                markers.push(this);
              }
              addListener(name: string, callback: Callback) {
                this.handlers[name] = callback;
                return { remove: removed };
              }
            },
          };
        if (library === "places") return { PlaceAutocompleteElement: Autocomplete };
        return {
          Geocoder: class {
            geocode = geocode;
          },
        };
      },
    },
  });
});
afterEach(() => {
  cleanup();
  clients.forEach((client) => client.clear());
  clients.length = 0;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
function mount(element = <Field />) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  });
  clients.push(client);
  return {
    client,
    ...render(<QueryClientProvider client={client}>{element}</QueryClientProvider>),
  };
}
function Field({ value: start }: { value?: LocationSelection }) {
  const [value, setValue] = useState(start);
  return <LocationField label="Pickup location" value={value} onChange={setValue} />;
}
async function open() {
  await user.click(screen.getByRole("button", { name: /^(Choose|Change) location$/ }));
  await waitFor(() =>
    expect(
      (screen.getByRole("button", { name: "Use my current location" }) as HTMLButtonElement)
        .disabled,
    ).toBe(false),
  );
}
function confirm() {
  return screen.getByRole("button", { name: "Confirm location" }) as HTMLButtonElement;
}
async function clickMap(latitude = 14.55, longitude = 121.02) {
  await act(async () =>
    maps.at(-1)!.handlers.click({ latLng: { lat: () => latitude, lng: () => longitude } }),
  );
}
async function selectPlace(
  address: string,
  latitude = 14.55,
  longitude = 121.02,
  fetched = Promise.resolve(),
) {
  const event = new Event("gmp-select");
  Object.assign(event, {
    placePrediction: {
      toPlace: () => ({
        formattedAddress: address,
        id: address,
        location: { lat: () => latitude, lng: () => longitude },
        fetchFields: () => fetched,
      }),
    },
  });
  await act(async () => document.querySelector("test-place-autocomplete")!.dispatchEvent(event));
}

it("confirms a searched address and returns keyboard focus", async () => {
  mount();
  await open();
  expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Pickup location" }));
  await selectPlace("Searched address");
  expect(confirm().disabled).toBe(false);
  await user.click(confirm());
  expect(screen.getByText("Searched address")).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Change location" }));
});
it("works without a map ID and selects the map center through a keyboard-accessible button", async () => {
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID", "");
  const { unmount } = mount();
  await open();
  await act(async () => user.click(screen.getByRole("button", { name: "Use center of map" })));
  expect(confirm().disabled).toBe(false);
  expect(markers).toHaveLength(0);
  expect(circles[0].center).toEqual({ lat: 14.55, lng: 121.02 });
  unmount();
  expect(circles[0].map).toBeNull();
});
it("cancel restores the original address and releases provider resources", async () => {
  mount(<Field value={initial} />);
  await open();
  await clickMap();
  await user.click(screen.getByRole("button", { name: "Cancel" }));
  expect(screen.getByText("Original address")).toBeTruthy();
  expect(markers[0].map).toBeNull();
  expect(removed).toHaveBeenCalledTimes(3);
  expect(document.activeElement).toBe(screen.getByRole("button", { name: "Change location" }));
});
it("rejects an outside-area pin and accepts a corrected pin", async () => {
  mount();
  await open();
  await clickMap(10, 120);
  expect(confirm().disabled).toBe(true);
  expect(screen.getByText(/outside the service area/)).toBeTruthy();
  await clickMap();
  expect(confirm().disabled).toBe(false);
});
it("invalidates the previous address as soon as typing starts", async () => {
  mount(<Field value={initial} />);
  await open();
  expect(confirm().disabled).toBe(false);
  // The SDK's shadow input emits a composed input event to the custom element.
  const search = document
    .querySelector("test-place-autocomplete")!
    .shadowRoot!.querySelector("input")!;
  await user.type(search, "Replacement");
  expect(confirm().disabled).toBe(true);
  await selectPlace("Replacement");
  expect(confirm().disabled).toBe(false);
});
it("a late search result cannot replace a newer map selection", async () => {
  const pending = deferred<void>();
  mount();
  await open();
  await selectPlace("Stale search", 14.55, 121.02, pending.promise);
  await clickMap();
  await act(async () => pending.resolve());
  expect(screen.queryByText("Stale search")).toBeNull();
  expect(screen.getByText("Selected address")).toBeTruthy();
});
it("dragging clears confirmation until reverse geocoding finishes", async () => {
  const pending = deferred<ReturnType<typeof providerResult>>();
  mount(<Field value={initial} />);
  await open();
  geocode.mockReturnValueOnce(pending.promise);
  act(() => markers[0].handlers.dragstart());
  expect(confirm().disabled).toBe(true);
  act(() => {
    markers[0].position = { lat: 14.56, lng: 121.03 };
    markers[0].handlers.dragend();
  });
  expect(confirm().disabled).toBe(true);
  await act(async () => pending.resolve(providerResult("Dragged address")));
  expect(confirm().disabled).toBe(false);
  expect(geocode).toHaveBeenCalledWith({
    location: { lat: 14.56, lng: 121.03 },
    language: "en",
    region: "ph",
  });
});
it("prefers a named street result and normalizes Philippine place names", async () => {
  geocode.mockResolvedValueOnce({
    results: [
      {
        formatted_address: "H25F+F8R, Valero, Makati, Kalakhang Maynila, Pilipinas",
        place_id: "plus",
        types: ["plus_code"],
      },
      {
        formatted_address: "Valero Street, Makati, Kalakhang Maynila, Pilipinas",
        place_id: "street",
        types: ["street_address"],
      },
    ],
  });
  mount();
  await open();
  await clickMap();
  expect(screen.getByText("Valero Street, Makati, Metro Manila, Philippines")).toBeTruthy();
  expect(confirm().disabled).toBe(false);
});
it("does not confirm a bare coordinate returned as an address", async () => {
  geocode.mockResolvedValueOnce({
    results: [{ formatted_address: "14.5500, 121.0200", place_id: "coordinates", types: [] }],
  });
  mount();
  await open();
  await clickMap();
  expect(confirm().disabled).toBe(true);
  expect(screen.getByText(/No address was found/)).toBeTruthy();
});
it("geolocation denial allows another location attempt without rebuilding the map", async () => {
  mount();
  await open();
  position.mockImplementationOnce((_success, fail) => fail({ code: 1 }));
  await user.click(screen.getByRole("button", { name: "Use my current location" }));
  expect(screen.getByText(/Location access was denied/)).toBeTruthy();
  position.mockImplementationOnce((success) =>
    success({ coords: { latitude: 14.55, longitude: 121.02 } }),
  );
  await act(
    async () => await user.click(screen.getByRole("button", { name: "Use my current location" })),
  );
  expect(confirm().disabled).toBe(false);
  expect(maps).toHaveLength(1);
});
it("geocoding failure never confirms old coordinates and search can recover", async () => {
  mount(<Field value={initial} />);
  await open();
  geocode.mockRejectedValueOnce(new Error("Unavailable"));
  await clickMap();
  expect(confirm().disabled).toBe(true);
  expect(screen.getByText(/No address was found/)).toBeTruthy();
  await selectPlace("Recovered");
  expect(confirm().disabled).toBe(false);
});
it("an authorization failure blocks pending and subsequent provider results", async () => {
  const pending = deferred<void>();
  mount();
  await open();
  await selectPlace("Pending", 14.55, 121.02, pending.promise);
  act(() => window.dispatchEvent(new Event("renier-maps-error")));
  await act(async () => pending.resolve());
  await selectPlace("Must not confirm");
  expect(confirm().disabled).toBe(true);
  expect(screen.queryByText("Must not confirm")).toBeNull();
  expect(screen.getByText(/The map could not be authorized/)).toBeTruthy();
  expect(
    (screen.getByRole("button", { name: "Use my current location" }) as HTMLButtonElement).disabled,
  ).toBe(true);
});
it("load failure offers retry and a successful retry creates one usable map", async () => {
  vi.mocked(loadMaps).mockRejectedValueOnce(new Error("Map unavailable"));
  mount();
  await user.click(screen.getByRole("button", { name: "Choose location" }));
  await screen.findByText("Map unavailable");
  expect(confirm().disabled).toBe(true);
  await user.click(screen.getByRole("button", { name: "Retry map" }));
  await waitFor(() => expect(maps).toHaveLength(1));
  await clickMap();
  expect(confirm().disabled).toBe(false);
});
it("a coverage refresh prevents confirmation until the new area is known", async () => {
  const { client } = mount(<Field value={initial} />);
  await open();
  const pending = deferred<typeof settings>();
  vi.mocked(api).mockReturnValueOnce(pending.promise);
  let refreshing!: Promise<void>;
  act(() => {
    refreshing = client.refetchQueries({ queryKey: ["member", "shipping-settings"] });
  });
  await waitFor(() => expect(confirm().disabled).toBe(true));
  await act(async () => {
    pending.resolve(settings);
    await refreshing;
  });
  await waitFor(() => expect(confirm().disabled).toBe(false));
});
it("completes a COD booking from two newly chosen map locations through confirmation", async () => {
  mount(<ScheduledBooking />);
  for (const label of ["Pickup location", "Recipient location"]) {
    const section = screen.getByRole("region", { name: label });
    await user.click(within(section).getByRole("button", { name: "Choose location" }));
    await waitFor(() =>
      expect(
        (screen.getByRole("button", { name: "Use my current location" }) as HTMLButtonElement)
          .disabled,
      ).toBe(false),
    );
    // The recipient is about 400 m from the pickup; the backend rejects the same place.
    const recipient = label === "Recipient location";
    await selectPlace(`${label} address`, recipient ? 14.553 : 14.55, recipient ? 121.022 : 121.02);
    await user.click(confirm());
  }
  await user.type(screen.getByLabelText("Recipient name"), "Recipient");
  await user.type(screen.getByLabelText("Recipient mobile number"), "09123456789");
  await user.click(screen.getByRole("button", { name: "Continue" }));
  // advance() schedules focus on the heading for the next animation frame.
  // Wait for that handoff before starting keyboard input.
  await waitFor(() =>
    expect(document.activeElement).toBe(screen.getByRole("heading", { name: "Book a delivery" })),
  );
  await user.type(screen.getByLabelText("What are you sending?"), "Parcel");
  expect((screen.getByLabelText("What are you sending?") as HTMLTextAreaElement).value).toBe(
    "Parcel",
  );
  await user.click(screen.getByLabelText("Collect payment for the item on delivery"));
  await user.type(screen.getByLabelText("Item amount (PHP)"), "250.50");
  await user.click(screen.getByLabelText("Pickup date"));
  await user.paste("2030-10-01");
  await user.click(screen.getByLabelText("Delivery date"));
  await user.paste("2030-10-02");
  await user.click(screen.getByRole("button", { name: "Review booking" }));
  await screen.findByRole("heading", { name: "Review your booking" });
  await user.click(screen.getByRole("button", { name: "Confirm booking" }));
  await screen.findByRole("heading", { name: "Booking confirmed" });
  const writes = vi.mocked(api).mock.calls.filter(([, options]) => options?.method === "POST");
  expect(writes).toHaveLength(1);
  expect(writes[0][1]?.body).toMatchObject({
    pickupAddress: "Pickup location address",
    pickupLat: 14.55,
    pickupLng: 121.02,
    dropoffAddress: "Recipient location address",
    codAmount: 250.5,
    paymentOnDelivery: true,
  });
  expect(screen.getByRole("link", { name: "View booking" }).getAttribute("href")).toBe(
    "/member/bookings/created",
  );
});
