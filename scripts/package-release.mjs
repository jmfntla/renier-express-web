import { cp, mkdir, readFile, writeFile, readdir } from "node:fs/promises";
import { join, basename, resolve } from "node:path";
import { createHash } from "node:crypto";
const buildId = (await readFile(".next/BUILD_ID", "utf8")).trim();
const target = resolve("releases", `${process.platform}-${process.arch}-${Date.now()}`);
await mkdir(target, { recursive: true });
const filter = path => !basename(path).startsWith(".env");
await cp(".next/standalone", target, { recursive: true, dereference: true, filter });
await cp(".next/static", join(target, ".next/static"), { recursive: true });
await cp("public", join(target, "public"), { recursive: true, filter });
await mkdir(join(target, "scripts"), { recursive: true });
for (const file of ["container-entry.mjs", "runtime-config.mjs", "container-health.mjs"]) await cp(join("scripts", file), join(target, "scripts", file));
await cp("public-config.json", join(target, "public-config.json"));
const hashes = {};
async function walk(dir, prefix = "") {
  for (const item of await readdir(dir, { withFileTypes: true })) {
    const key = prefix + item.name;
    if (item.isDirectory()) await walk(join(dir, item.name), `${key}/`);
    else hashes[key] = createHash("sha256").update(await readFile(join(dir, item.name))).digest("hex");
  }
}
await walk(target);
await writeFile(join(target, "release-manifest.json"), JSON.stringify({ buildId, platform: process.platform, arch: process.arch, node: process.version, hashes }, null, 2));
await writeFile("releases/latest.txt", target);
console.log(`Packaged ${Object.keys(hashes).length} files: ${target}`);
