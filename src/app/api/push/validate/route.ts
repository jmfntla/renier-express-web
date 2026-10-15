import { cookies } from "next/headers";
import * as z from "zod";
import { ApiError, assertMutation, failure, json, readJson, upstream } from "@/lib/server/http";
import { resolveSession, sessionCookieName } from "@/lib/server/session";
import { pushBinding, pushConfiguration } from "@/lib/server/push";
const inputSchema = z
  .object({
    profileId: z.string().min(1).max(200),
    eventId: z.string().regex(/^[A-Za-z0-9_-]{1,200}$/),
    orderId: z
      .string()
      .regex(/^[A-Za-z0-9_-]{1,200}$/)
      .optional(),
  })
  .strict();
export async function POST(request: Request) {
  try {
    assertMutation(request);
    const input = inputSchema.parse(await readJson(request));
    const { token, profile } = await resolveSession(
      (await cookies()).get(sessionCookieName())?.value,
    );
    const binding = await pushBinding();
    if (
      !pushConfiguration() ||
      profile.registrationStatus !== "approved" ||
      profile.id !== input.profileId ||
      binding?.profileId !== profile.id
    )
      throw new ApiError(403, "Notification unavailable.");
    let destination = "/member?notifications=open";
    if (input.orderId) {
      await upstream(`/bookings/${input.orderId}`, z.object({ id: z.literal(input.orderId) }), {
        token,
      });
      destination = `/member/bookings/${encodeURIComponent(input.orderId)}`;
    }
    return json({ destination });
  } catch (e) {
    return failure(e);
  }
}
