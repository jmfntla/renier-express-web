import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { APIRequestContext, APIResponse } from "@playwright/test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type { RunRecords } from "../live/support";
import type { CreatedRecord } from "../live/safety";

type FakeAddress = {
  id: string;
  label: string;
  formattedAddress: string;
  latitude: number;
  longitude: number;
  addressType: "sender";
  isDefault: boolean;
  createdAt: string;
};

type FakeBooking = {
  id: string;
  referenceCode: string;
  currentStatus: string;
  recipientName: string;
  recipientContact: string;
  pickupAddress: string;
  dropoffAddress: string;
  preferredPickupDate: string;
  preferredDeliveryDate: string;
  createdAt: string;
  itemDescription: string;
  history: [];
};

function address(id: string, label: string): FakeAddress {
  return {
    id,
    label,
    formattedAddress: "QA covered address",
    latitude: 14.55,
    longitude: 121.02,
    addressType: "sender",
    isDefault: false,
    createdAt: "2026-10-14T00:00:00Z",
  };
}

function booking(id: string, label: string): FakeBooking {
  return {
    id,
    referenceCode: "QA-REFERENCE",
    currentStatus: "order_placed",
    recipientName: "QA Recipient",
    recipientContact: "09171234567",
    pickupAddress: "QA pickup address",
    dropoffAddress: "QA delivery address",
    preferredPickupDate: "2026-10-15",
    preferredDeliveryDate: "2026-10-16",
    createdAt: "2026-10-14T00:00:00Z",
    itemDescription: label,
    history: [],
  };
}

function fakeClient() {
  const addresses = new Map<string, FakeAddress>();
  const bookings = new Map<string, FakeBooking>();
  const mutations: { method: string; path: string }[] = [];
  const state = { ownerId: "designated-owner", loseMutationResponse: false };
  const fetch = vi.fn(async (target: string, options: { method: string }) => {
    const url = new URL(target);
    if (url.origin !== "http://127.0.0.1:3004") throw new Error("Unexpected fake-client origin.");
    const path = url.pathname;
    let payload: unknown;
    if (options.method === "GET" && path === "/api/auth/session") {
      payload = {
        profile: {
          id: state.ownerId,
          fullName: "QA Member",
          email: "qa@example.invalid",
          contactNumber: "09171234567",
          role: "member",
          registrationStatus: "approved",
          isActive: true,
          createdAt: "2026-10-14T00:00:00Z",
        },
      };
    } else if (options.method === "GET" && path === "/api/customer/addresses") {
      payload = [...addresses.values()];
    } else if (options.method === "GET" && path === "/api/customer/bookings") {
      const all = [...bookings.values()];
      const offset = Number(url.searchParams.get("offset"));
      const limit = Number(url.searchParams.get("limit"));
      payload = {
        items: all.slice(offset, offset + limit),
        total: all.length,
        limit,
        offset,
        hasMore: offset + limit < all.length,
      };
    } else if (options.method === "GET" && path.startsWith("/api/customer/bookings/")) {
      payload = bookings.get(path.split("/").at(-1)!);
      if (!payload) throw new Error("Unknown fake booking.");
    } else if (options.method === "DELETE" && path.startsWith("/api/customer/addresses/")) {
      mutations.push({ method: options.method, path });
      addresses.delete(path.split("/").at(-1)!);
      if (state.loseMutationResponse)
        throw new Error("Lost cleanup response after committing delete.");
      payload = { deleted: true };
    } else if (options.method === "PATCH" && path.endsWith("/cancel")) {
      mutations.push({ method: options.method, path });
      const item = bookings.get(path.split("/").at(-2)!);
      if (!item) throw new Error("Unknown fake cancellation.");
      item.currentStatus = "cancelled";
      if (state.loseMutationResponse)
        throw new Error("Lost cleanup response after committing cancellation.");
      payload = { id: item.id, currentStatus: "cancelled" };
    } else {
      throw new Error("Unexpected request; the harness has no real network fallback.");
    }
    return {
      ok: () => true,
      status: () => 200,
      json: async () => structuredClone(payload),
    } as APIResponse;
  });
  return {
    client: { fetch } as unknown as APIRequestContext,
    addresses,
    bookings,
    mutations,
    state,
    fetch,
  };
}

let directory: string;
let records: RunRecords;
let manifestFile: string;

beforeEach(async () => {
  directory = await mkdtemp(join(tmpdir(), "renier-live-ledger-"));
  manifestFile = join(directory, "manifest.json");
  vi.resetModules();
  vi.stubEnv("LIVE_ALLOW_WRITES", "true");
  vi.stubEnv("LIVE_RUN_ID", "qa-ledger-regression");
  vi.stubEnv("LIVE_PORT", "3004");
  vi.stubEnv("LIVE_ARTIFACT_DIR", directory);
  vi.stubEnv("RENIER_API_BASE_URL", "https://renier-api-staging.up.railway.app");
  vi.stubGlobal(
    "fetch",
    vi.fn(() => {
      throw new Error("Real network is forbidden in the ledger harness.");
    }),
  );
  const support = await import("../live/support");
  records = new support.RunRecords(manifestFile);
  await records.initialize();
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  await rm(directory, { recursive: true, force: true });
});

