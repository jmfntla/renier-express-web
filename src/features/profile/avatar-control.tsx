"use client";
import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, ClientError } from "@/lib/api/client";
import type { MemberProfile } from "@/lib/api/contracts";
import { useMember } from "@/features/auth/member-session";
import { MemberAvatar } from "@/components/brand/member-avatar";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { mobileNumber } from "@/lib/format";

const TYPES = ["image/jpeg", "image/png", "image/webp"];

/** Resized to at most 1024 px and re-encoded as JPEG in the browser before upload. */
async function prepare(file: File) {
  if (!TYPES.includes(file.type) || file.size > 20 * 1024 * 1024)
    throw new Error("Choose a JPEG, PNG or WebP image up to 20 MB.");
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error("This image could not be opened. Choose another photo.");
  }
  try {
    const canvas = document.createElement("canvas");
    const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This image could not be opened. Choose another photo.");
    context.fillStyle = "white";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.88),
    );
    if (!blob || blob.size > 5 * 1024 * 1024) throw new Error("Choose a smaller photo.");
    return new File([blob], "avatar.jpg", { type: "image/jpeg" });
  } finally {
    bitmap.close();
  }
}

type Phase = "idle" | "preparing" | "saving" | "unknown";

/**
 * The photo uploads as soon as it is chosen, as mobile's profile_avatar.dart
 * does. A lost response is never resent: "Check photo" reads the account.
 */
export function AvatarControl() {
  const member = useMember();
  const client = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function upload(file: File | undefined) {
    if (!file || phase !== "idle") return;
    setError("");
    setMessage("");
    setPhase("preparing");
    let photo: File;
    try {
      photo = await prepare(file);
    } catch (e) {
      setError((e as Error).message);
      setPhase("idle");
      return;
    } finally {
      if (input.current) input.current.value = "";
    }
    setPhase("saving");
    try {
      const form = new FormData();
      form.set("file", photo);
      const result = await api<{ profile: MemberProfile }>("/api/profile-photo", {
        method: "POST",
        form,
      });
      if (result.profile.id !== member.id)
        throw new ClientError("The photo could not be confirmed.", 502);
      await client.cancelQueries({ queryKey: [member.id, "session"] });
      client.setQueryData([member.id, "session"], result);
      setMessage("Profile photo updated.");
      setPhase("idle");
    } catch (e) {
      const unknown = !(e instanceof ClientError) || e.status === 0 || e.status >= 500;
      if (unknown) {
        setError("We couldn't confirm the upload. Check your photo before choosing it again.");
        setPhase("unknown");
      } else {
        setError((e as Error).message);
        setPhase("idle");
      }
    }
  }

  async function checkPhoto() {
    setPhase("saving");
    try {
      await client.fetchQuery({
        queryKey: [member.id, "session"],
        staleTime: 0,
        queryFn: ({ signal }) => api<{ profile: MemberProfile }>("/api/auth/session", { signal }),
      });
      setError("");
      setMessage("This is your saved photo. If it didn't change, choose the photo again.");
      setPhase("idle");
    } catch {
      setError("We couldn't check. Try again when you're back online.");
      setPhase("unknown");
    }
  }

  const approved = member.registrationStatus === "approved";
  return (
    <div className="avatar-control">
      <span className="avatar-frame" data-busy={phase === "saving" || phase === "preparing"}>
        <MemberAvatar name={member.fullName} url={member.avatarUrl} large />
      </span>
      <div className="avatar-text">
        <p className="type-heading-2 avatar-name">{member.fullName}</p>
        <p className="avatar-line">
          {member.email}
          {approved && (
            <span className="avatar-verified" title="Verified DCPH member">
              <Icon name="verified" size={16} />
            </span>
          )}
        </p>
        {member.contactNumber && (
          <p className="avatar-line">
            <Icon name="call" size={16} />
            {mobileNumber(member.contactNumber)}
          </p>
        )}
        <input
          ref={input}
          type="file"
          accept={TYPES.join(",")}
          hidden
          aria-label="Profile photo file"
          tabIndex={-1}
          onChange={(event) => void upload(event.target.files?.[0])}
        />
        {phase === "unknown" ? (
          <Button variant="secondary" small onClick={() => void checkPhoto()}>
            Check photo
          </Button>
        ) : (
          <Button
            variant="text"
            small
            className="avatar-change"
            busy={phase !== "idle"}
            busyLabel={phase === "preparing" ? "Preparing photo…" : "Saving photo…"}
            aria-describedby="avatar-hint"
            onClick={() => input.current?.click()}
          >
            Change photo
          </Button>
        )}
        <p id="avatar-hint" className="sr-only">
          JPEG, PNG or WebP, up to 20 MB.
        </p>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
        <p className="status-line" role="status">
          {message}
        </p>
      </div>
    </div>
  );
}
