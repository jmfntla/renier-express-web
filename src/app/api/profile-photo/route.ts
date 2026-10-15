import { cookies } from "next/headers";
import * as z from "zod";
import { ApiError, assertMutation, boundedBody, failure, json, upstream } from "@/lib/server/http";
import { resolveSession, sessionCookieName } from "@/lib/server/session";
import { profileSchema } from "@/lib/api/contracts";

export const runtime = "nodejs";
export async function POST(request: Request) {
  try {
    assertMutation(request);
    const session = await resolveSession((await cookies()).get(sessionCookieName())?.value);
    if (session.profile.registrationStatus === "rejected")
      throw new ApiError(403, "Your account cannot change its photo.", "ACCOUNT_STATUS");
    if (new URL(request.url).search) throw new ApiError(400, "Unexpected query parameters.");
    const contentType = request.headers.get("content-type");
    if (!contentType?.startsWith("multipart/form-data;"))
      throw new ApiError(415, "Choose a photo.");
    const bytes = await boundedBody(request, 5 * 1024 * 1024 + 65536);
    const form = await new Response(bytes, { headers: { "content-type": contentType } }).formData();
    if ([...form.keys()].some((key) => key !== "file") || form.getAll("file").length !== 1)
      throw new ApiError(400, "Choose one photo.");
    const file = form.get("file");
    if (
      !(file instanceof File) ||
      file.type !== "image/jpeg" ||
      file.size < 3 ||
      file.size > 5 * 1024 * 1024
    )
      throw new ApiError(400, "Choose a JPEG photo up to 5 MB.");
    const signature = new Uint8Array(await file.slice(0, 3).arrayBuffer());
    if (signature[0] !== 255 || signature[1] !== 216 || signature[2] !== 255)
      throw new ApiError(400, "The photo must be a valid JPEG.");
    const upload = new FormData();
    upload.set("bucket", "avatars");
    upload.set("file", file, "avatar.jpg");
    const uploaded = await upstream(
      "/upload/image",
      z.object({ objectPath: z.string().min(1).max(500) }),
      { method: "POST", token: session.token, form: upload },
    );
    const profile = await upstream("/me/profile", profileSchema, {
      method: "PATCH",
      token: session.token,
      body: { avatarPath: uploaded.objectPath },
    });
    return json({ profile });
  } catch (error) {
    return failure(error);
  }
}
