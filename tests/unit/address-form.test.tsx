// @vitest-environment jsdom
// Adding a saved address through place search, with a mocked Maps SDK (the
// browser suites run without a Maps key).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AddressFormPage } from "@/features/addresses/address-form";
import { takeSavedNote } from "@/features/addresses/address-notice";
import { loadMaps } from "@/lib/maps/loader";
import { api } from "@/lib/api/client";

vi.mock("@/lib/maps/loader", () => ({
  loadMaps: vi.fn(),
  mapRequest: (promise: Promise<unknown>) => promise,
  mapsConfigured: () => false,
}));
vi.mock("@/lib/api/client", () => ({
  api: vi.fn(),
  ClientError: class ClientError extends Error {
    constructor(
      message: string,
      public status: number,
    ) {
      super(message);
    }
  },
}));
vi.mock("@/features/auth/member-session", () => ({
  useMember: () => ({ id: "member", fullName: "Sender Name", contactNumber: "09123456789" }),
}));
vi.mock("@/features/auth/connectivity", () => ({ useOnline: () => true }));
const guard = vi.hoisted(() => vi.fn(() => (action?: () => void) => action?.()));
vi.mock("@/components/layout/unsaved-changes", () => ({
  useUnsavedChanges: guard,
  useConfirmNavigation: () => (action: () => void) => action(),
}));

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams(),
}));

const settings = {
  deliveryFeePhp: 125,
  cutoffTime: "20:00",
  isPastCutoff: false,
  earliestBookablePickupDate: "2030-10-01",
  coverageAreas: [{ name: "Service area", latitude: 14.55, longitude: 121.02, radiusKm: 10 }],
};
const home = {
  id: "home",
  label: "Home",
  formattedAddress: "12 Mabini St",
  latitude: 14.55,
  longitude: 121.02,
  addressType: "sender",
  isDefault: false,
  createdAt: "2026-09-01",
};
type Callback = (event?: unknown) => void;
const mapHandlers: Record<string, Callback> = {};
let center = { lat: 14.56, lng: 121.03 };
const geocode = vi.fn();
const fetchSuggestions = vi.fn();
const clients: QueryClient[] = [];
let user: ReturnType<typeof userEvent.setup>;

beforeEach(() => {
  user = userEvent.setup();
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.removeAttribute("open");
    this.dispatchEvent(new Event("close"));
  };
  push.mockReset();
  geocode.mockReset();
  fetchSuggestions.mockReset();
  center = { lat: 14.56, lng: 121.03 };
  for (const key of Object.keys(mapHandlers)) delete mapHandlers[key];
  vi.mocked(loadMaps).mockResolvedValue();
  vi.mocked(api).mockImplementation(async (path: string, options?: { method?: string }) => {
    if (path === "/api/customer/settings") return settings;
    if (path === "/api/customer/addresses" && !options?.method) return [home];
    if (path === "/api/customer/addresses")
      return {
        ...home,
        ...(options as { body?: object }).body,
        id: "new",
        createdAt: "2026-10-21",
      };
    if (path.includes("/capacity/")) return { date: path.split("/").pop(), remainingCapacity: 10 };
    if (path === "/api/customer/bookings")
      return {
        id: "created",
        referenceCode: "REF-1",
        currentStatus: "confirmed",
        deliveryFeeAmount: 125,
        codAmount: 0,
        totalCollectionAmount: 125,
      };
    throw new Error(`Unexpected ${path}`);
  });
  geocode.mockResolvedValue({
    results: [
      { formatted_address: "Named spot, Quezon City", place_id: "spot", types: ["street_address"] },
    ],
  });
  fetchSuggestions.mockResolvedValue({
    suggestions: [
      {
        placePrediction: {
          placeId: "quezon",
          text: { toString: () => "16 Quezon Ave, Quezon City" },
          toPlace: () => ({
            fetchFields: async () => {},
            location: { lat: () => 14.6, lng: () => 121.03 },
            formattedAddress: "16 Quezon Ave, Quezon City",
            id: "quezon",
          }),
        },
      },
    ],
  });
  vi.stubGlobal("google", {
    maps: {
      importLibrary: async (library: string) => {
        if (library === "maps")
          return {
            Map: class {
              addListener(name: string, callback: Callback) {
                mapHandlers[name] = callback;
                return { remove: () => {} };
              }
              getCenter() {
                return { lat: () => center.lat, lng: () => center.lng };
              }
              setCenter(point: { lat: number; lng: number }) {
                center = point;
              }
              panTo() {}
              setZoom() {}
            },
          };
        if (library === "places")
          return {
            AutocompleteSessionToken: class {},
            AutocompleteSuggestion: { fetchAutocompleteSuggestions: fetchSuggestions },
          };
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
});
function mount(element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
}

it("a searched place commits on choice and a new recipient is saved once", async () => {
  mount(<AddressFormPage tab="recipients" />);
  expect(screen.getByRole("heading", { name: "Add recipient" })).toBeTruthy();
  await user.type(screen.getByLabelText(/^Label/), "Grace");
  await user.type(screen.getByRole("combobox", { name: "Address" }), "16 Quezon");
  await user.click(await screen.findByRole("option", { name: "16 Quezon Ave, Quezon City" }));
  expect(screen.getByRole("group", { name: "Address" }).textContent).toContain(
    "16 Quezon Ave, Quezon City",
  );
  await user.type(screen.getByLabelText(/^Contact name/), "Grace Villanueva");
  await user.type(screen.getByLabelText(/^Contact mobile/), "09185550177");
  await user.click(screen.getByRole("button", { name: "Save address" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/member/saved-addresses?type=recipients"));
  const writes = vi.mocked(api).mock.calls.filter(([, options]) => options?.method === "POST");
  expect(writes).toHaveLength(1);
  expect(writes[0][1]?.body).toEqual({
    label: "Grace",
    formattedAddress: "16 Quezon Ave, Quezon City",
    latitude: 14.6,
    longitude: 121.03,
    placeId: "quezon",
    addressType: "recipient",
    personName: "Grace Villanueva",
    contactNumber: "09185550177",
    // Always sent, so clearing a note clears it (renier-express 0fc7b63).
    notes: "",
    isDefault: false,
  });
  expect(takeSavedNote()).toEqual({ id: "new", message: "Grace saved." });
});

it("a new address guards label edits but restoring the label is clean", async () => {
  mount(<AddressFormPage tab="recipients" />);
  const label = screen.getByLabelText(/^Label/);
  expect(guard).toHaveBeenLastCalledWith(false);
  await user.type(label, "Office");
  expect(guard).toHaveBeenLastCalledWith(true);
  await user.clear(label);
  expect(guard).toHaveBeenLastCalledWith(false);
});
