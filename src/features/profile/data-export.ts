"use client";
import { useRef, useState } from "react";
import { api, ClientError } from "@/lib/api/client";
import { dataExport } from "@/lib/api/account-lifecycle";
import { manilaToday } from "@/lib/format";

/** The app's file name (download_my_data.dart): renier-my-data-YYYY-MM-DD.json. */
export function exportFileName(now: Date = new Date()) {
  return `renier-my-data-${manilaToday(now)}.json`;
}

/** Hands the browser a file to save. Nothing is kept in storage. */
function saveFile(contents: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([contents], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoked after the click has started the download.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Download my data (GET /me/export): the member's records as one JSON file,
 * indented as the app writes it. A read, so a failure can simply be retried.
 */
export function useDataExport() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");

  async function download() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setSaved("");
    try {
      const data = dataExport.parse(await api("/api/customer/me/export"));
      const fileName = exportFileName();
      saveFile(JSON.stringify(data, null, 2), fileName);
      setSaved(fileName);
    } catch (e) {
      setError(
        e instanceof ClientError ? e.message : "Your data could not be downloaded. Try again.",
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return { download, busy, error, saved };
}
