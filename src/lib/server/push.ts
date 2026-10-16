import "server-only";
import { cookies } from "next/headers";
import * as z from "zod";
import type { NextResponse } from "next/server";
import { upstream } from "./http";
import { serverEnvironment } from "./env";

export function pushConfiguration() {
  const config = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  };
  const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
  return process.env.RENIER_API_PUSH_V1 === "true" &&
    Object.values(config).every(Boolean) &&
    vapidKey
    ? { config, vapidKey }
    : null;
}
export const pushTokenInput = z
  .object({ token: z.string().min(1).max(3000), profileId: z.string().min(1).max(200) })
  .strict()
  .refine(
    (value) => encodeURIComponent(JSON.stringify(value)).length <= 3500,
    "The browser token is too large.",
  );
export function pushCookieName() {
  return serverEnvironment().secure ? "__Host-renier-push" : "renier-push-dev";
}
export async function pushBinding() {
  try {
    return pushTokenInput.parse(
      JSON.parse((await cookies()).get(pushCookieName())?.value ?? "null"),
    );
  } catch {
    return null;
  }
}
export function setPushBinding(
  response: NextResponse,
  binding: z.infer<typeof pushTokenInput> | null,
) {
  response.cookies.set(pushCookieName(), binding ? JSON.stringify(binding) : "", {
    httpOnly: true,
    secure: serverEnvironment().secure,
    sameSite: "strict",
    path: "/",
    maxAge: binding ? 60 * 60 * 24 * 30 : 0,
  });
}
export async function unregisterPush(token: string | undefined, profileId: string) {
  const binding = await pushBinding();
  if (binding?.profileId === profileId)
    await upstream("/notifications/device-token", z.object({ unregistered: z.literal(true) }), {
      token,
      method: "DELETE",
      body: { token: binding.token },
    });
}
