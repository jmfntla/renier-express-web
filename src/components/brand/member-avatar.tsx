"use client";
import { useState } from "react";

export function MemberAvatar({
  name,
  url,
  large = false,
}: {
  name: string;
  url?: string | null;
  large?: boolean;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const usable = url && url !== failedUrl;
  return (
    <span className={large ? "member-avatar large" : "member-avatar"} aria-hidden="true">
      {usable ? (
        <>
          {/* Signed account images bypass shared image optimization. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="" referrerPolicy="no-referrer" onError={() => setFailedUrl(url)} />
        </>
      ) : (
        name
          .trim()
          .split(/\s+/)
          .slice(0, 2)
          .map((part) => part[0])
          .join("")
      )}
    </span>
  );
}
