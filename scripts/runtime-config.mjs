export function validateRuntime(env) {
  for (const name of ["RENIER_API_BASE_URL", "WEB_ORIGIN"]) {
    let url;
    try {
      url = new URL(env[name]);
    } catch {
      throw new Error(`${name} must be configured as an origin`);
    }
    if (
      url.username ||
      url.password ||
      url.pathname !== "/" ||
      url.search ||
      url.hash ||
      (url.protocol !== "https:" &&
        !(
          name === "WEB_ORIGIN" &&
          url.protocol === "http:" &&
          ["localhost", "127.0.0.1"].includes(url.hostname)
        ))
    ) {
      throw new Error(`${name} must be a secure origin (local WEB_ORIGIN may use HTTP)`);
    }
  }
  const port = Number(env.PORT ?? "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535)
    throw new Error("PORT must be an integer from 1 to 65535");
  for (const name of ["RENIER_API_QUERY_V1", "RENIER_API_INTRADAY_V1", "RENIER_API_PUSH_V1"]) {
    if (env[name] !== undefined && !["true", "false"].includes(env[name]))
      throw new Error(`${name} must be true or false`);
  }
  if (
    env.RENIER_API_PUSH_V1 === "true" &&
    ["API_KEY", "PROJECT_ID", "MESSAGING_SENDER_ID", "APP_ID", "VAPID_KEY"].some(
      (key) => !env[`NEXT_PUBLIC_FIREBASE_${key}`],
    )
  ) {
    throw new Error("Push requires complete public Firebase configuration in the build");
  }
}
