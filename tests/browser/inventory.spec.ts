// Interaction inventory (docs/FRONTEND-TEST-PLAN.md section 5). For each page
// state: a reviewed aria snapshot of every landmark, heading and control
// (tests/browser/inventory/<project>/<state>.aria.yml), and the rules every
// control must follow. Accept an intended change with:
//   npm run test:e2e -- inventory --update-snapshots
// then update tests/browser/inventory/coverage.json and run
// npm run test:inventory-coverage. The snapshots are the reviewed WebKit
// inventory, compared on WebKit (locally and in CI); every browser checks the
// control rules.
import { test, expect } from "./support";
import {
  brokenLinks,
  markupProblems,
  smallTargets,
  unnamedControls,
  unreachableControls,
} from "./support/controls";
import { openState, pageStates } from "./inventory/states";

for (const state of pageStates)
  test(`${state.id} ${state.title} @inventory`, async ({
    page,
    context,
    api,
    guards,
    request,
    browserName,
  }, info) => {
    await openState(state, { page, context, api, guards });
    const body = page.locator("body");
    if (browserName === "webkit")
      await expect(body).toMatchAriaSnapshot({ name: `${state.id}.aria.yml` });
    const snapshot = await body.ariaSnapshot();
    const problems = [
      ...unnamedControls(snapshot),
      ...(await markupProblems(page)),
      ...(state.id === "FE-SHELL-06" ? [] : await brokenLinks(page, request, state.account ?? "")),
      ...(info.project.name === "mobile" ? await smallTargets(page) : []),
      ...(await unreachableControls(page)),
    ];
    expect(problems, "control rules").toEqual([]);
  });
