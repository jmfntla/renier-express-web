// @vitest-environment jsdom
// The booking form's address control and the shared map picker, with a mocked
// Maps SDK (the browser suites run without a Maps key).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BookingSummary } from "@/features/booking/booking-summary";
import { emptyParcel } from "@/features/bookings/booking-draft";
import { longDate } from "@/lib/format";
import { BookingForm } from "@/features/booking/booking-form";
import { LocationPickerDialog } from "@/components/address/location-picker-dialog";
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
    if (path === "/api/customer/addresses") return { ...home, id: "new" };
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

it("a searched place commits on choice, offers to save it, and saves it after booking", async () => {
  mount(<BookingForm intradayEnabled={false} />);
  await screen.findByText("12 Mabini St");
  const delivery = screen.getByRole("combobox", { name: "Delivery address" });
  await user.type(delivery, "16 Quezon");
  const option = await screen.findByRole("option", { name: "16 Quezon Ave, Quezon City" });
  await user.click(option);
  expect(screen.getByRole("group", { name: "Delivery address" }).textContent).toContain(
    "16 Quezon Ave, Quezon City",
  );
  // An unsaved address gets the save offer, named after the recipient.
  await user.type(screen.getByLabelText(/^Recipient name/), "Grace Villanueva");
  await user.type(screen.getByLabelText(/^Recipient mobile/), "09185550177");
  await user.type(screen.getByLabelText(/^What are you sending\?/), "Clothes");
  await user.type(screen.getByLabelText(/^Length \(cm\)/), "30");
  await user.type(screen.getByLabelText(/^Width \(cm\)/), "20");
  await user.type(screen.getByLabelText(/^Height \(cm\)/), "15");
  await user.type(screen.getByLabelText(/^Weight \(kg\)/), "1.5");
  await user.click(screen.getByLabelText("Save recipient"));
  expect((screen.getByLabelText(/^Name for this address/) as HTMLInputElement).value).toBe(
    "Grace Villanueva",
  );
  await user.type(screen.getByLabelText("Notes for the rider (optional)"), "Blue gate");
  await user.click(screen.getByRole("button", { name: "Book delivery" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/member/bookings/created?booked=1"));
  const calls = vi.mocked(api).mock.calls.filter(([, options]) => options?.method === "POST");
  expect(calls.map(([path]) => path)).toEqual([
    "/api/customer/bookings",
    "/api/customer/addresses",
  ]);
  expect(calls[0][1]?.body).toMatchObject({
    itemLengthCm: 30,
    itemWidthCm: 20,
    itemHeightCm: 15,
    itemWeightKg: 1.5,
  });
  expect(calls[1][1]?.body).toMatchObject({
    label: "Grace Villanueva",
    addressType: "recipient",
    formattedAddress: "16 Quezon Ave, Quezon City",
    personName: "Grace Villanueva",
    contactNumber: "09185550177",
    notes: "Blue gate",
    isDefault: false,
  });
});

it("search failure keeps saved addresses usable and offers Try again", async () => {
  fetchSuggestions.mockRejectedValue(new Error("down"));
  mount(<BookingForm intradayEnabled={false} />);
  await screen.findByText("12 Mabini St");
  await user.click(screen.getByRole("button", { name: "Change pickup address" }));
  const pickup = screen.getByRole("combobox", { name: "Pickup address" });
  expect(document.activeElement).toBe(pickup);
  await user.type(pickup, "Mab");
  expect(await screen.findByText(/Address search is unavailable/)).toBeTruthy();
  expect(screen.getByRole("option", { name: /^Home/ })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Try again" })).toBeTruthy();
  // Escape returns to the chosen address.
  await user.keyboard("{Escape}");
  expect(screen.getByRole("group", { name: "Pickup address" })).toBeTruthy();
});

it("the map names the spot under the fixed pin and refuses a place outside the area", async () => {
  const choose = vi.fn();
  const cancel = vi.fn();
  mount(<LocationPickerDialog open kind="delivery" onCancel={cancel} onChoose={choose} />);
  const dialog = await screen.findByRole("dialog", { name: "Choose delivery address" });
  await waitFor(() => expect(mapHandlers.idle).toBeTruthy());
  const use = within(dialog).getByRole("button", { name: "Use this address" }) as HTMLButtonElement;
  expect(use.disabled).toBe(true);
  mapHandlers.idle();
  expect(await within(dialog).findByText("Named spot, Quezon City")).toBeTruthy();
  expect(use.disabled).toBe(false);
  expect(dialog.textContent).not.toMatch(/14\.56|121\.03/);
  // Far outside the 10 km area.
  center = { lat: 15.5, lng: 121.03 };
  mapHandlers.idle();
  expect(
    await within(dialog).findByText(
      "We don't deliver here yet. Choose a place inside the delivery area.",
      { selector: "p" },
    ),
  ).toBeTruthy();
  expect(use.disabled).toBe(true);
  center = { lat: 14.56, lng: 121.03 };
  mapHandlers.idle();
  await waitFor(() => expect(use.disabled).toBe(false));
  await user.click(use);
  expect(choose).toHaveBeenCalledWith(
    expect.objectContaining({ formattedAddress: "Named spot, Quezon City", latitude: 14.56 }),
  );
  await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
  expect(cancel).toHaveBeenCalled();
});

it("a search in the map dialog moves the pin to the chosen place", async () => {
  const choose = vi.fn();
  mount(<LocationPickerDialog open kind="pickup" onCancel={() => {}} onChoose={choose} />);
  const dialog = await screen.findByRole("dialog", { name: "Choose pickup address" });
  await waitFor(() => expect(mapHandlers.idle).toBeTruthy());
  await user.type(within(dialog).getByRole("combobox", { name: "Search" }), "16 Quezon");
  await user.click(
    await within(dialog).findByRole("option", { name: "16 Quezon Ave, Quezon City" }),
  );
  await waitFor(() => expect(center).toEqual({ lat: 14.6, lng: 121.03 }));
  mapHandlers.idle();
  const use = within(dialog).getByRole("button", { name: "Use this address" }) as HTMLButtonElement;
  await waitFor(() => expect(use.disabled).toBe(false));
  await user.click(use);
  expect(choose).toHaveBeenCalledWith(expect.objectContaining({ latitude: 14.6 }));
});

it("Use my current location moves the map there, and a refusal says how to go on", async () => {
  const getCurrentPosition = vi.fn((done: PositionCallback, fail: PositionErrorCallback) => {
    if (getCurrentPosition.mock.calls.length === 1)
      done({ coords: { latitude: 14.57, longitude: 121.04 } } as GeolocationPosition);
    else fail({ code: 1 } as GeolocationPositionError);
  });
  Object.defineProperty(navigator, "geolocation", {
    configurable: true,
    value: { getCurrentPosition },
  });
  mount(<LocationPickerDialog open kind="pickup" onCancel={() => {}} onChoose={() => {}} />);
  const dialog = await screen.findByRole("dialog", { name: "Choose pickup address" });
  await waitFor(() => expect(mapHandlers.idle).toBeTruthy());
  mapHandlers.idle();
  const locate = within(dialog).getByRole("button", { name: "Use my current location" });
  await waitFor(() => expect((locate as HTMLButtonElement).disabled).toBe(false));
  await user.click(locate);
  await waitFor(() => expect(center).toEqual({ lat: 14.57, lng: 121.04 }));
  await user.click(locate);
  expect(
    await within(dialog).findByText("Location access is off. Search or move the map instead."),
  ).toBeTruthy();
});

it("an unnamed spot asks the member to search or move the pin", async () => {
  geocode.mockResolvedValue({ results: [{ formatted_address: "14.56, 121.03", types: [] }] });
  mount(<LocationPickerDialog open kind="pickup" onCancel={() => {}} onChoose={() => {}} />);
  await waitFor(() => expect(mapHandlers.idle).toBeTruthy());
  mapHandlers.idle();
  expect(
    await screen.findByText("Search for the address or move the pin so we can name this spot."),
  ).toBeTruthy();
});

it("a map that cannot load says so with Try again and no blank canvas", async () => {
  vi.mocked(loadMaps).mockRejectedValueOnce(new Error("offline"));
  mount(<LocationPickerDialog open kind="address" onCancel={() => {}} onChoose={() => {}} />);
  expect(await screen.findByText("The map couldn't load.")).toBeTruthy();
  await user.click(screen.getByRole("button", { name: "Try again" }));
  await waitFor(() => expect(screen.queryByText("The map couldn't load.")).toBeNull());
});

it.each(["scheduled", "intraday"] as const)("%s summary has separate dates", (service) => {
  const draft = {
    ...emptyParcel,
    recipientName: "",
    recipientContact: "",
    itemDescription: "",
    pickupDate: "2030-10-01",
    deliveryDate: "2030-10-02",
    timeWindow: "morning" as const,
    cod: false,
    itemAmount: "",
  };
  const view = render(
    <BookingSummary draft={draft} service={service} submitting={false} locked={false} online />,
  );
  const facts = view.container.querySelector(".summary-facts")!;
  expect(facts.children[2].textContent).toBe(
    `Pickup${service === "intraday" ? "Today" : longDate(draft.pickupDate)}`,
  );
  expect(facts.children[3].textContent).toBe(
    `Delivery${longDate(draft.deliveryDate)}${service === "scheduled" ? ", morning" : ""}`,
  );
  view.rerender(
    <BookingSummary
      draft={{ ...draft, pickupDate: "", deliveryDate: "" }}
      service={service}
      submitting={false}
      locked={false}
      online
    />,
  );
  expect(facts.children[2].textContent).toBe(
    `Pickup${service === "intraday" ? "Today" : "Not chosen yet"}`,
  );
  expect(facts.children[3].textContent).toBe("DeliveryNot chosen yet");
});

it("pickup hint only explains the cutoff while the minimum stays enforced", async () => {
  mount(<BookingForm intradayEnabled={false} />);
  await screen.findByText("12 Mabini St");
  expect(document.querySelector("#pickup-date-hint")?.textContent).toBe(
    "Bookings after 8:00 PM are picked up a day later.",
  );
  expect(screen.getByLabelText(/^Pickup date/).getAttribute("min")).toBe(
    settings.earliestBookablePickupDate,
  );
});
