// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { LiveMap } from "@/components/map/live-map";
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
      LatLngBounds: class {
        extend() {}
      },
      importLibrary: async (library: string) =>
        library === "maps"
          ? {
              Map: class {
                constructor() {
                  creations++;
                }
                setCenter = center;
                fitBounds = vi.fn();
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
                title: string;
                constructor(options: { map: unknown; position: unknown; title: string }) {
                  this.title = options.title;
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
const destination = { lat: 14.6, lng: 121.1 };
it("moves the rider without rebuilding the map and detaches the markers on exit", async () => {
  const { rerender, unmount } = render(
    <LiveMap
      rider={{ lat: 14, lng: 121 }}
      destination={destination}
      label="Map"
      onUnavailable={() => {}}
    />,
  );
  await waitFor(() => expect(markers).toHaveLength(2));
  expect(screen.getByRole("img", { name: "Map" })).toBeTruthy();
  rerender(
    <LiveMap
      rider={{ lat: 15, lng: 122 }}
      destination={destination}
      label="Map"
      onUnavailable={() => {}}
    />,
  );
  const rider = markers.find(
    (marker) => (marker as unknown as { title: string }).title === "Rider",
  )!;
  await waitFor(() => expect(rider.position).toEqual({ lat: 15, lng: 122 }));
  expect(creations).toBe(1);
  unmount();
  expect(markers.every((marker) => marker.map === null)).toBe(true);
});
it("says the map is unavailable and draws no blank canvas when it cannot load", async () => {
  vi.mocked(loadMaps).mockRejectedValueOnce(new Error("Offline"));
  const unavailable = vi.fn();
  const { container } = render(
    <LiveMap rider={{ lat: 14, lng: 121 }} label="Map" onUnavailable={unavailable} />,
  );
  await waitFor(() => expect(unavailable).toHaveBeenCalledOnce());
  expect(container.innerHTML).toBe("");
  expect(creations).toBe(0);
});
it("draws points without a map ID and removes them on exit", async () => {
  vi.stubEnv("NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID", "");
  const { rerender, unmount } = render(
    <LiveMap rider={{ lat: 14, lng: 121 }} label="Map" onUnavailable={() => {}} />,
  );
  await waitFor(() => expect(circles).toHaveLength(1));
  rerender(<LiveMap rider={{ lat: 15, lng: 122 }} label="Map" onUnavailable={() => {}} />);
  await waitFor(() => expect(circles[0].center).toEqual({ lat: 15, lng: 122 }));
  expect(creations).toBe(1);
  expect(markers).toHaveLength(0);
  unmount();
  expect(circles[0].map).toBeNull();
});
