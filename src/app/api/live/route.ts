import { json } from "@/lib/server/http";

export const dynamic = "force-dynamic";

// Process liveness is independent of the shared API. /api/health is readiness.
export async function GET() {
  return json({ status: "ok" });
}
