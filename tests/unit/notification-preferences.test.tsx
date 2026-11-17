// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const mocks = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock("@/lib/api/client", () => ({ api: mocks.api }));
vi.mock("@/features/auth/member-session", () => ({
  useMember: () => ({ id: "approved-member", registrationStatus: "approved" }),
}));
vi.mock("@/features/auth/connectivity", () => ({ useOnline: () => true }));
vi.mock("@/features/notifications/browser-push", () => ({ useBrowserPush: () => null }));

import { PreferenceTable } from "@/features/notifications/preference-table";

// Exact unwrapped defaults from backend/src/store/app.store.ts.
const defaults = {
  booking: { inApp: true, push: true },
  delivery: { inApp: true, push: true },
  account: { inApp: true, push: true },
  marketing: { inApp: true, push: false },
};
let client: QueryClient;
function mount() {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <PreferenceTable />
    </QueryClientProvider>,
  );
}
beforeEach(() => mocks.api.mockReset());
afterEach(() => {
  cleanup();
  client.clear();
});

it.each(["", "   "])(
  "gives an empty GET error %j a readable message and retry",
  async (message) => {
    mocks.api.mockRejectedValueOnce(new Error(message)).mockResolvedValueOnce(defaults);
    mount();
    expect((await screen.findByRole("alert")).textContent).toContain(
      "Couldn't load notification settings.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.getAllByRole("switch")).toHaveLength(8));
    expect(mocks.api).toHaveBeenCalledTimes(2);
  },
);

it("announces loading until the backend defaults render all four categories", async () => {
  let release!: (value: typeof defaults) => void;
  mocks.api.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
  mount();
  expect(screen.getByRole("status", { name: "Loading notification settings" })).toBeTruthy();
  release(defaults);
  await waitFor(() => expect(screen.getAllByRole("switch")).toHaveLength(8));
  for (const title of [
    "Booking updates",
    "Delivery updates",
    "Account and security",
    "Promotions",
  ]) {
    expect(screen.getByRole("switch", { name: `${title}: In-app` })).toBeTruthy();
    expect(screen.getByRole("switch", { name: `${title}: Push` })).toBeTruthy();
  }
});

it("shows an Email switch per category when the backend sends one, and saves only that channel", async () => {
  const response = Object.fromEntries(
    Object.entries(defaults).map(([category, channels]) => [
      category,
      { ...channels, email: false },
    ]),
  );
  mocks.api.mockResolvedValueOnce(response).mockResolvedValueOnce({
    ...response,
    delivery: { inApp: true, push: true, email: true },
  });
  mount();
  const email = await screen.findByRole("switch", { name: "Delivery updates: Email" });
  expect(screen.getAllByRole("switch")).toHaveLength(12);
  expect(screen.getByRole("columnheader", { name: "Email" })).toBeTruthy();
  expect((email as HTMLInputElement).checked).toBe(false);
  fireEvent.click(email);
  await screen.findByText("Saved");
  expect(mocks.api).toHaveBeenCalledTimes(2);
  expect(mocks.api).toHaveBeenLastCalledWith("/api/customer/me/notification-preferences", {
    method: "PATCH",
    body: { delivery: { email: true } },
  });
  expect((email as HTMLInputElement).checked).toBe(true);
});

it("has no Email column when the backend sends no email channel", async () => {
  mocks.api.mockResolvedValueOnce(defaults);
  mount();
  await screen.findByRole("switch", { name: "Promotions: Push" });
  expect(screen.queryByRole("columnheader", { name: "Email" })).toBeNull();
  expect(screen.queryByRole("switch", { name: /: Email$/ })).toBeNull();
});
