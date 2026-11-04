// Rules every control must follow (docs/FRONTEND-TEST-PLAN.md section 5.4).
// Each check returns a list of problems; an empty list passes.
import type { APIRequestContext, Page } from "@playwright/test";
import { tab } from "./keyboard";

/** Roles counted as interactive controls in aria snapshots and the coverage map. */
export const CONTROL_ROLES = [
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
] as const;

const CONTROL_LINE = new RegExp(
  `^\\s*- (${CONTROL_ROLES.join("|")})(?: "((?:[^"\\\\]|\\\\.)*)")?(?=$| \\[|:)`,
);

/** The controls in an aria snapshot, as `role "name"` (unnamed ones as `role`). */
export function controlsIn(snapshot: string) {
  return snapshot.split("\n").flatMap((line) => {
    const match = CONTROL_LINE.exec(line);
    if (!match) return [];
    return [match[2] === undefined ? match[1] : `${match[1]} "${match[2]}"`];
  });
}

export function unnamedControls(snapshot: string) {
  return controlsIn(snapshot)
    .filter((control) => !control.includes('"') || control.endsWith(' ""'))
    .map((control) => `Control without an accessible name: ${control}`);
}

const FOCUSABLE =
  'a[href], button, input:not([type="hidden"]), select, textarea, summary, [tabindex]:not([tabindex="-1"])';

/**
 * Every visible, enabled control can be reached with the keyboard. Walks the tab
 * order from the start of the page (or of the open modal dialog) and compares it
 * with the controls on screen.
 */
export async function unreachableControls(page: Page) {
  const expected = await page.evaluate((selector) => {
    const modal = document.querySelector("dialog:modal");
    const root = modal ?? document.body;
    const seenGroups = new Set<string>();
    const controls = [...root.querySelectorAll<HTMLElement>(selector)].filter((element) => {
      if (!element.checkVisibility({ visibilityProperty: true })) return false;
      if (element.matches(":disabled")) return false;
      if (element.closest("[inert], [aria-hidden='true']")) return false;
      if (element.closest("details:not([open])") && element.tagName !== "SUMMARY") return false;
      if (element.tabIndex < 0) return false;
      // Radio buttons in a group share one tab stop.
      if (element instanceof HTMLInputElement && element.type === "radio") {
        const group = `${element.form?.id ?? ""}:${element.name}`;
        if (seenGroups.has(group)) return false;
        seenGroups.add(group);
      }
      return true;
    });
    return controls.map((element, index) => {
      element.dataset.inventoryKey = String(index);
      const label =
        element.getAttribute("aria-label") ??
        (element as HTMLInputElement).labels?.[0]?.textContent ??
        element.textContent ??
        "";
      return `${element.tagName.toLowerCase()} "${label.trim().slice(0, 60)}"`;
    });
  }, FOCUSABLE);
  const reached = new Set<string>();
  const walk = async (presses: number) => {
    for (let press = 0; press < presses && reached.size < expected.length; press++) {
      await tab(page);
      const key = await page.evaluate(() => {
        const active = document.activeElement as HTMLElement | null;
        // Radio groups: any member reaches the group's tab stop.
        if (active instanceof HTMLInputElement && active.type === "radio") {
          const group = document.querySelectorAll<HTMLElement>(
            `input[type="radio"][name="${CSS.escape(active.name)}"]`,
          );
          return [...group].map((radio) => radio.dataset.inventoryKey).find(Boolean) ?? "";
        }
        return active?.dataset.inventoryKey ?? "";
      });
      if (key) reached.add(key);
    }
  };
  // An open menu or inbox closes when focus leaves it. If its trigger has focus
  // (Chromium focuses a clicked button), first tab on from there into it.
  const focused = await page.evaluate(() => {
    const active = document.activeElement as HTMLElement | null;
    if (active?.dataset.inventoryKey) return active.dataset.inventoryKey;
    return active && active !== document.body ? "other" : "";
  });
  if (focused && focused !== "other") reached.add(focused);
  if (focused) await walk(expected.length + 10);
  // Then walk from a fixed point: the top of the page, or of the open modal dialog.
  await page.evaluate(() => {
    const start = document.createElement("span");
    start.tabIndex = -1;
    start.dataset.inventoryStart = "";
    (document.querySelector("dialog:modal") ?? document.body).prepend(start);
    start.focus();
  });
  // A date field has several Tab stops (day, month, year), so allow extra presses.
  await walk(expected.length * 4 + 20);
  await page.evaluate(() => document.querySelector("[data-inventory-start]")?.remove());
  await page.evaluate(() =>
    document.querySelectorAll<HTMLElement>("[data-inventory-key]").forEach((element) => {
      delete element.dataset.inventoryKey;
    }),
  );
  return expected
    .filter((_, index) => !reached.has(String(index)))
    .map((control) => `Not reachable with the keyboard: ${control}`);
}

