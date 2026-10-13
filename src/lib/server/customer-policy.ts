import "server-only";
import { z } from "zod";
import { customerRoutes, type CustomerRoute } from "@/lib/server/customer-routes";

export type MatchedRoute = {
  route: CustomerRoute;
  /** Backend path built from the validated browser segments. */
  upstreamPath: string;
};

const segmentPattern = /^[A-Za-z0-9_-]+$/;

type CompiledRoute = { route: CustomerRoute; segments: string[]; paramCount: number };

// Literal routes are tried before parameterised ones, so /bookings/summary
// never resolves as /bookings/:id.
const compiledRoutes: CompiledRoute[] = customerRoutes
  .map((route) => {
    const segments = route.path.split("/").filter(Boolean);
    const paramCount = segments.filter((segment) => segment.startsWith(":")).length;
    return { route, segments, paramCount };
  })
  .sort((a, b) => a.paramCount - b.paramCount);

function matchesPath(compiled: CompiledRoute, segments: string[]) {
  if (compiled.segments.length !== segments.length) return false;
  return compiled.segments.every((expected, index) => {
    const actual = segments[index];
    if (!expected.startsWith(":")) return expected === actual;
    const validator = compiled.route.params?.[expected.slice(1)];
    return validator ? validator.safeParse(actual).success : true;
  });
}

export function matchCustomerRoute(method: string, segments: string[]): MatchedRoute | undefined {
  if (segments.some((segment) => !segmentPattern.test(segment))) return;
  const match = compiledRoutes.find(
    (compiled) => compiled.route.method === method && matchesPath(compiled, segments),
  );
  if (!match) return;
  return { route: match.route, upstreamPath: `/${segments.join("/")}` };
}

const integer = (min: number, max: number) =>
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(min).max(max)).optional();

const querySchemas = {
  none: z.object({}).strict(),
  notifications: z.object({ limit: integer(1, 200), offset: integer(0, 1000000) }).strict(),
  page: z
    .object({
      limit: integer(1, 200),
      offset: integer(0, 1000000),
      search: z.string().trim().max(200).optional(),
      view: z.enum(["all", "active", "delivered", "cancelled"]).optional(),
    })
    .strict(),
};

/** Returns the query string to forward upstream, or throws for anything unexpected. */
export function validatedQuery(route: CustomerRoute, query: URLSearchParams) {
  const values = Object.fromEntries(query);
  if ([...query.keys()].length !== Object.keys(values).length) {
    throw new Error("Duplicate query parameters.");
  }
  const parsed: Record<string, unknown> = querySchemas[route.query ?? "none"].parse(values);
  const result = new URLSearchParams();
  for (const [key, value] of Object.entries(parsed)) {
    if (value !== undefined) result.set(key, String(value));
  }
  return result.size ? `?${result}` : "";
}
