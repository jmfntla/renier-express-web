export const STAGING_API = "https://renier-api-staging.up.railway.app";

export type LiveSettings = {
  baseURL: string;
  backendURL: string;
  port: string;
  runId: string;
  allowWrites: boolean;
  artifactDir: string;
};

export function liveSettings(env: NodeJS.ProcessEnv = process.env): LiveSettings {
  if (env.LIVE_ALLOW_WRITES && !["true", "false"].includes(env.LIVE_ALLOW_WRITES)) {
    throw new Error("LIVE_ALLOW_WRITES must be true or false.");
  }
  if (env.RENIER_API_BASE_URL && env.RENIER_API_BASE_URL !== STAGING_API) {
    throw new Error("Live QA permits only the approved Railway staging backend.");
  }
  const port = env.LIVE_PORT || "3004";
  if (!/^\d{4,5}$/.test(port) || Number(port) > 65535 || Number(port) < 1024) {
    throw new Error("LIVE_PORT must be an unprivileged port.");
  }
  if (["3001", "3002", "3003"].includes(port)) {
    throw new Error("LIVE_PORT must not overlap the development or fixture servers.");
  }
  const allowWrites = env.LIVE_ALLOW_WRITES === "true";
  if (allowWrites && !env.LIVE_RUN_ID) {
    throw new Error("Write runs require an explicit LIVE_RUN_ID.");
  }
  const runId = env.LIVE_RUN_ID || `read-${Date.now()}`;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9_-]{2,60}$/.test(runId)) {
    throw new Error("LIVE_RUN_ID must contain 3 to 61 letters, digits, underscores or hyphens.");
  }
  return {
    baseURL: `http://127.0.0.1:${port}`,
    backendURL: STAGING_API,
    port,
    runId,
    allowWrites,
    artifactDir: env.LIVE_ARTIFACT_DIR || "test-results/live",
  };
}

export function accountCredentials(kind: string, env: NodeJS.ProcessEnv = process.env) {
  const prefix = `QA_${kind}`;
  const email = env[`${prefix}_EMAIL`];
  const password = env[`${prefix}_PASSWORD`];
  if (!email && !password) return undefined;
  if (!email || !password) throw new Error(`${prefix} requires both EMAIL and PASSWORD.`);
  return { email, password };
}

export type CreatedRecord = {
  kind: "address" | "booking";
  owner: "MEMBER_A" | "MEMBER_B";
  label: string;
  ownerId?: string;
  id?: string;
  state: "planned" | "attempted" | "created" | "cleaned" | "cleanup-required";
};

export function assertWrite(
  settings: LiveSettings,
  method: string,
  path: string,
  data: unknown,
  records: CreatedRecord[],
) {
  if (!settings.allowWrites || settings.backendURL !== STAGING_API) {
    throw new Error("Staging writes require LIVE_ALLOW_WRITES=true and the staging backend.");
  }
  const body = data as Record<string, unknown> | undefined;
  const label = method === "POST" && path === "/addresses" ? body?.label : body?.itemDescription;
  if (method === "POST" && ["/addresses", "/bookings"].includes(path)) {
    if (typeof label !== "string" || !label.startsWith(`QA ${settings.runId} `)) {
      throw new Error("Created records must carry this run's QA label.");
    }
    if (
      !records.some(
        (record) =>
          record.label === label &&
          record.kind === (path === "/addresses" ? "address" : "booking") &&
          record.state === "planned" &&
          !record.id,
      )
    ) {
      throw new Error("Record creation requires a persisted cleanup plan.");
    }
    return;
  }
  const match = path.match(/^\/(addresses|bookings)\/([A-Za-z0-9_-]+)(?:\/(cancel|reschedule))?$/);
  if (
    !match ||
    !records.some(
      (record) =>
        record.id === match[2] &&
        record.kind === (match[1] === "addresses" ? "address" : "booking") &&
        record.state === "created",
    )
  ) {
    throw new Error("Mutations may target only records created by this QA run.");
  }
  const valid =
    (match[1] === "addresses" && ["PATCH", "DELETE"].includes(method) && !match[3]) ||
    (match[1] === "bookings" && method === "PATCH" && ["cancel", "reschedule"].includes(match[3]));
  if (!valid) throw new Error("This mutation is not supported by the live QA cleanup policy.");
}
