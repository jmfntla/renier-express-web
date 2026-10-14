"use client";

declare global {
  interface Window {
    renierMapsReady?: () => void;
    gm_authFailure?: () => void;
  }
}
let loading: Promise<void> | undefined;
let authorizationFailed = false;
export async function mapRequest<T>(request: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      request,
      new Promise<never>((_, reject) => {
        timer = setTimeout(
          () => reject(new Error("Location search took too long. Please try again.")),
          15000,
        );
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export function mapsConfigured() {
  return Boolean(process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY);
}
export function loadMaps(): Promise<void> {
  if (!mapsConfigured())
    return Promise.reject(
      new Error(
        "Location search is currently unavailable. You can still use your saved locations.",
      ),
    );
  if (authorizationFailed)
    return Promise.reject(new Error("The map could not be authorized. Please try again later."));
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.nonce = document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce ?? "";
    let settled = false;
    const fail = (message: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      script.remove();
      loading = undefined;
      window.renierMapsReady = () => {};
      reject(new Error(message));
    };
    const timeout = setTimeout(
      () => fail("The map took too long to load. Please try again."),
      20000,
    );
    window.renierMapsReady = () => {
      if (!settled) {
        settled = true;
        clearTimeout(timeout);
        resolve();
      }
    };
    window.gm_authFailure = () => {
      authorizationFailed = true;
      fail("The map could not be authorized. Please try again later.");
      window.dispatchEvent(new Event("renier-maps-error"));
    };
    script.async = true;
    script.src = `https://maps.googleapis.com/maps/api/js?${new URLSearchParams({ key: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY!, loading: "async", callback: "renierMapsReady", v: "weekly", language: "en", region: "PH", auth_referrer_policy: "origin" })}`;
    script.onerror = () => fail("The map could not load. Check your connection and try again.");
    document.head.append(script);
  });
  return loading;
}
