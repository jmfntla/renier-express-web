import nextEnv from "@next/env";
import { readdir, readFile } from "node:fs/promises";
import { resolve, join } from "node:path";

nextEnv.loadEnvConfig(process.cwd());
const root = resolve(".next/static");
const identifiers = ["RENIER_API_BASE_URL", "WEB_ORIGIN", "JWT_SECRET", "DATABASE_URL"];
const values = identifiers
  .map((name) => process.env[name])
  .filter((value) => value && value.length >= 8);
const forbidden = [...identifiers, ...values];
const problems = [];
let inspected = 0;

async function scan(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await scan(path);
    } else if (/\.(?:js|map|json)$/.test(entry.name)) {
      const content = await readFile(path, "utf8");
      inspected++;
      // Report only the filename, never server values or the matching text.
      if (forbidden.some((value) => content.includes(value))) problems.push(path);
    }
  }
}

try {
  await scan(root);
} catch (error) {
  if (error.code === "ENOENT") {
    throw new Error("Build the website before checking browser assets.");
  }
  throw error;
}
if (!inspected) throw new Error("No browser assets were found; the boundary check did not run.");
if (problems.length) {
  console.error(`Server-only settings found in ${problems.length} browser asset(s):`);
  problems.forEach((path) => console.error(path));
  process.exitCode = 1;
} else {
  console.log(
    `PASS: ${inspected} browser assets contain no server-only setting names or configured values.`,
  );
}
