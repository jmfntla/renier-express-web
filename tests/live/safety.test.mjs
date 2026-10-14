import test from "node:test";
import assert from "node:assert/strict";
import { liveSettings, accountCredentials, assertWrite, STAGING_API } from "./safety.ts";

const settings = liveSettings({ LIVE_ALLOW_WRITES: "true", LIVE_RUN_ID: "qa-safe-001" });

test("read-only is the default and denies writes even to labelled records", () => {
  const readonly = liveSettings({});
  assert.equal(readonly.allowWrites, false);
  assert.throws(() =>
    assertWrite(readonly, "POST", "/addresses", { label: `QA ${readonly.runId} sender` }, []),
  );
});

test("production, other hosts, URL suffixes and malformed consent fail closed", () => {
  for (const backend of [
    "https://renier-api-production.up.railway.app",
    `${STAGING_API}/`,
    `${STAGING_API}.evil.invalid`,
    `${STAGING_API}/api`,
  ]) {
    assert.throws(() => liveSettings({ RENIER_API_BASE_URL: backend }));
  }
  for (const consent of ["1", "TRUE", "yes"])
    assert.throws(() => liveSettings({ LIVE_ALLOW_WRITES: consent }));
  assert.throws(() => liveSettings({ LIVE_ALLOW_WRITES: "true" }));
});

test("port and run ID cannot overlap fixture servers or escape the artifact directory", () => {
  for (const port of ["3001", "3002", "3003", "80", "65536", "3004/path"])
    assert.throws(() => liveSettings({ LIVE_PORT: port }));
  for (const id of ["../secret", "bad/run", "a", "a".repeat(62)])
    assert.throws(() => liveSettings({ LIVE_RUN_ID: id }));
});

test("creation requires a persisted plan for the exact run label", () => {
  const record = {
    kind: "address",
    owner: "MEMBER_A",
    label: "QA qa-safe-001 sender",
    state: "planned",
  };
  assert.doesNotThrow(() =>
    assertWrite(settings, "POST", "/addresses", { label: record.label }, [record]),
  );
  assert.throws(() =>
    assertWrite(settings, "POST", "/addresses", { label: "QA someone-else sender" }, [record]),
  );
  assert.throws(() => assertWrite(settings, "POST", "/addresses", { label: record.label }, []));
  assert.throws(() =>
    assertWrite(settings, "POST", "/addresses", { label: record.label }, [
      { ...record, state: "attempted" },
    ]),
  );
  assert.throws(() =>
    assertWrite(settings, "POST", "/bookings", { itemDescription: record.label }, [record]),
  );
  assert.throws(() =>
    assertWrite(settings, "POST", "/bookings/intraday", { itemDescription: record.label }, [
      record,
    ]),
  );
});

test("baseline records, cleaned records, mismatched record kinds and unsupported writes are denied", () => {
  const record = {
    kind: "address",
    owner: "MEMBER_B",
    label: "QA qa-safe-001 recipient",
    state: "created",
    id: "run-address",
  };
  assert.doesNotThrow(() =>
    assertWrite(settings, "DELETE", "/addresses/run-address", undefined, [record]),
  );
  assert.throws(() => assertWrite(settings, "DELETE", "/addresses/baseline", undefined, [record]));
  assert.throws(() =>
    assertWrite(settings, "DELETE", "/addresses/run-address", undefined, [
      { ...record, state: "cleaned" },
    ]),
  );
  assert.throws(() => assertWrite(settings, "PATCH", "/bookings/run-address/cancel", {}, [record]));
  assert.throws(() => assertWrite(settings, "POST", "/me/change-password", {}, [record]));
  assert.throws(() => assertWrite(settings, "DELETE", "/notifications", undefined, [record]));
});

test("partial account configuration fails without displaying credential values", () => {
  assert.equal(accountCredentials("MEMBER_A", {}), undefined);
  assert.throws(
    () => accountCredentials("MEMBER_A", { QA_MEMBER_A_EMAIL: "private@example.invalid" }),
    (error) => !error.message.includes("private"),
  );
});

test("cleanup-required records cannot issue an automatic second mutation", () => {
  const record = {
    kind: "booking",
    owner: "MEMBER_A",
    label: "QA qa-safe-001 booking",
    state: "cleanup-required",
    id: "run-booking",
  };
  assert.throws(() => assertWrite(settings, "PATCH", "/bookings/run-booking/cancel", {}, [record]));
});

test("the executable runner refuses missing accounts before any server can start", async () => {
  const { spawnSync } = await import("node:child_process");
  const result = spawnSync(process.execPath, ["scripts/run-live.mjs"], {
    cwd: new URL("../..", import.meta.url),
    encoding: "utf8",
    env: {
      ...process.env,
      RENIER_API_BASE_URL: STAGING_API,
      LIVE_ALLOW_WRITES: "false",
      LIVE_RUN_ID: "qa-preflight-only",
      LIVE_PORT: "3004",
      QA_MEMBER_A_EMAIL: "",
      QA_MEMBER_A_PASSWORD: "",
      QA_MEMBER_B_EMAIL: "",
      QA_MEMBER_B_PASSWORD: "",
      QA_MEMBER_C_EMAIL: "",
      QA_MEMBER_C_PASSWORD: "",
      QA_MEMBER_D_EMAIL: "",
      QA_MEMBER_D_PASSWORD: "",
      QA_MEMBER_E_EMAIL: "",
      QA_MEMBER_E_PASSWORD: "",
      QA_RIDER_EMAIL: "",
      QA_RIDER_PASSWORD: "",
      QA_ADMIN_EMAIL: "",
      QA_ADMIN_PASSWORD: "",
    },
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Live execution requires designated QA_MEMBER_A/);
  assert.equal(result.stdout, "");
});
