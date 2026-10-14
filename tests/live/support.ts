import {
  test as base,
  expect,
  type APIRequestContext,
  type BrowserContext,
} from "@playwright/test";
import { z } from "zod";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { profileSchema } from "../../src/lib/api/contracts";
import { orderPage, orderDetail, type OrderDetail } from "../../src/lib/api/bookings";
import { savedAddress } from "../../src/lib/api/shipping";
import { canCancel } from "../../src/lib/api/order-actions";
import { accountCredentials, assertWrite, liveSettings, type CreatedRecord } from "./safety";

export const settings = liveSettings();
const mediaOrigins = new Set<string>();

function registerMedia(value: unknown) {
  if (!value || typeof value !== "object") return;
  for (const [key, entry] of Object.entries(value)) {
    if (["avatarUrl", "photoUrl", "signatureUrl"].includes(key) && typeof entry === "string") {
      try {
        const url = new URL(entry);
        if (url.protocol === "https:" && url.origin !== settings.backendURL)
          mediaOrigins.add(url.origin);
      } catch {
        // Invalid signed media is rejected/removed by the website contracts.
      }
    } else if (entry && typeof entry === "object") {
      registerMedia(entry);
    }
  }
}

export async function privateJsonFile(path: string, variable: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    throw new Error(
      `${variable} must name a readable valid JSON file; its private contents are omitted.`,
    );
  }
}
export type AccountKind =
  "MEMBER_A" | "MEMBER_B" | "MEMBER_C" | "MEMBER_D" | "MEMBER_E" | "RIDER" | "ADMIN";

export async function apiResponse(
  request: APIRequestContext,
  path: string,
  method = "GET",
  data?: unknown,
) {
  try {
    return await request.fetch(`${settings.baseURL}${path}`, {
      method,
      data,
      headers: { origin: settings.baseURL, "x-renier-request": "1" },
      maxRetries: 0,
      maxRedirects: 0,
    });
  } catch {
    // Do not include Playwright's call log: login data and cookies can be sensitive.
    throw new Error("Live request failed; mutations must be reconciled before another run.");
  }
}

export async function read<T>(
  request: APIRequestContext,
  path: string,
  schema: z.ZodType<T>,
): Promise<T> {
  const response = await apiResponse(request, path);
  expect(response.ok(), "Live read must succeed").toBe(true);
  const result = schema.safeParse(await response.json());
  expect(result.success, "Live response must match the website contract").toBe(true);
  if (!result.success) throw new Error("Live response contract mismatch.");
  registerMedia(result.data);
  return result.data;
}

export async function signIn(context: BrowserContext, kind: AccountKind) {
  const credentials = accountCredentials(kind);
  if (!credentials) throw new Error(`Missing QA_${kind} credentials.`);
  const response = await apiResponse(context.request, "/api/auth/login", "POST", credentials);
  expect(response.status(), `The designated ${kind} account must sign in`).toBe(200);
  const parsed = z
    .object({ profile: profileSchema, destination: z.string() })
    .safeParse(await response.json());
  expect(parsed.success, "Login response contract").toBe(true);
  if (!parsed.success) throw new Error("Login contract mismatch.");
  registerMedia(parsed.data);
  return parsed.data;
}

export async function allOrders(request: APIRequestContext) {
  const items: z.infer<typeof orderPage>["items"] = [];
  let offset = 0;
  for (let page = 0; page < 100; page += 1) {
    const result = await read(
      request,
      `/api/customer/bookings?limit=200&offset=${offset}`,
      orderPage,
    );
    expect(result.offset === offset && result.limit === 200, "Order paging metadata").toBe(true);
    items.push(...result.items);
    if (!result.hasMore) {
      expect(items.length === result.total, "Order total must match complete pagination").toBe(
        true,
      );
      expect(
        new Set(items.map((item) => item.id)).size === items.length,
        "No duplicate orders across pages",
      ).toBe(true);
      return items;
    }
    expect(result.items.length > 0, "A nonfinal order page must advance").toBe(true);
    offset += result.items.length;
  }
  throw new Error("Order pagination exceeded the safety bound; check account data.");
}

