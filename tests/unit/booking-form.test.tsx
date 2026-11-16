// @vitest-environment jsdom
// The booking form's address control and the shared map picker, with a mocked
// Maps SDK (the browser suites run without a Maps key).
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BookingSummary } from "@/features/booking/booking-summary";
import { emptyParcel } from "@/features/bookings/booking-draft";
import { longDate } from "@/lib/format";
import { BookingForm } from "@/features/booking/booking-form";
import { LocationPickerDialog } from "@/components/address/location-picker-dialog";
import { loadMaps } from "@/lib/maps/loader";
import { MemberOnboarding } from "@/features/auth/member-onboarding";
import { api, ClientError } from "@/lib/api/client";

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
  vi.spyOn(Date, "now").mockReturnValue(Date.parse("2030-10-01T02:00:00Z"));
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
  vi.restoreAllMocks();
});
function mount(element: React.ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  clients.push(client);
  return render(<QueryClientProvider client={client}>{element}</QueryClientProvider>);
}

const stepTitle = () => document.getElementById("booking-step-title")?.textContent;

async function next() {
  await user.click(screen.getByRole("button", { name: /^(Next|Save and review)$/ }));
}

/** A chosen delivery address and a valid recipient on the Addresses step. */
async function fillAddresses() {
  await user.type(screen.getByRole("combobox", { name: "Delivery address" }), "16 Quezon");
  await user.click(await screen.findByRole("option", { name: "16 Quezon Ave, Quezon City" }));
  fireEvent.change(screen.getByLabelText(/^Recipient name/), {
    target: { value: "Grace Santos" },
  });
  fireEvent.change(screen.getByLabelText(/^Recipient mobile/), {
    target: { value: "09123456789" },
  });
}

/** A valid parcel on the Parcel step. */
function fillParcel(weight = "1.5") {
  for (const [id, value] of [
    ["item-description", "Parcel"],
    ["parcel-length", "30"],
    ["parcel-width", "20"],
    ["parcel-height", "15"],
    ["parcel-weight", weight],
  ])
    fireEvent.change(document.getElementById(id)!, { target: { value } });
}

/** Through Addresses and Parcel to the Schedule step. */
async function toSchedule() {
  await screen.findByText("12 Mabini St");
  await fillAddresses();
  await next();
  fillParcel();
  await next();
  expect(stepTitle()).toBe("Step 3 of 4: Schedule");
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
  await user.click(screen.getByLabelText("Save recipient"));
  expect((screen.getByLabelText(/^Name for this address/) as HTMLInputElement).value).toBe(
    "Grace Villanueva",
  );
  await user.type(screen.getByLabelText("Notes for the rider (optional)"), "Blue gate");
  await next();
  await user.type(screen.getByLabelText(/^What are you sending\?/), "Clothes");
  await user.type(screen.getByLabelText(/^Length \(cm\)/), "30");
  await user.type(screen.getByLabelText(/^Width \(cm\)/), "20");
  await user.type(screen.getByLabelText(/^Height \(cm\)/), "15");
  await user.type(screen.getByLabelText(/^Weight \(kg\)/), "1.5");
  await next();
  await next();
  const review = screen.getByRole("region", { name: "Addresses" });
  expect(review.textContent).toContain("Save asGrace Villanueva");
  expect(review.textContent).toContain("Notes for the riderBlue gate");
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
  const view = render(<BookingSummary draft={draft} service={service} />);
  const facts = view.container.querySelector(".summary-facts")!;
  expect(facts.children[2].textContent).toBe(
    `Pickup${service === "intraday" ? "Today" : longDate(draft.pickupDate)}`,
  );
  expect(facts.children[3].textContent).toBe(
    `Delivery${longDate(draft.deliveryDate)}${service === "scheduled" ? ", morning" : ""}`,
  );
  view.rerender(
    <BookingSummary draft={{ ...draft, pickupDate: "", deliveryDate: "" }} service={service} />,
  );
  expect(facts.children[2].textContent).toBe(
    `Pickup${service === "intraday" ? "Today" : "Not chosen yet"}`,
  );
  expect(facts.children[3].textContent).toBe("DeliveryNot chosen yet");
});

it("pickup hint only explains the cutoff while the minimum stays enforced", async () => {
  mount(<BookingForm intradayEnabled={false} />);
  await toSchedule();
  expect(document.querySelector("#pickup-date-hint")?.textContent).toBe(
    "Bookings after 8:00 PM are picked up a day later.",
  );
  expect(screen.getByLabelText(/^Pickup date/).getAttribute("min")).toBe(
    settings.earliestBookablePickupDate,
  );
});

