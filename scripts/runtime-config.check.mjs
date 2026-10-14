import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRuntime } from "./runtime-config.mjs";
const valid = {
  WEB_ORIGIN: "https://members.example.invalid",
  RENIER_API_BASE_URL: "https://api.example.invalid",
};
test("valid HTTPS and local preview origins", () => {
  assert.doesNotThrow(() => validateRuntime(valid));
  assert.doesNotThrow(() => validateRuntime({ ...valid, WEB_ORIGIN: "http://localhost:3001" }));
});
for (const [name, value] of [
  ["WEB_ORIGIN", "http://members.example.invalid"],
  ["WEB_ORIGIN", "https://members.example.invalid/path"],
  ["RENIER_API_BASE_URL", "http://localhost:3000"],
  ["RENIER_API_BASE_URL", "https://user:secret@api.example.invalid"],
  ["PORT", "0"],
  ["PORT", "1.5"],
  ["RENIER_API_INTRADAY_V1", "TRUE"],
  ["RENIER_API_PUSH_V1", "true"],
]) {
  test(`reject invalid ${name}: ${value.includes("secret") ? "credentials" : value}`, () => {
    assert.throws(() => validateRuntime({ ...valid, [name]: value }));
  });
}
test("missing configuration is rejected without echoing values", () => {
  assert.throws(() => validateRuntime({}), /RENIER_API_BASE_URL/);
});