const manifestSchema = z
  .object({
    memberAOrders: z
      .array(
        z
          .object({
            id: z.string().regex(/^[A-Za-z0-9_-]+$/),
            expectedStatus: z.string().optional(),
            pickupProof: z.boolean().optional(),
            deliveryProof: z.boolean().optional(),
            tracking: z.boolean().optional(),
            canRate: z.boolean().optional(),
          })
          .strict(),
      )
      .default([]),
    memberBOrderId: z
      .string()
      .regex(/^[A-Za-z0-9_-]+$/)
      .optional(),
  })
  .strict();
export type LiveManifest = z.infer<typeof manifestSchema>;

export async function manifest(): Promise<LiveManifest> {
  if (!process.env.QA_ORDER_DATA_FILE) return { memberAOrders: [] };
  const parsed = manifestSchema.safeParse(
    await privateJsonFile(process.env.QA_ORDER_DATA_FILE, "QA_ORDER_DATA_FILE"),
  );
  if (!parsed.success)
    throw new Error("QA_ORDER_DATA_FILE does not match the documented manifest schema.");
  registerMedia(parsed.data);
  return parsed.data;
}

export class RunRecords {
  records: CreatedRecord[] = [];
  private clients = new Map<string, APIRequestContext>();

  constructor(private file: string) {}

  async initialize() {
    await mkdir(settings.artifactDir, { recursive: true });
    await this.persist("wx");
  }

  private async persist(flag = "w") {
    await writeFile(
      this.file,
      JSON.stringify(
        { runId: settings.runId, backend: settings.backendURL, records: this.records },
        null,
        2,
      ),
      { mode: 0o600, flag },
    );
  }

  async plan(
    kind: CreatedRecord["kind"],
    owner: CreatedRecord["owner"],
    suffix: string,
    client: APIRequestContext,
  ) {
    const session = await read(client, "/api/auth/session", z.object({ profile: profileSchema }));
    if (
      session.profile.role !== "member" ||
      session.profile.registrationStatus !== "approved" ||
      !session.profile.isActive
    ) {
      throw new Error("Run-owned records require an approved member session.");
    }
    const record: CreatedRecord = {
      kind,
      owner,
      ownerId: session.profile.id,
      label: `QA ${settings.runId} ${suffix}`,
      state: "planned",
    };
    this.records.push(record);
    this.clients.set(owner, client);
    await this.persist();
    return record;
  }

  async mutate(client: APIRequestContext, method: string, path: string, data?: unknown) {
    assertWrite(settings, method, path, data, this.records);
    if (method === "POST") {
      const body = data as Record<string, unknown>;
      const label = path === "/addresses" ? body.label : body.itemDescription;
      const planned = this.records.find(
        (record) => record.label === label && record.state === "planned",
      );
      if (!planned) throw new Error("Missing persisted creation plan.");
      planned.state = "attempted";
      await this.persist();
    }
    return apiResponse(client, `/api/customer${path}`, method, data);
  }

  async created(record: CreatedRecord, id: string) {
    if (!/^[A-Za-z0-9_-]+$/.test(id))
      throw new Error("Created record has an invalid ID; reconcile it from its label.");
    record.id = id;
    record.state = "created";
    await this.persist();
  }