async function expectBlurValidation(fields: string[][]) {
  for (const [id, invalid, valid] of fields) {
    const field = document.getElementById(id)!;
    await user.click(field);
    fireEvent.change(field, { target: { value: invalid } });
    expect(field.getAttribute("aria-invalid"), id).toBe("false");
    await user.tab();
    expect(field.getAttribute("aria-invalid"), id).toBe("true");
    expect(field.getAttribute("aria-describedby")).toContain(`${id}-error`);
    expect(document.getElementById(`${id}-error`)).toBeTruthy();
    // Validation leaves focus at the next control.
    expect(document.activeElement).not.toBe(field);
    fireEvent.change(field, { target: { value: valid } });
    expect(field.getAttribute("aria-invalid"), id).toBe("false");
    expect(document.getElementById(`${id}-error`)).toBeNull();
  }
}

it("booking fields validate after non-empty blur, clear live, and leave empty fields quiet", async () => {
  mount(<BookingForm intradayEnabled={false} />);
  await screen.findByText("12 Mabini St");
  const name = screen.getByLabelText(/^Recipient name/);
  await user.click(name);
  await user.tab();
  expect(name.getAttribute("aria-invalid")).toBe("false");
  expect(screen.queryByText("Enter the recipient's name.")).toBeNull();
  await fillAddresses();
  await expectBlurValidation([
    ["recipient-name", "A", "Grace Santos"],
    ["recipient-contact", "123", "09123456789"],
  ]);
  await next();
  // Empty fields on the next step stay quiet until Next.
  expect(document.getElementById("item-description")?.getAttribute("aria-invalid")).toBe("false");
  await user.click(screen.getByText("Add handling instructions (optional)"));
  await user.click(screen.getByRole("switch", { name: "Collect item payment on delivery" }));
  await expectBlurValidation([
    ["item-description", "ab", "Clothes"],
    ["parcel-length", "130", "100"],
    ["parcel-width", "130", "100"],
    ["parcel-height", "130", "100"],
    ["parcel-weight", "3", "2"],
    ["handling-notes", "x".repeat(301), "Glass inside"],
    ["item-amount", "1000001", "50"],
  ]);
  await next();
  await expectBlurValidation([
    ["pickup-date", "2030-09-30", "2030-10-01"],
    ["delivery-date", "2030-09-29", "2030-10-02"],
  ]);
});

it("a refused Next enables live validation of previously empty fields", async () => {
  mount(<BookingForm intradayEnabled={false} />);
  await screen.findByText("12 Mabini St");
  await next();
  expect(stepTitle()).toBe("Step 1 of 4: Addresses");
  const name = screen.getByLabelText(/^Recipient name/);
  expect(name.getAttribute("aria-invalid")).toBe("true");
  fireEvent.change(name, { target: { value: "Grace Santos" } });
  expect(name.getAttribute("aria-invalid")).toBe("false");
  fireEvent.change(name, { target: { value: "" } });
  expect(name.getAttribute("aria-invalid")).toBe("true");
});

it.each(["pickup", "recipient"] as const)(
  "%s save fields validate on blur and update live",
  async (kind) => {
    mount(<BookingForm intradayEnabled={false} />);
    await screen.findByText("12 Mabini St");
    if (kind === "pickup")
      await user.click(screen.getByRole("button", { name: "Change pickup address" }));
    const address = screen.getByRole("combobox", {
      name: kind === "pickup" ? "Pickup address" : "Delivery address",
    });
    await user.type(address, "16 Quezon");
    await user.click(await screen.findByRole("option", { name: "16 Quezon Ave, Quezon City" }));
    await user.click(
      screen.getByLabelText(kind === "pickup" ? "Save pickup address" : "Save recipient"),
    );
    const label = screen.getByLabelText(/^Name for this address/);
    await user.click(label);
    fireEvent.change(label, { target: { value: "x".repeat(41) } });
    await user.tab();
    expect(label.getAttribute("aria-invalid")).toBe("true");
    fireEvent.change(label, { target: { value: "Office" } });
    expect(label.getAttribute("aria-invalid")).toBe("false");
    if (kind === "recipient") {
      const notes = screen.getByLabelText("Notes for the rider (optional)");
      await user.click(notes);
      fireEvent.change(notes, { target: { value: "x".repeat(301) } });
      await user.tab();
      expect(notes.getAttribute("aria-invalid")).toBe("true");
      fireEvent.change(notes, { target: { value: "Blue gate" } });
      expect(notes.getAttribute("aria-invalid")).toBe("false");
    }
  },
);

