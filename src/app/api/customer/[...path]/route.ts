import { cookies } from "next/headers";
import { ApiError, assertMutation, failure, json, readJson, upstream } from "@/lib/server/http";
import { resolveSession, sessionCookieName, setSession } from "@/lib/server/session";
import { matchCustomerRoute, validatedQuery } from "@/lib/server/customer-policy";
import { passwordResultSchema } from "@/lib/api/contracts";
import { intradayEnabled } from "@/lib/server/env";
export const runtime = "nodejs";
async function handle(request: Request, context: { params: Promise<{ path: string[] }> }) {
  try {
    const match = matchCustomerRoute(request.method, (await context.params).path);
    if (!match) throw new ApiError(404, "Not found.");
    const { route: rule, upstreamPath } = match;
    if (request.method !== "GET") assertMutation(request);
    let query: string;
    try {
      query = validatedQuery(rule, new URL(request.url).searchParams);
    } catch {
      throw new ApiError(400, "Invalid query parameters.");
    }
    const session = await resolveSession((await cookies()).get(sessionCookieName())?.value);
    if (
      session.profile.registrationStatus === "rejected"
        ? !rule.rejected
        : !rule.pending && session.profile.registrationStatus !== "approved"
    )
      throw new ApiError(
        403,
        "Your account must be approved before using this service.",
        "ACCOUNT_STATUS",
      );
    if (rule.intraday && !intradayEnabled())
      throw new ApiError(
        503,
        "Same-day requests are currently unavailable.",
        "FEATURE_UNAVAILABLE",
      );
    const body = rule.input ? rule.input.parse(await readJson(request)) : undefined;
    let result: unknown;
    try {
      result = await upstream(upstreamPath + query, rule.output, {
        method: request.method,
        token: session.token,
        body,
      });
    } catch (error) {
      if (
        rule.unavailableMessage &&
        error instanceof ApiError &&
        error.code === "UPSTREAM" &&
        error.status >= 500
      )
        throw new ApiError(error.status, rule.unavailableMessage, error.code, error.retryAfter);
      throw error;
    }
    if (rule.password) {
      const changed = passwordResultSchema.parse(result);
      const response = json({ message: changed.message });
      setSession(response, changed.accessToken, changed.expiresAt);
      return response;
    }
    return json(result);
  } catch (error) {
    return failure(error);
  }
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
