import { cookies } from "next/headers";
import * as z from "zod";
import { ApiError, assertMutation, failure, json, readJson, upstream } from "@/lib/server/http";
import { resolveSession, sessionCookieName } from "@/lib/server/session";
import {
  pushBinding,
  pushConfiguration,
  pushTokenInput,
  setPushBinding,
  unregisterPush,
} from "@/lib/server/push";

export const runtime = "nodejs";
async function session() {
  return resolveSession((await cookies()).get(sessionCookieName())?.value);
}
export async function GET() {
  try {
    const { profile } = await session();
    const configuration = profile.registrationStatus === "approved" ? pushConfiguration() : null;
    const binding = await pushBinding();
    return json({
      profileId: profile.id,
      available: Boolean(configuration),
      ...(configuration ?? {}),
      registered: binding?.profileId === profile.id,
    });
  } catch (e) {
    return failure(e);
  }
}
export async function POST(request: Request) {
  try {
    assertMutation(request);
    if (new URL(request.url).search) throw new ApiError(400, "Unexpected query parameters.");
    const { token, profile } = await session();
    if (!pushConfiguration())
      throw new ApiError(503, "Browser notifications are currently unavailable.");
    if (profile.registrationStatus !== "approved")
      throw new ApiError(403, "Membership approval is required.");
    const input = pushTokenInput.parse(await readJson(request));
    if (input.profileId !== profile.id)
      throw new ApiError(409, "Your account changed. Refresh before enabling notifications.");
    const previous = await pushBinding();
    if (previous?.profileId === profile.id && previous.token !== input.token)
      await unregisterPush(token, profile.id);
    await upstream("/notifications/device-token", z.object({ token: z.string() }), {
      token,
      method: "POST",
      body: { token: input.token, platform: "web" },
    });
    const response = json({ registered: true });
    setPushBinding(response, input);
    return response;
  } catch (e) {
    return failure(e);
  }
}
export async function DELETE(request: Request) {
  try {
    assertMutation(request);
    if (new URL(request.url).search) throw new ApiError(400, "Unexpected query parameters.");
    const { token, profile } = await session();
    const input = z
      .object({ profileId: z.string().min(1).max(200) })
      .strict()
      .parse(await readJson(request));
    if (input.profileId !== profile.id)
      throw new ApiError(409, "Your account changed. Refresh before changing notifications.");
    await unregisterPush(token, profile.id);
    const response = json({ unregistered: true });
    setPushBinding(response, null);
    return response;
  } catch (e) {
    return failure(e);
  }
}
