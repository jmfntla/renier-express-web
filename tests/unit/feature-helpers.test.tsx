// @vitest-environment jsdom
// Small feature helpers: the ID photo conversion, the notification query,
// and the in-memory notes handed between pages.
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { api } from "@/lib/api/client";
import { fileSize, jpegImage } from "@/features/auth/id-photo";
import {
  NOTIFICATION_PAGE_SIZE,
  noticeOrderId,
  useNotifications,
} from "@/features/notifications/notification-query";
import {
  listPath,
  noteSaved,
  tabOf,
  takeSavedNote,
  typeOfTab,
} from "@/features/addresses/address-notice";
import { handOffUnsaved, takeUnsaved } from "@/features/booking/booked-handoff";
import type { Notice } from "@/lib/api/notifications";

vi.mock("@/lib/api/client", () => ({ api: vi.fn() }));
vi.mock("@/features/auth/member-session", () => ({ useMember: () => ({ id: "member" }) }));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function photo(type: string, size = 1000) {
  const file = new File(["x"], "id", { type });
  Object.defineProperty(file, "size", { value: size });
  return file;
}

function stubCanvas(blob: Blob | null, context: unknown = { fillRect() {}, drawImage() {} }) {
  const close = vi.fn();
  vi.stubGlobal(
    "createImageBitmap",
    vi.fn().mockResolvedValue({ width: 4400, height: 1100, close }),
  );
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    toBlob: (done: (value: Blob | null) => void) => done(blob),
  };
  const create = document.createElement.bind(document);
  vi.spyOn(document, "createElement").mockImplementation((tag: string) =>
    tag === "canvas" ? (canvas as unknown as HTMLCanvasElement) : create(tag),
  );
  return { canvas, close };
}

describe("ID photo", () => {
  it("refuses other file types and very large files", async () => {
    await expect(jpegImage(photo("application/pdf"))).rejects.toThrow(
      "Choose a JPEG, PNG or WebP photo.",
    );
    await expect(jpegImage(photo("image/png", 21 * 1024 * 1024))).rejects.toThrow(
      "Choose an image smaller than 20 MB.",
    );
  });
  it("says when the image cannot be opened", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn().mockRejectedValue(new Error("bad")));
    await expect(jpegImage(photo("image/jpeg"))).rejects.toThrow("This image could not be opened");
    const { close } = stubCanvas(new Blob(["x"]), null);
    await expect(jpegImage(photo("image/jpeg"))).rejects.toThrow("This image could not be opened");
    expect(close).toHaveBeenCalled();
  });
  it("scales to 2200 px and makes a JPEG under 5 MB", async () => {
    const { canvas, close } = stubCanvas(new Blob(["jpeg"], { type: "image/jpeg" }));
    const result = await jpegImage(photo("image/webp"));
    expect(result.name).toBe("dcph-id.jpg");
    expect(result.type).toBe("image/jpeg");
    expect([canvas.width, canvas.height]).toEqual([2200, 550]);
    expect(close).toHaveBeenCalled();
  });
  it("refuses a result over the 5 MB upload limit, or none at all", async () => {
    const big = new Blob(["x"]);
    Object.defineProperty(big, "size", { value: 6 * 1024 * 1024 });
    stubCanvas(big);
    await expect(jpegImage(photo("image/jpeg"))).rejects.toThrow("The upload limit is 5 MB.");
    vi.restoreAllMocks();
    stubCanvas(null);
    await expect(jpegImage(photo("image/jpeg"))).rejects.toThrow("The upload limit is 5 MB.");
  });
  it("shows sizes in KB or MB", () => {
    expect(fileSize(1_258_291)).toBe("1.2 MB");
    expect(fileSize(348_160)).toBe("340 KB");
    expect(fileSize(10)).toBe("1 KB");
  });
});

describe("notifications", () => {
  it("only links ID-like order values", () => {
    const notice = (orderId?: string) => ({ data: orderId ? { orderId } : undefined }) as Notice;
    expect(noticeOrderId(notice("ord_12-ab"))).toBe("ord_12-ab");
    expect(noticeOrderId(notice("../admin"))).toBeUndefined();
    expect(noticeOrderId(notice())).toBeUndefined();
  });
  it("loads 20 at a time and stops after a short page", async () => {
    const full = Array.from({ length: NOTIFICATION_PAGE_SIZE }, (_, index) => ({
      id: `n${index}`,
    }));
    vi.mocked(api)
      .mockResolvedValueOnce(full)
      .mockResolvedValueOnce([{ id: "last" }]);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { result } = renderHook(() => useNotifications(), {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });
    await waitFor(() => expect(result.current.hasNextPage).toBe(true));
    expect(vi.mocked(api).mock.calls[0][0]).toBe("/api/customer/notifications?limit=20&offset=0");
    await result.current.fetchNextPage();
    await waitFor(() => expect(result.current.hasNextPage).toBe(false));
    expect(vi.mocked(api).mock.calls[1][0]).toBe("/api/customer/notifications?limit=20&offset=20");
  });
});

describe("notes kept in memory between pages", () => {
  it("shows the saved-address line once", () => {
    expect(takeSavedNote()).toBeUndefined();
    noteSaved("a1", "Home");
    expect(takeSavedNote()).toEqual({ id: "a1", message: "Home saved." });
    expect(takeSavedNote()).toBeUndefined();
  });
  it("maps address tabs to backend types and list links", () => {
    expect(tabOf("recipients")).toBe("recipients");
    expect(tabOf(null)).toBe("pickup");
    expect(typeOfTab("recipients")).toBe("recipient");
    expect(typeOfTab("pickup")).toBe("sender");
    expect(listPath("pickup")).toBe("/member/saved-addresses?type=pickup");
  });
  it("hands unsaved addresses to the new order only, once", () => {
    const place = { label: "Home" } as Parameters<typeof handOffUnsaved>[1][number];
    handOffUnsaved("o1", [place]);
    expect(takeUnsaved("o2")).toEqual([]);
    expect(takeUnsaved("o1")).toEqual([place]);
    expect(takeUnsaved("o1")).toEqual([]);
    handOffUnsaved("o1", []);
    expect(takeUnsaved("o1")).toEqual([]);
  });
});
