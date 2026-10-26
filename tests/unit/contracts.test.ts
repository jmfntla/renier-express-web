import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import type { z } from "zod";
vi.mock("server-only", () => ({}));
import {
  loginSchema,
  recoverySchema,
  registerSchema,
  resetPasswordSchema,
} from "@/lib/api/contracts";
import { LIMITS } from "@/lib/api/input-rules";
import { customerRoutes } from "@/lib/server/customer-routes";

// Snapshot of the backend's Swagger document (renier-express is the source of
// truth). Refresh it with `npm run contracts:update` when the backend changes.
type Schema = { properties?: Record<string, unknown>; required?: string[] };
type Operation = { requestBody?: { content?: Record<string, { schema?: { $ref?: string } }> } };
const openapi = JSON.parse(
  readFileSync(new URL("../contracts/renier-api.openapi.json", import.meta.url), "utf8"),
) as {
  paths: Record<string, Record<string, Operation>>;
  components: { schemas: Record<string, Schema> };
};

const toOpenApiPath = (path: string) => path.replace(/:([A-Za-z]+)/g, "{$1}");
const operation = (method: string, path: string) =>
  openapi.paths[toOpenApiPath(path)]?.[method.toLowerCase()];

function requestSchema(method: string, path: string): Schema | undefined {
  const ref = operation(method, path)?.requestBody?.content?.["application/json"]?.schema?.$ref;
  return ref ? openapi.components.schemas[ref.split("/").pop()!] : undefined;
}

function fields(schema: z.ZodType) {
  const shape = (schema as unknown as { shape?: Record<string, z.ZodType> }).shape ?? {};
  return Object.keys(shape);
}

// Backend calls the website's server makes outside the /api/customer route table.
const directCalls: { method: string; path: string; input?: z.ZodType }[] = [
  { method: "POST", path: "/auth/login", input: loginSchema },
  { method: "POST", path: "/auth/register", input: registerSchema },
  { method: "POST", path: "/auth/forgot-password", input: recoverySchema },
  { method: "POST", path: "/auth/reset-password", input: resetPasswordSchema },
  { method: "GET", path: "/invite-codes/:token" },
  { method: "POST", path: "/upload/registration/ticket" },
  { method: "POST", path: "/upload/registration/dcph-id" },
  { method: "GET", path: "/me" },
  { method: "POST", path: "/upload/image" },
  { method: "POST", path: "/notifications/device-token" },
];

// Website-only calls that renier-express main does not provide. This list must
// only shrink. Browser push unregisters its token at sign-out with this call;
// push stays switched off (RENIER_API_PUSH_V1=false) until the backend offers
// it, so the call is never made. See docs/PLAN.md, Phase 3.
const websiteOnly = ["DELETE /notifications/device-token"];

const allCalls = [
  ...customerRoutes.map(({ method, path, input }) => ({ method, path, input })),
  ...directCalls,
];

describe("website calls match the renier-express API", () => {
  it.each(allCalls.map((call) => [`${call.method} ${call.path}`, call] as const))(
    "%s exists on the backend",
    (key, call) => {
      if (websiteOnly.includes(key)) return;
      expect(operation(call.method, call.path), `${key} is missing from the backend`).toBeDefined();
    },
  );

  it("lists website-only calls that are still missing from the backend", () => {
    const missing = websiteOnly.filter((key) => {
      const [method, path] = key.split(" ");
      return !operation(method, path);
    });
    // If this fails, the backend now provides one of these calls: remove it from websiteOnly.
    expect(missing).toEqual(websiteOnly);
  });

  it.each(
    allCalls
      .filter((call) => call.input && fields(call.input).length > 0)
      .map((call) => [`${call.method} ${call.path}`, call] as const),
  )("%s sends only fields the backend accepts, including every required one", (key, call) => {
    const schema = requestSchema(call.method, call.path);
    expect(schema, `${key} has no request body schema on the backend`).toBeDefined();
    const sent = fields(call.input!);
    const accepted = Object.keys(schema!.properties ?? {});
    expect(sent.filter((field) => !accepted.includes(field))).toEqual([]);
    expect((schema!.required ?? []).filter((field) => !sent.includes(field))).toEqual([]);
  });
});

// The parcel limits on a new booking (renier-express#124). Swagger's `required`
// list leaves the four measurements out (the DTO declares them with `?`), so
// the backend's own validation messages are the authority for "required".
describe("parcel measurement limits", () => {
  it.each(["CreateBookingDto", "CreateIntradayDto"])("%s allows what LIMITS allows", (name) => {
    const properties = openapi.components.schemas[name]?.properties as Record<
      string,
      { minimum?: number; maximum?: number }
    >;
    for (const side of ["itemLengthCm", "itemWidthCm", "itemHeightCm"]) {
      expect(properties[side]).toMatchObject({
        minimum: LIMITS.dimensionCm.min,
        maximum: LIMITS.dimensionCm.max,
      });
    }
    expect(properties.itemWeightKg).toMatchObject({
      minimum: LIMITS.weightKg.min,
      maximum: LIMITS.weightKg.max,
    });
  });
});
