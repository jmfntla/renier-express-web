"use client";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { api, ClientError } from "@/lib/api/client";
import type { MemberProfile } from "@/lib/api/contracts";
import { useMember } from "@/features/auth/member-session";

async function prepare(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    file.size > 20 * 1024 * 1024
  )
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
    if (!context) throw new Error("Photo processing is unavailable.");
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

export function AvatarUpload() {
  const member = useMember();
  const cache = useQueryClient();
  const [photo, setPhoto] = useState<File>();
  const [preview, setPreview] = useState("");
  const [processing, setProcessing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const version = useRef(0);
  const lock = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview);
    },
    [preview],
  );
  useEffect(
    () => () => {
      version.current++;
    },
    [],
  );
  function clear() {
    version.current++;
    setPhoto(undefined);
    setPreview("");
    setProcessing(false);
    if (input.current) input.current.value = "";
  }
  async function choose(file?: File) {
    if (lock.current || uncertain) return;
    version.current++;
    setPhoto(undefined);
    setPreview("");
    setProcessing(false);
    setError("");
    setMessage("");
    if (!file) return;
    const current = version.current;
    setProcessing(true);
    try {
      const converted = await prepare(file);
      if (current === version.current) {
        setPhoto(converted);
        setPreview(URL.createObjectURL(converted));
      }
    } catch (e) {
      if (current === version.current) setError((e as Error).message);
    } finally {
      if (current === version.current) setProcessing(false);
    }
  }
  async function save() {
    if (!photo || lock.current || uncertain) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const form = new FormData();
      form.set("file", photo);
      const result = await api<{ profile: MemberProfile }>("/api/profile-photo", {
        method: "POST",
        form,
      });
      if (result.profile.id !== member.id)
        throw new ClientError("Unexpected profile response.", 502);
      await cache.cancelQueries({ queryKey: [member.id, "session"] });
      cache.setQueryData([member.id, "session"], result);
      clear();
      setMessage("Profile photo updated.");
    } catch (e) {
      const unknown = !(e instanceof ClientError) || e.status === 0 || e.status >= 500;
      if (unknown) {
        setUncertain(true);
        setError(
          "The result could not be confirmed. Your photo may have been saved. Refresh your profile photo above to check before reloading this page to try again.",
        );
      } else setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <div className="avatar-upload">
      <label htmlFor="avatar-file">Change profile photo</label>
      <input
        ref={input}
        id="avatar-file"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        disabled={busy || uncertain}
        onChange={(event) => void choose(event.target.files?.[0])}
      />
      <p className="muted">JPEG, PNG or WebP, up to 20 MB. The photo is resized before upload.</p>
      {processing && <p role="status">Preparing photo...</p>}
      {preview && (
        <div className="avatar-preview">
          {/* Local preview never leaves the browser before Save. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="New profile photo preview" />
          <div className="actions">
            <button
              type="button"
              className="button"
              disabled={processing || busy || uncertain}
              onClick={save}
            >
              {busy ? "Saving photo..." : "Save photo"}
            </button>
            <button
              type="button"
              className="button secondary"
              disabled={busy || uncertain}
              onClick={clear}
            >
              Cancel photo change
            </button>
          </div>
        </div>
      )}
      {error && (
        <p className="notice danger" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="notice success" role="status">
          {message}
        </p>
      )}
    </div>
  );
}
