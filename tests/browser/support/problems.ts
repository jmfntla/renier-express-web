// Problems found during a test (unhandled API calls, page errors, console errors,
// unexpected hosts). The guards fixture fails the test if any were reported.
import type { BrowserContext } from "@playwright/test";

const problems = new WeakMap<BrowserContext, string[]>();

export function reportProblem(context: BrowserContext, problem: string) {
  const list = problems.get(context) ?? [];
  list.push(problem);
  problems.set(context, list);
}

export function takeProblems(context: BrowserContext) {
  const list = problems.get(context) ?? [];
  problems.delete(context);
  return list;
}
