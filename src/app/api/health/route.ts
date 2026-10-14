import { serverEnvironment } from "@/lib/server/env";
import { boundedBody, json } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const { api } = serverEnvironment();
    const response = await fetch(`${api}/health`, {
      method: "GET",
      headers: { Accept: "application/json" },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error("Dependency unavailable");
    const bytes = await boundedBody(
      new Request("https://health.invalid", {
        method: "POST",
        body: response.body,
        duplex: "half",
      } as RequestInit),
      16 * 1024,
    );
    const result = JSON.parse(new TextDecoder().decode(bytes));
    if (result?.success !== true || result?.data?.status !== "ok")
      throw new Error("Invalid health response");
    return json({ status: "ok", api: "reachable" });
  } catch {
    // Never echo upstream URLs, error bodies, runtime config or infrastructure details.
    return json({ status: "unavailable" }, 503);
  }
}