it("typed addresses validate when focus leaves, while empty addresses wait for submit", async () => {
  mount(<BookingForm intradayEnabled={false} />);
  await screen.findByText("12 Mabini St");
  const address = screen.getByRole("combobox", { name: "Delivery address" });
  await user.click(address);
  await user.tab();
  expect(address.getAttribute("aria-invalid")).not.toBe("true");
  await user.click(address);
  await user.type(address, "Unknown place");
  await user.tab();
  expect(address.getAttribute("aria-invalid")).toBe("true");
  await user.click(address);
  await user.clear(address);
  await user.type(address, "16 Quezon");
  await user.click(await screen.findByRole("option", { name: "16 Quezon Ave, Quezon City" }));
  expect(screen.queryByText("Choose the delivery address.")).toBeNull();
});

it("a chosen address validates when its control loses focus", async () => {
  const duplicate = {
    ...home,
    id: "recipient",
    addressType: "recipient",
    label: "Same place",
    personName: "Grace Santos",
    contactNumber: "09123456789",
  };
  vi.mocked(api).mockImplementation(async (path: string) => {
    if (path === "/api/customer/settings") return settings;
    if (path === "/api/customer/addresses") return [home, duplicate];
    if (path.includes("/capacity/")) return { date: path.split("/").pop(), remainingCapacity: 10 };
    throw new Error(`Unexpected ${path}`);
  });
  mount(<BookingForm intradayEnabled={false} />);
  await screen.findByRole("group", { name: "Pickup address" });
  await user.click(screen.getByRole("combobox", { name: "Delivery address" }));
  await user.click(screen.getByRole("option", { name: /^Same place/ }));
  const change = screen.getByRole("button", { name: "Change delivery address" });
  await user.click(change);
  await user.keyboard("{Escape}");
  await user.tab();
  expect(await screen.findByText(/Pickup and delivery addresses must be different/)).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByLabelText(/^Recipient name/));
});

it("delivery dates before pickup show the rule error on blur and clear live", async () => {
  mount(<BookingForm intradayEnabled={false} />);
  await toSchedule();
  const delivery = screen.getByLabelText(/^Delivery date/);
  const pickup = screen.getByLabelText(/^Pickup date/);
  expect(pickup.getAttribute("value")).toBe("2030-10-01");
  expect(delivery.getAttribute("min")).toBe("2030-10-01");
  await user.click(delivery);
  fireEvent.change(delivery, { target: { value: "2030-09-30" } });
  expect(delivery.getAttribute("aria-invalid")).toBe("false");
  await user.click(pickup);
  expect(document.activeElement).toBe(pickup);
  expect(delivery.getAttribute("aria-invalid")).toBe("true");
  expect(delivery.getAttribute("aria-describedby")).toBe("delivery-date-hint delivery-date-error");
  expect(document.querySelector("#delivery-date-error")?.textContent).toBe(
    "Delivery can't be before pickup.",
  );
  fireEvent.change(delivery, { target: { value: "2030-10-02" } });
  expect(delivery.getAttribute("aria-invalid")).toBe("false");
  expect(document.querySelector("#delivery-date-error")).toBeNull();
});

it.each(["parcel-length", "parcel-width", "parcel-height", "parcel-weight"])(
  "a refused Next commits errors and focuses %s during the submit event",
  async (id) => {
    mount(<BookingForm intradayEnabled={false} />);
    await screen.findByText("12 Mabini St");
    await fillAddresses();
    await next();
    fireEvent.change(screen.getByLabelText(/^What are you sending/), {
      target: { value: "Parcel" },
    });
    for (const measurement of ["parcel-length", "parcel-width", "parcel-height", "parcel-weight"]) {
      fireEvent.change(document.getElementById(measurement)!, {
        target: { value: measurement === id ? "101" : "1" },
      });
    }
    const form = document.getElementById("booking-form")!;
    const field = document.getElementById(id)!;
    // Assert before act flushes passive effects: mobile input focus needs
    // to happen in the submit gesture, after the errors have rendered.
    act(() => {
      form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
      expect(document.activeElement).toBe(field);
      expect(field.getAttribute("aria-invalid")).toBe("true");
      expect(document.getElementById(`${id}-error`)).toBeTruthy();
    });
  },
);

it("a Next press keeps the blurring field quiet until Next reveals the step's errors", async () => {
  mount(<BookingForm intradayEnabled={false} />);
  await screen.findByText("12 Mabini St");
  await fillAddresses();
  await next();
  const weight = screen.getByLabelText(/^Weight \(kg\)/);
  fireEvent.change(weight, { target: { value: "101" } });
  weight.focus();
  const submit = screen.getByRole("button", { name: "Next" });
  fireEvent.pointerDown(submit);
  fireEvent.blur(weight);
  expect(weight.getAttribute("aria-invalid")).toBe("false");
  fireEvent.pointerUp(submit);
  fireEvent.click(submit);
  expect(weight.getAttribute("aria-invalid")).toBe("true");
  expect(screen.getByLabelText(/^Length/).getAttribute("aria-invalid")).toBe("true");
  expect(document.activeElement).toBe(screen.getByLabelText(/^What are you sending/));
});