describe("live run cleanup ownership and reconciliation", () => {
  it.each(["address", "booking"] as const)(
    "a mismatched %s creation receipt never mutates a baseline record",
    async (kind) => {
      const fake = fakeClient();
      const record = await records.plan(kind, "MEMBER_A", "wrong-receipt", fake.client);
      if (kind === "address") {
        fake.addresses.set("baseline", address("baseline", "Personal address"));
        fake.addresses.set("actual-qa-record", address("actual-qa-record", record.label));
      } else {
        fake.bookings.set("baseline", booking("baseline", "Existing member parcel"));
        fake.bookings.set("actual-qa-record", booking("actual-qa-record", record.label));
      }
      await records.created(record, "baseline");

      await expect(records.cleanup()).rejects.toThrow("cleanup is incomplete");
      expect(fake.mutations).toEqual([]);
      expect(record.state).toBe("cleanup-required");
      expect(JSON.parse(await readFile(manifestFile, "utf8")).records[0].state).toBe(
        "cleanup-required",
      );
      expect(
        kind === "address"
          ? fake.addresses.has("baseline")
          : fake.bookings.get("baseline")?.currentStatus === "order_placed",
      ).toBe(true);
    },
  );

  it("a changed ownership session refuses cleanup before listing or mutating records", async () => {
    const fake = fakeClient();
    const record = await records.plan("address", "MEMBER_A", "session-switched", fake.client);
    fake.addresses.set("qa-address", address("qa-address", record.label));
    await records.created(record, "qa-address");
    fake.state.ownerId = "different-owner";
    const before = fake.fetch.mock.calls.length;

    await expect(records.cleanup()).rejects.toThrow("cleanup is incomplete");
    expect(fake.mutations).toEqual([]);
    expect(fake.fetch.mock.calls.slice(before).map(([target]) => new URL(target).pathname)).toEqual(
      ["/api/auth/session"],
    );
    expect(record.state).toBe("cleanup-required");
  });

  it.each(["address", "booking"] as const)(
    "an uncertain %s cleanup response is never replayed on a second cleanup",
    async (kind) => {
      const fake = fakeClient();
      const record = await records.plan(kind, "MEMBER_A", "lost-cleanup", fake.client);
      if (kind === "address") fake.addresses.set("qa-record", address("qa-record", record.label));
      else fake.bookings.set("qa-record", booking("qa-record", record.label));
      await records.created(record, "qa-record");
      fake.state.loseMutationResponse = true;

      await expect(records.cleanup()).rejects.toThrow("cleanup is incomplete");
      const calls = fake.fetch.mock.calls.length;
      await expect(records.cleanup()).rejects.toThrow("cleanup is incomplete");
      expect(fake.mutations).toHaveLength(1);
      expect(fake.fetch.mock.calls).toHaveLength(calls);
      expect(record.state).toBe("cleanup-required");
    },
  );

  it.each(["address", "booking"] as const)(
    "a lost %s creation receipt uniquely reconciles the exact run label and cleans once",
    async (kind) => {
      const fake = fakeClient();
      const record = await records.plan(kind, "MEMBER_A", "lost-create", fake.client);
      record.state = "attempted";
      if (kind === "address") {
        fake.addresses.set("baseline", address("baseline", "Personal address"));
        fake.addresses.set("qa-record", address("qa-record", record.label));
      } else {
        fake.bookings.set("baseline", booking("baseline", "Existing member parcel"));
        fake.bookings.set("qa-record", booking("qa-record", record.label));
      }

      await records.cleanup();
      await records.cleanup();
      expect(record.id).toBe("qa-record");
      expect(record.state).toBe("cleaned");
      expect(fake.mutations).toHaveLength(1);
      expect(fake.mutations[0].path).toContain("/qa-record");
      expect(
        kind === "address"
          ? fake.addresses.has("baseline")
          : fake.bookings.get("baseline")?.currentStatus === "order_placed",
      ).toBe(true);
    },
  );

  it("a missing address receipt ID reconciles only a unique exact run label", async () => {
    const fake = fakeClient();
    const record = await records.plan("address", "MEMBER_A", "missing-receipt-id", fake.client);
    fake.addresses.set("baseline", address("baseline", "Personal address"));
    fake.addresses.set("actual-qa-record", address("actual-qa-record", record.label));
    await records.created(record, "unknown-receipt-id");

    await records.cleanup();
    expect(record.id).toBe("actual-qa-record");
    expect(record.state).toBe("cleaned");
    expect(fake.mutations).toEqual([
      { method: "DELETE", path: "/api/customer/addresses/actual-qa-record" },
    ]);
    expect(fake.addresses.has("baseline")).toBe(true);
  });

  it("an already missing address sends no deletion to differently labelled records", async () => {
    const fake = fakeClient();
    const record = await records.plan("address", "MEMBER_A", "already-missing", fake.client);
    fake.addresses.set("baseline", address("baseline", "Personal address"));
    await records.created(record, "gone-qa-record");

    await records.cleanup();
    expect(fake.mutations).toEqual([]);
    expect(record.state).toBe("cleaned");
    expect(fake.addresses.has("baseline")).toBe(true);
  });

  it("ambiguous lost creation labels stop cleanup with no mutations", async () => {
    const fake = fakeClient();
    const record: CreatedRecord = await records.plan(
      "address",
      "MEMBER_A",
      "ambiguous",
      fake.client,
    );
    record.state = "attempted";
    fake.addresses.set("qa-one", address("qa-one", record.label));
    fake.addresses.set("qa-two", address("qa-two", record.label));

    await expect(records.cleanup()).rejects.toThrow("cleanup is incomplete");
    expect(fake.mutations).toEqual([]);
    expect(record.state).toBe("cleanup-required");
  });
});