/** Unique ids, labelled fields, wired error messages, and typed form buttons. */
export async function markupProblems(page: Page) {
  return page.evaluate(() => {
    const problems: string[] = [];
    const counts = new Map<string, number>();
    for (const element of document.querySelectorAll("[id]"))
      counts.set(element.id, (counts.get(element.id) ?? 0) + 1);
    for (const [id, count] of counts)
      if (count > 1) problems.push(`Duplicate id "${id}" (${count} elements)`);
    const exists = (ids: string | null) =>
      (ids ?? "")
        .split(/\s+/)
        .filter(Boolean)
        .every((id) => document.getElementById(id));
    const fields = document.querySelectorAll<HTMLElement>(
      'input:not([type="hidden"]), select, textarea',
    );
    for (const field of fields) {
      const input = field as HTMLInputElement;
      const name = input.name || input.id || input.type;
      const labelled =
        (input.labels?.length ?? 0) > 0 ||
        Boolean(field.getAttribute("aria-label")?.trim()) ||
        (field.hasAttribute("aria-labelledby") && exists(field.getAttribute("aria-labelledby")));
      if (!labelled) problems.push(`Field without a label: ${name}`);
      if (!exists(field.getAttribute("aria-describedby")))
        problems.push(`Field described by a missing element: ${name}`);
      if (field.getAttribute("aria-invalid") === "true" && !field.getAttribute("aria-describedby"))
        problems.push(`Invalid field without a linked message: ${name}`);
    }
    for (const button of document.querySelectorAll("form button:not([type])"))
      problems.push(`Form button without a type: "${button.textContent?.trim()}"`);
    return problems;
  });
}

const linkResults = new Map<string, number>();

/** Every internal link opens a page (after any redirect, such as to sign-in). */
export async function brokenLinks(page: Page, request: APIRequestContext, cacheKey: string) {
  // /download/android is proxied straight to the API, past the fetch fixture, so
  // the test server cannot answer it. download.spec.ts checks where it points.
  const hrefs = await page
    .locator('a[href^="/"]:not([href="/download/android"])')
    .evaluateAll((links) => [...new Set(links.map((link) => link.getAttribute("href")!))]);
  const problems: string[] = [];
  for (const href of hrefs) {
    const key = `${cacheKey} ${href}`;
    if (!linkResults.has(key)) linkResults.set(key, (await request.get(href)).status());
    const status = linkResults.get(key)!;
    if (status !== 200) problems.push(`Link ${href} answers ${status}`);
  }
  return problems;
}

/**
 * Targets are at least 24 × 24 CSS pixels (WCAG 2.5.8), with the standard's
 * exceptions: links inside a sentence, and smaller targets whose 24 px circle
 * touches no other target or the circle of another small target.
 */
export async function smallTargets(page: Page) {
  return page.evaluate((selector) => {
    type Target = { name: string; box: DOMRect; small: boolean };
    const targets: Target[] = [];
    for (const element of document.querySelectorAll<HTMLElement>(selector)) {
      if (!element.checkVisibility({ visibilityProperty: true })) continue;
      if (element.closest("[inert], [aria-hidden='true']")) continue;
      if (getComputedStyle(element).display === "inline" && element.tagName === "A") continue;
      let box = element.getBoundingClientRect();
      // A labelled checkbox, radio or file input is operated through its label too.
      const label = (element as HTMLInputElement).labels?.[0];
      if (element instanceof HTMLInputElement && label) {
        const labelBox = label.getBoundingClientRect();
        if (labelBox.width * labelBox.height > box.width * box.height) box = labelBox;
      }
      if (box.width === 0 || box.height === 0) continue;
      const name = element.getAttribute("aria-label") ?? element.textContent?.trim() ?? "";
      targets.push({
        name: `${element.tagName.toLowerCase()} "${name.slice(0, 40)}"`,
        box,
        small: box.width < 24 || box.height < 24,
      });
    }
    const centre = (box: DOMRect) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
    const distanceToBox = (point: { x: number; y: number }, box: DOMRect) =>
      Math.hypot(
        Math.max(box.left - point.x, 0, point.x - box.right),
        Math.max(box.top - point.y, 0, point.y - box.bottom),
      );
    return targets
      .filter((target) => target.small)
      .filter((target) => {
        const point = centre(target.box);
        return targets.some((other) => {
          if (other === target) return false;
          if (other.small) {
            const otherPoint = centre(other.box);
            return Math.hypot(point.x - otherPoint.x, point.y - otherPoint.y) < 24;
          }
          return distanceToBox(point, other.box) < 12;
        });
      })
      .map(
        (target) =>
          `Target smaller than 24 × 24 and too close to another: ${target.name} ` +
          `(${Math.round(target.box.width)} × ${Math.round(target.box.height)})`,
      );
  }, FOCUSABLE);
}
