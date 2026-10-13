import "server-only";

// Enable only after B01 contracts have been deployed and verified on the shared API.
export function intradayEnabled() {
  return process.env.RENIER_API_INTRADAY_V1 === "true";
}
export function queryV1Enabled() {
  return process.env.RENIER_API_QUERY_V1 === "true";
}

export function serverEnvironment() {
  const api = process.env.RENIER_API_BASE_URL;
  const origin = process.env.WEB_ORIGIN;
  if (!api || !origin) throw new Error("Website server configuration is missing.");
  const apiUrl = new URL(api);
  const webUrl = new URL(origin);
  if (
    apiUrl.protocol !== "https:" ||
    apiUrl.username ||
    apiUrl.password ||
    apiUrl.pathname !== "/" ||
    apiUrl.search ||
    apiUrl.hash
  )
    throw new Error("RENIER_API_BASE_URL must be an HTTPS origin.");
  if (
    !["https:", "http:"].includes(webUrl.protocol) ||
    webUrl.username ||
    webUrl.password ||
    webUrl.pathname !== "/" ||
    webUrl.search ||
    webUrl.hash
  )
    throw new Error("WEB_ORIGIN must be an origin.");
  if (webUrl.protocol === "http:" && !["localhost", "127.0.0.1"].includes(webUrl.hostname))
    throw new Error("Public website requires HTTPS.");
  return { api: apiUrl.origin, origin: webUrl.origin, secure: webUrl.protocol === "https:" };
}