  async cleanup() {
    let failures = 0;
    for (const record of [...this.records].reverse()) {
      if (record.state === "cleaned") continue;
      if (record.state === "cleanup-required") {
        failures += 1;
        continue; // An uncertain cleanup write is never automatically retried.
      }
      try {
        const client = this.clients.get(record.owner);
        if (!client) throw new Error("Cleanup needs the designated owner session.");
        const session = await read(
          client,
          "/api/auth/session",
          z.object({ profile: profileSchema }),
        );
        if (
          !record.ownerId ||
          session.profile.id !== record.ownerId ||
          session.profile.role !== "member" ||
          !session.profile.isActive
        ) {
          throw new Error("Cleanup session does not match the persisted record owner.");
        }
        // A lost creation response is never resent. Find only this run's labelled record.
        if (!record.id) {
          if (record.kind === "address") {
            const addresses = await read(client, "/api/customer/addresses", z.array(savedAddress));
            const matches = addresses.filter((address) => address.label === record.label);
            if (matches.length !== 1)
              throw new Error("Creation requires owner reconciliation before cleanup.");
            await this.created(record, matches[0].id);
          } else {
            const matches: OrderDetail[] = [];
            for (const order of await allOrders(client)) {
              const detail = await read(client, `/api/customer/bookings/${order.id}`, orderDetail);
              if (detail.itemDescription === record.label) matches.push(detail);
            }
            if (matches.length !== 1)
              throw new Error("Creation requires owner reconciliation before cleanup.");
            await this.created(record, matches[0].id);
          }
        }
        if (record.kind === "address") {
          const before = await read(client, "/api/customer/addresses", z.array(savedAddress));
          const received = before.find((address) => address.id === record.id);
          if (received && received.label !== record.label) {
            throw new Error("Address receipt does not match the exact run label.");
          }
          if (!received) {
            const matches = before.filter((address) => address.label === record.label);
            if (matches.length > 1)
              throw new Error("Address label is ambiguous; owner reconciliation required.");
            if (!matches.length) {
              record.state = "cleaned";
              await this.persist();
              continue; // Already absent from this owner's list; no deletion is sent.
            }
            await this.created(record, matches[0].id);
          }
          const response = await this.mutate(client, "DELETE", `/addresses/${record.id}`);
          if (![200, 404].includes(response.status())) throw new Error("Address cleanup failed.");
          const addresses = await read(client, "/api/customer/addresses", z.array(savedAddress));
          if (addresses.some((address) => address.id === record.id))
            throw new Error("Address still exists.");
        } else {
          const detail = await read(client, `/api/customer/bookings/${record.id}`, orderDetail);
          if (detail.itemDescription !== record.label) {
            throw new Error("Booking receipt does not match the exact run label.");
          }
          if (detail.currentStatus !== "cancelled") {
            if (!canCancel(detail.currentStatus))
              throw new Error("Booking has progressed; owner cleanup required.");
            const response = await this.mutate(
              client,
              "PATCH",
              `/bookings/${record.id}/cancel`,
              {},
            );
            if (!response.ok()) throw new Error("Cancellation cleanup failed.");
          }
          const final = await read(client, `/api/customer/bookings/${record.id}`, orderDetail);
          if (final.currentStatus !== "cancelled")
            throw new Error("Booking cancellation was not confirmed.");
        }
        record.state = "cleaned";
      } catch {
        record.state = "cleanup-required";
        failures += 1;
      }
      await this.persist();
    }
    if (failures)
      throw new Error(
        "Live QA cleanup is incomplete. Review the private run manifest before retrying.",
      );
  }
}

export const test = base.extend<{ records: RunRecords }>({
  context: async ({ context }, provide) => {
    const blocked: string[] = [];
    mediaOrigins.clear();
    await context.route("**/*", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const externalAllowed =
        url.protocol === "https:" &&
        request.resourceType() === "image" &&
        request.method() === "GET" &&
        mediaOrigins.has(url.origin);
      const externalDenied = url.origin !== settings.baseURL && !externalAllowed;
      const mutationDenied =
        !["GET", "HEAD"].includes(request.method()) &&
        !(url.origin === settings.baseURL && url.pathname === "/api/auth/login");
      if (externalDenied || mutationDenied) {
        blocked.push(`${request.method()} ${request.resourceType()}`);
        await route.abort("blockedbyclient");
        return;
      }
      await route.continue();
    });
    await provide(context);
    expect(
      blocked.length,
      "The browser must use the website origin and issue no unexpected mutations",
    ).toBe(0);
  },
  records: async ({}, provide, info) => {
    const key = createHash("sha256")
      .update(`${info.project.name}/${info.title}`)
      .digest("hex")
      .slice(0, 12);
    const records = new RunRecords(join(settings.artifactDir, `${settings.runId}-${key}.json`));
    await records.initialize();
    try {
      await provide(records);
    } finally {
      await records.cleanup();
    }
  },
});
export { expect, accountCredentials };
