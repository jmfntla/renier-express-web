// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { RiderMap } from "@/features/bookings/rider-map";
import { loadMaps } from "@/lib/maps/loader";
vi.mock("@/lib/maps/loader", () => ({
  loadMaps: vi.fn(),
  mapRequest: (promise: Promise<unknown>) => promise,
}));
const center = vi.fn();
const markers: { map: unknown; position: unknown }[] = [];
const circles: { map: unknown; center: unknown }[] = [];
let creations = 0;
beforeEach(() => {
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID", "test-map");
  creations = 0;
  markers.length = 0;
  circles.length = 0;
  center.mockReset();
  vi.mocked(loadMaps).mockResolvedValue();
  vi.stubGlobal("google", {
    maps: {
      importLibrary: async (library: string) =>
        library === "maps"
          ? {
              Map: class {
                constructor() {
                  creations++;
                }
                setCenter = center;
              },
              Circle: class {
                map: unknown;
                center: unknown;
                constructor(options: { map: unknown; center: unknown }) {
                  this.map = options.map;
                  this.center = options.center;
                  circles.push(this);
                }
                setCenter(center: unknown) {
                  this.center = center;
                }
                setMap(map: unknown) {
                  this.map = map;
                }
              },
            }
          : {
              AdvancedMarkerElement: class {
                map: unknown;
                position: unknown;
                constructor(options: { map: unknown; position: unknown }) {
                  this.map = options.map;
                  this.position = options.position;
                  markers.push(this);
                }
              },
            },
    },
  });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
it("updates the marker without rebuilding the map and detaches it on exit", async () => {
  const { rerender, unmount } = render(<RiderMap latitude={14} longitude={121} retry={() => {}} />);
  await screen.findByRole("button", { name: "Center on rider" });
  rerender(<RiderMap latitude={15} longitude={122} retry={() => {}} />);
  await waitFor(() => expect(markers[0].position).toEqual({ lat: 15, lng: 122 }));
  expect(creations).toBe(1);
  fireEvent.click(screen.getByRole("button", { name: "Center on rider" }));
  expect(center).toHaveBeenCalledWith({ lat: 15, lng: 122 });
  unmount();
  expect(markers[0].map).toBeNull();
});
it("exposes load failure and a retry action", async () => {
  vi.mocked(loadMaps).mockRejectedValueOnce(new Error("Offline"));
  const retry = vi.fn();
  render(<RiderMap latitude={14} longitude={121} retry={retry} />);
  await screen.findByRole("alert");
  fireEvent.click(screen.getByRole("button", { name: "Retry map" }));
  expect(retry).toHaveBeenCalledOnce();
  expect(creations).toBe(0);
});
it("tracks the rider without a map ID and removes the point on exit", async () => {
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID", "");
  const { rerender, unmount } = render(<RiderMap latitude={14} longitude={121} retry={() => {}} />);
  await screen.findByRole("button", { name: "Center on rider" });
  rerender(<RiderMap latitude={15} longitude={122} retry={() => {}} />);
  await waitFor(() => expect(circles[0].center).toEqual({ lat: 15, lng: 122 }));
  expect(creations).toBe(1);
  expect(markers).toHaveLength(0);
  unmount();
  expect(circles[0].map).toBeNull();
});
