import { readFile, readdir } from "node:fs/promises";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
export async function verifyRelease(target) {
  const manifest = JSON.parse(await readFile(join(target, "release-manifest.json"), "utf8"));
  assert.equal(manifest.platform, process.platform, "Build on the deployment OS");
  assert.equal(manifest.arch, process.arch, "Build for the deployment architecture");
  const actual = [];
  async function walk(dir, prefix = "") {
    for (const item of await readdir(dir, { withFileTypes: true })) {
      const name = prefix + item.name;
      assert.ok(!item.isSymbolicLink(), "Release must not depend on external symlinks");
      assert.ok(!item.name.startsWith(".env"), "Environment files cannot ship");
      if (item.isDirectory()) await walk(join(dir, item.name), `${name}/`);
      else if (name !== "release-manifest.json") {
        actual.push(name);
        assert.equal(createHash("sha256").update(await readFile(join(dir, item.name))).digest("hex"), manifest.hashes[name], `Integrity mismatch: ${name}`);
      }
    }
  }
  await walk(target);
  assert.equal(actual.length, Object.keys(manifest.hashes).length, "Missing release files");
  return manifest;
}
const target = process.argv[2] ? resolve(process.argv[2]) : (await readFile("releases/latest.txt", "utf8")).trim();
const manifest = await verifyRelease(target);
console.log(`PASS: ${Object.keys(manifest.hashes).length} release files verified (${manifest.platform}/${manifest.arch})`);
