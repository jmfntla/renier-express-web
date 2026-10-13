// Refreshes the backend contract snapshot that tests/unit/contracts.test.ts checks
// the website against, and prints what changed since the previous snapshot.
//
//   npm run contracts:update                      # staging Swagger
//   npm run contracts:update -- --url <docs-json> # another deployment
//
// Read-only: it performs a single GET of the public Swagger document.
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";

const snapshotPath = new URL("../tests/contracts/renier-api.openapi.json", import.meta.url);
const urlFlag = process.argv.indexOf("--url");
const source =
  urlFlag > -1 ? process.argv[urlFlag + 1] : "https://renier-api-staging.up.railway.app/docs-json";

const response = await fetch(source, { signal: AbortSignal.timeout(30_000) });
if (!response.ok) throw new Error(`GET ${source} returned ${response.status}.`);
const document = await response.json();
if (!document.openapi || !document.paths) throw new Error(`${source} is not an OpenAPI document.`);

const operations = (doc) =>
  new Set(
    Object.entries(doc.paths ?? {}).flatMap(([path, methods]) =>
      Object.keys(methods).map((method) => `${method.toUpperCase()} ${path}`),
    ),
  );
const schemaFields = (doc) =>
  Object.fromEntries(
    Object.entries(doc.components?.schemas ?? {}).map(([name, schema]) => [
      name,
      Object.keys(schema.properties ?? {}).sort(),
    ]),
  );

const previous = existsSync(snapshotPath)
  ? JSON.parse(await readFile(snapshotPath, "utf8"))
  : undefined;

if (previous) {
  const [before, after] = [operations(previous), operations(document)];
  const added = [...after].filter((operation) => !before.has(operation)).sort();
  const removed = [...before].filter((operation) => !after.has(operation)).sort();
  const [oldFields, newFields] = [schemaFields(previous), schemaFields(document)];
  const changedSchemas = Object.keys({ ...oldFields, ...newFields })
    .filter((name) => JSON.stringify(oldFields[name]) !== JSON.stringify(newFields[name]))
    .sort();

  console.log(added.length ? `Added endpoints:\n  ${added.join("\n  ")}` : "No added endpoints.");
  console.log(
    removed.length ? `Removed endpoints:\n  ${removed.join("\n  ")}` : "No removed endpoints.",
  );
  for (const name of changedSchemas) {
    const was = new Set(oldFields[name] ?? []);
    const now = new Set(newFields[name] ?? []);
    const gained = [...now].filter((field) => !was.has(field));
    const lost = [...was].filter((field) => !now.has(field));
    console.log(
      `Schema ${name}: ${[
        gained.length && `+${gained.join(", +")}`,
        lost.length && `-${lost.join(", -")}`,
      ]
        .filter(Boolean)
        .join("; ")}`,
    );
  }
}

document["x-snapshot"] = { source, fetchedAt: new Date().toISOString() };
await writeFile(snapshotPath, `${JSON.stringify(document, null, 2)}\n`);
console.log(`Wrote ${snapshotPath.pathname}. Run npm test to check the website against it.`);
