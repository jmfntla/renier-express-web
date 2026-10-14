// Interaction coverage (docs/FRONTEND-TEST-PLAN.md section 5): every control in
// the reviewed inventory snapshots (tests/browser/inventory/<project>/*.aria.yml)
// must be mapped in tests/browser/inventory/coverage.json to a test that
// exercises it, or to "gap: <reason>". Fails when a control is unmapped, a
// mapped test no longer exists, the map lists a state or control that is gone,
// or coverage is below 100% for P1 states or 90% overall.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const inventory = join(root, "tests/browser/inventory");
const testDirs = [join(root, "tests/browser"), join(root, "tests/unit")];
const roles = [
  "button",
  "link",
  "textbox",
  "searchbox",
  "checkbox",
  "radio",
  "combobox",
  "listbox",
  "spinbutton",
  "slider",
  "switch",
  "menuitem",
  "tab",
];
const quoted = String.raw`"((?:[^"\\]|\\.)*)"`;
const pattern = String.raw`/((?:[^/\\]|\\.)*)/`;
const controlLine = new RegExp(
  String.raw`^\s*- '?(${roles.join("|")})(?: ${quoted}| ${pattern})?(?=$| \[|:|')`,
);
// A closed <details> disclosure: Playwright shows it as a group with its summary text.
const disclosureLine = /^\s*- group: (.+)$/;

function controlsOf(text) {
  const controls = new Set();
  for (const line of text.split("\n")) {
    const control = controlLine.exec(line);
    if (control) {
      if (control[2] !== undefined) controls.add(`${control[1]} "${control[2]}"`);
      else if (control[3] !== undefined) controls.add(`${control[1]} /${control[3]}/`);
      else controls.add(control[1]);
      continue;
    }
    const disclosure = disclosureLine.exec(line);
    if (disclosure) controls.add(`disclosure "${disclosure[1]}"`);
  }
  return controls;
}

const states = new Map();
for (const project of readdirSync(inventory, { withFileTypes: true })) {
  if (!project.isDirectory()) continue;
  for (const file of readdirSync(join(inventory, project.name))) {
    if (!file.endsWith(".aria.yml")) continue;
    const id = file.slice(0, -".aria.yml".length);
    const controls = states.get(id) ?? new Set();
    for (const control of controlsOf(readFileSync(join(inventory, project.name, file), "utf8")))
      controls.add(control);
    states.set(id, controls);
  }
}

const map = JSON.parse(readFileSync(join(inventory, "coverage.json"), "utf8"));
const problems = [];
const testSources = new Map();

function checkReference(where, reference) {
  if (reference.startsWith("gap: ")) return false;
  const [file, title] = reference.split(" › ");
  if (!file || !title) {
    problems.push(`${where}: write "<spec file> › <test title>" or "gap: <reason>"`);
    return false;
  }
  if (!testSources.has(file)) {
    const path = testDirs.map((dir) => join(dir, file)).find(existsSync);
    testSources.set(file, path ? readFileSync(path, "utf8") : undefined);
  }
  const source = testSources.get(file);
  if (source === undefined) problems.push(`${where}: no test file ${file}`);
  else if (!source.includes(title)) problems.push(`${where}: no test "${title}" in ${file}`);
  else return true;
  return false;
}

const usedShared = new Set();
const totals = { all: [0, 0], P1: [0, 0], P2: [0, 0] };
const rows = [];
for (const [id, controls] of [...states].sort(([a], [b]) => a.localeCompare(b))) {
  const entry = map.states[id];
  if (!entry) {
    problems.push(`${id}: page state is missing from coverage.json`);
    continue;
  }
  if (!["P1", "P2"].includes(entry.priority)) problems.push(`${id}: priority must be P1 or P2`);
  let covered = 0;
  for (const control of controls) {
    let reference = entry.controls?.[control];
    if (reference === undefined && control in map.shared) {
      reference = map.shared[control];
      usedShared.add(control);
    }
    if (reference === undefined) {
      problems.push(`${id}: ${control} has no covering test`);
      continue;
    }
    if (checkReference(`${id} ${control}`, reference)) covered++;
  }
  for (const control of Object.keys(entry.controls ?? {}))
    if (!controls.has(control)) problems.push(`${id}: ${control} is no longer on this page`);
  for (const key of ["all", entry.priority]) {
    if (!totals[key]) continue;
    totals[key][0] += covered;
    totals[key][1] += controls.size;
  }
  rows.push(`${id.padEnd(22)} ${entry.priority}  ${covered}/${controls.size}`);
}
for (const id of Object.keys(map.states))
  if (!states.has(id)) problems.push(`${id}: in coverage.json but has no snapshot`);
for (const control of Object.keys(map.shared))
  if (!usedShared.has(control)) problems.push(`shared ${control} is not on any page`);

const percent = ([covered, total]) => (total ? (100 * covered) / total : 100);
console.log(rows.join("\n"));
for (const key of ["P1", "P2", "all"])
  console.log(
    `${key === "all" ? "Overall" : key}: ${totals[key][0]}/${totals[key][1]} controls covered ` +
      `(${percent(totals[key]).toFixed(1)}%)`,
  );
if (percent(totals.P1) < 100) problems.push("P1 page states must have every control covered");
if (percent(totals.all) < 90) problems.push("Overall interaction coverage is below 90%");
if (problems.length) {
  console.error(`\n${problems.length} problem(s):\n${problems.join("\n")}`);
  process.exitCode = 1;
}
