"use client";
import { useEffect, useRef, useState } from "react";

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
  const image = useRef<HTMLImageElement>(null);
  const usable = url && url !== failedUrl;
  useEffect(() => {
    // A server-rendered image that failed before hydration never calls onError,
    // for example an expired signed link. A finished image with no size failed.
    const element = image.current;
    if (url && element?.complete && element.naturalWidth === 0) setFailedUrl(url);
  }, [url]);
  return (
    <span className={large ? "member-avatar large" : "member-avatar"} aria-hidden="true">
      {usable ? (
        <>
          {/* Signed account images bypass shared image optimization. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={image}
            src={url}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setFailedUrl(url)}
          />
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