it("loaded booking defaults are clean, restored recipient input is clean again", async () => {
  mount(<BookingForm intradayEnabled={false} />);
  await screen.findByText("12 Mabini St");
  await waitFor(() => expect(guard).toHaveBeenLastCalledWith(false));
  const name = screen.getByLabelText(/^Recipient name/);
  await user.type(name, "Grace");
  expect(guard).toHaveBeenLastCalledWith(true);
  await user.clear(name);
  expect(guard).toHaveBeenLastCalledWith(false);
});

it("books in the app's four steps: Next checks one step, Back keeps values, Edit returns to the review", async () => {
  mount(<BookingForm intradayEnabled={false} />);
  await screen.findByText("12 Mabini St");
  expect(stepTitle()).toBe("Step 1 of 4: Addresses");
  expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  const current = () => document.querySelector("[aria-current='step']")?.textContent;
  expect(current()).toBe("1. Addresses");
  await fillAddresses();
  await next();
  expect(stepTitle()).toBe("Step 2 of 4: Parcel");
  expect(current()).toBe("2. Parcel");
  // Focus moves to the new step's heading.
  expect(document.activeElement?.id).toBe("booking-step-title");
  // Parcel problems stop Next; the Addresses step stays out of the way.
  await next();
  expect(stepTitle()).toBe("Step 2 of 4: Parcel");
  expect(document.activeElement).toBe(screen.getByLabelText(/^What are you sending/));
  // Back keeps what was typed on every step.
  await user.click(screen.getByRole("button", { name: "Back" }));
  expect(stepTitle()).toBe("Step 1 of 4: Addresses");
  expect((screen.getByLabelText(/^Recipient name/) as HTMLInputElement).value).toBe("Grace Santos");
  await next();
  await user.click(screen.getByRole("button", { name: /^g$/ }));
  fillParcel("850");
  await next();
  await next();
  expect(stepTitle()).toBe("Step 4 of 4: Review");
  const parcel = screen.getByRole("region", { name: "Parcel" });
  expect(parcel.textContent).toContain("Weight850 g");
  expect(parcel.textContent).toContain("Size30 x 20 x 15 cm");
  expect(screen.getByRole("region", { name: "Schedule" }).textContent).toContain(
    "Delivery timeMorning",
  );
  expect(screen.getByRole("region", { name: "Payment" }).textContent).toContain(
    "Recipient pays₱125.00",
  );
  // Edit returns to the step; its button goes back to the review.
  await user.click(screen.getByRole("button", { name: "Edit parcel" }));
  expect(stepTitle()).toBe("Step 2 of 4: Parcel");
  await user.click(screen.getByRole("button", { name: "Save and review" }));
  expect(stepTitle()).toBe("Step 4 of 4: Review");
  await user.click(screen.getByRole("button", { name: "Book delivery" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/member/bookings/created?booked=1"));
  const booking = vi
    .mocked(api)
    .mock.calls.find(([path, options]) => path === "/api/customer/bookings" && options?.method);
  expect(booking?.[1]?.body).toMatchObject({ itemWeightKg: 0.85 });
});

it("Book returns to the first step with a problem and keeps the way back to the review", async () => {
  mount(<BookingForm intradayEnabled={false} />);
  await toSchedule();
  await next();
  await user.click(screen.getByRole("button", { name: "Edit addresses" }));
  fireEvent.change(screen.getByLabelText(/^Recipient name/), { target: { value: "" } });
  await user.click(screen.getByRole("button", { name: "Save and review" }));
  // The step's own problem shows; Next does not leave it.
  expect(stepTitle()).toBe("Step 1 of 4: Addresses");
  expect(screen.getByText("Enter the recipient's name.")).toBeTruthy();
  expect(document.activeElement).toBe(screen.getByLabelText(/^Recipient name/));
  fireEvent.change(screen.getByLabelText(/^Recipient name/), {
    target: { value: "Grace Santos" },
  });
  await user.click(screen.getByRole("button", { name: "Save and review" }));
  expect(stepTitle()).toBe("Step 4 of 4: Review");
});

it("weight in grams converts both ways and uses the app's gram messages", async () => {
  mount(<BookingForm intradayEnabled={false} />);
  await screen.findByText("12 Mabini St");
  await fillAddresses();
  await next();
  const kg = screen.getByLabelText(/^Weight \(kg\)/) as HTMLInputElement;
  fireEvent.change(kg, { target: { value: "1.25" } });
  await user.click(screen.getByRole("button", { name: /^g$/ }));
  const grams = screen.getByLabelText(/^Weight \(g\)/) as HTMLInputElement;
  expect(grams.value).toBe("1250");
  expect(screen.getByRole("button", { name: /^g$/ }).getAttribute("aria-pressed")).toBe("true");
  expect(document.getElementById("parcel-limits")?.textContent).toBe(
    "Max 100 x 100 x 100 cm, up to 2000 g.",
  );
  for (const [typed, message] of [
    ["12.5", "Weight must be a whole number of grams."],
    ["9", "Weight must be at least 10 g."],
    ["2001", "Weight can be at most 2000 g."],
  ]) {
    await user.click(grams);
    fireEvent.change(grams, { target: { value: typed } });
    await user.tab();
    expect(document.getElementById("parcel-weight-error")?.textContent).toBe(message);
  }
  fireEvent.change(grams, { target: { value: "125" } });
  expect(document.getElementById("parcel-weight-error")).toBeNull();
  await user.click(screen.getByRole("button", { name: /^kg$/ }));
  expect((screen.getByLabelText(/^Weight \(kg\)/) as HTMLInputElement).value).toBe("0.125");
});

it("a saved-address name already in use is refused with the app's message", async () => {
  mount(<BookingForm intradayEnabled={false} />);
  await screen.findByText("12 Mabini St");
  await user.click(screen.getByRole("button", { name: "Change pickup address" }));
  await user.type(screen.getByRole("combobox", { name: "Pickup address" }), "16 Quezon");
  await user.click(await screen.findByRole("option", { name: "16 Quezon Ave, Quezon City" }));
  await user.click(screen.getByLabelText("Save pickup address"));
  const label = screen.getByLabelText(/^Name for this address/) as HTMLInputElement;
  expect(label.value).toBe("My Address");
  await user.click(label);
  fireEvent.change(label, { target: { value: " home " } });
  await user.tab();
  expect(document.getElementById("pickup-label-error")?.textContent).toBe(
    "You already have an address called Home. Use a different name, such as Home, Malolos.",
  );
});

it("onboarding describes the four booking steps and required measurements", () => {
  mount(<MemberOnboarding returnTo="/member" intradayEnabled />);
  const region = screen.getByRole("region", { name: "Booking in 4 steps" });
  expect(
    within(region)
      .getAllByRole("listitem")
      .map((item) => item.querySelector("strong")?.textContent),
  ).toEqual(["Addresses.", "Parcel.", "Schedule.", "Review."]);
  expect(region.textContent).toContain(
    "Size (each side up to 100 cm) and weight (up to 2 kg) are required.",
  );
});

it("both date pickers end 90 days from Manila today", async () => {
  mount(<BookingForm intradayEnabled={false} />);
  await toSchedule();
  expect(screen.getByLabelText(/^Pickup date/).getAttribute("max")).toBe("2030-12-30");
  expect(screen.getByLabelText(/^Delivery date/).getAttribute("max")).toBe("2030-12-30");
});

it.each([400, 409])("a same-day refusal (%s) keeps the reason and allows retry", async (status) => {
  const original = vi.mocked(api).getMockImplementation()!;
  vi.mocked(api).mockImplementation(async (path, options) => {
    if (path === "/api/customer/bookings/intraday")
      throw new ClientError("No nearby rider. Try another pickup.", status);
    return original(path, options);
  });
  mount(<BookingForm intradayEnabled />);
  await screen.findByText("12 Mabini St");
  await user.click(screen.getByLabelText("Same-day pickup", { exact: true }));
  await fillAddresses();
  await next();
  fillParcel();
  await next();
  await next();
  await user.click(screen.getByRole("button", { name: /Send pickup request|Book delivery/ }));
  await screen.findByText("No nearby rider. Try another pickup.");
  const toggle = screen.getByLabelText("Same-day pickup", { exact: true }) as HTMLInputElement;
  expect(toggle.disabled).toBe(false);
  expect(toggle.checked).toBe(false);
  await user.click(toggle);
  expect(toggle.checked).toBe(true);
  await next();
  await user.click(screen.getByRole("button", { name: "Send pickup request" }));
  await screen.findByText("No nearby rider. Try another pickup.");
  expect(
    vi.mocked(api).mock.calls.filter(([path]) => path === "/api/customer/bookings/intraday"),
  ).toHaveLength(2);
});
