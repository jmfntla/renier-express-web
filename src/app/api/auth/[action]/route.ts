import { pushBinding, setPushBinding, unregisterPush } from "@/lib/server/push";
import { cookies } from "next/headers";
import * as z from "zod";
import {
  authResultSchema,
  loginSchema,
  recoverySchema,
  resetPasswordSchema,
  registerSchema,
  inviteSchema,
  memberDestination,
} from "@/lib/api/contracts";
import {
  ApiError,
  assertMutation,
  boundedBody,
  failure,
  json,
  readJson,
  upstream,
} from "@/lib/server/http";
import { clearSession, resolveSession, sessionCookieName, setSession } from "@/lib/server/session";

export const runtime = "nodejs";
type Context = { params: Promise<{ action: string }> };

export async function GET(request: Request, context: Context) {
  try {
    const { action } = await context.params;
    const url = new URL(request.url);
    if (action === "session" && !url.search) {
      const session = await resolveSession((await cookies()).get(sessionCookieName())?.value);
      return json({ profile: session.profile });
    }
    if (action === "invite" && [...url.searchParams.keys()].every((k) => k === "code")) {
      const code = inviteSchema.parse(url.searchParams.get("code"));
      const result = await upstream(
        `/invite-codes/${encodeURIComponent(code)}`,
        z.object({ valid: z.boolean(), message: z.string(), reason: z.string().optional() }),
      );
      return json(result);
    }
    throw new ApiError(404, "Not found.");
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request, context: Context) {
  try {
    assertMutation(request);
    if (new URL(request.url).search) throw new ApiError(400, "Unexpected query parameters.");
    const { action } = await context.params;
    if (action === "logout") {
      try {
        const session = await resolveSession((await cookies()).get(sessionCookieName())?.value);
        await unregisterPush(session.token, session.profile.id);
      } catch (e) {
        if (!(e instanceof ApiError && [401, 403].includes(e.status))) throw e;
      }
      const response = json({ success: true });
      clearSession(response);
      setPushBinding(response, null);
      return response;
    }
    if (action === "registration-photo") {
      if (!request.headers.get("content-type")?.startsWith("multipart/form-data;"))
        throw new ApiError(415, "Choose an image to upload.");
      const bytes = await boundedBody(request, 5 * 1024 * 1024 + 65536);
      const form = await new Response(bytes, {
        headers: { "Content-Type": request.headers.get("content-type")! },
      }).formData();
      if ([...form.keys()].some((k) => k !== "file") || form.getAll("file").length !== 1)
        throw new ApiError(400, "Choose one image.");
      const file = form.get("file");
      if (
        !(file instanceof File) ||
        file.size > 5 * 1024 * 1024 ||
        file.size < 3 ||
        file.type !== "image/jpeg"
      )
        throw new ApiError(400, "Choose a JPEG image up to 5 MB.");
      const signature = new Uint8Array(await file.slice(0, 3).arrayBuffer());
      if (signature[0] !== 255 || signature[1] !== 216 || signature[2] !== 255)
        throw new ApiError(400, "The image must be a valid JPEG.");
      const ticket = await upstream(
        "/upload/registration/ticket",
        z.object({ ticket: z.string(), expiresAt: z.number() }),
        { method: "POST" },
      );
      const upload = new FormData();
      upload.set("file", file, "dcph-id.jpg");
      const result = await upstream(
        "/upload/registration/dcph-id",
        z.object({ objectPath: z.string() }),
        { method: "POST", form: upload, ticket: ticket.ticket },
      );
      return json(result);
    }
    if (!["login", "register", "forgot-password", "reset-password"].includes(action))
      throw new ApiError(404, "Not found.");
    const body = await readJson(request);
    if (action === "forgot-password" || action === "reset-password") {
      // Neither step signs anyone in. The backend's messages are written for
      // members and do not reveal whether the email has an account.
      const input = (action === "forgot-password" ? recoverySchema : resetPasswordSchema).parse(
        body,
      );
      const result = await upstream(`/auth/${action}`, z.object({ message: z.string() }), {
        method: "POST",
        body: input,
      });
      return json({ message: result.message });
    }
    const input = action === "login" ? loginSchema.parse(body) : registerSchema.parse(body);
    if (action === "login" && (await pushBinding())) {
      try {
        const previous = await resolveSession((await cookies()).get(sessionCookieName())?.value);
        await unregisterPush(previous.token, previous.profile.id);
      } catch (e) {
        if (!(e instanceof ApiError && [401, 403].includes(e.status))) throw e;
      }
    }
    const result = await upstream(`/auth/${action}`, authResultSchema, {
      method: "POST",
      body: input,
    }).catch((error) => {
      // The backend answers 403 only after a correct password for a suspended
      // account (auth.service.ts); the page for it explains what to do.
      if (action === "login" && error instanceof ApiError && error.status === 403)
        throw new ApiError(403, "Your account is suspended.", "SUSPENDED");
      throw error;
    });
    if (result.profile.role !== "member")
      throw new ApiError(
        403,
        "This website is for members. Please use the mobile app for admin or rider access.",
        "NON_MEMBER",
      );
    if (!result.profile.isActive)
      throw new ApiError(403, "Your account is suspended.", "SUSPENDED");
    const response = json({
      profile: result.profile,
      destination: memberDestination(result.profile),
    });
    setSession(response, result.accessToken, result.expiresAt);
    setPushBinding(response, null);
    return response;
  } catch (error) {
    return failure(error);
  }
}
