"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/ui/icon";

/**
 * The booking reference, large and with a copy button, as the app shows it
 * (renier-express e11e8a1, widgets/reference_code.dart).
 */
export function ReferenceCode({ code }: { code: string }) {
  const [copied, setCopied] = useState<"" | "done" | "failed">("");
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(""), 4000);
    return () => clearTimeout(timer);
  }, [copied]);
  if (!code.trim()) return null;

  async function copy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied("done");
    } catch {
      setCopied("failed");
    }
  }

  return (
    <div className="reference-code">
      <p className="reference-code-value">{code}</p>
      <button
        type="button"
        className="icon-button"
        aria-label="Copy reference"
        title="Copy reference"
        onClick={copy}
      >
        <Icon name="copy" size={20} />
      </button>
      <span className="muted type-small" role="status">
        {copied === "done" && "Reference copied"}
        {copied === "failed" && "Could not copy the reference."}
      </span>
    </div>
  );
}
