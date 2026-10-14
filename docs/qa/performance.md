# Performance QA (W8)

These checks use the production Next.js standalone build with synthetic accounts and contract-validated fixture data. They never call Railway or modify shared records. Browser traffic is limited to the fixture server; authentication on the Next server uses `tests/fixtures/upstream.cjs`. No fixture preload is included in the production build.

## Commands and evidence

Use Node 24 and install the pinned development dependencies with `npm ci`.

| Check | Command | Evidence |
| --- | --- | --- |
| Strict budget checker, including missing measurements | `npm run test:performance:safety` | Console success; no browser required |
| Mobile Lighthouse and interaction samples | `npm run build && npm run test:performance` | `test-results/performance/summary.json`, 12 HTML/JSON Lighthouse reports and fixture server log |
| Slow response usability, desktop and phone | `PLAYWRIGHT_BROWSER=webkit npm run test:e2e -- tests/browser/performance-network.spec.ts` | Eight fixture browser verdicts; retained failure traces |

The Lighthouse command runs **on Linux CI only**. The CI job installs Chromium through `npx playwright install --with-deps chromium`; the script discovers that exact Playwright-managed executable. It does not need `CHROME_PATH`, and it refuses to run Lighthouse on macOS/Windows. The WebKit usability suite needs no Chromium installation. Do not run it alongside another suite using the main Playwright fixture ports 3002/3003. Lighthouse uses temporary ports and deletes its temporary browser profile afterward.

`RENIER_PERFORMANCE_ARTIFACTS` can override the Lighthouse output directory. Every run writes reports even when a budget fails. Upload the entire directory from CI using an `always()` artifact step, so a regression is reviewable. The job must fail if the command fails; do not use `continue-on-error`.

## WEB-PERF-01 budgets

The script measures Sign in, member Home, Orders and Book three times each with Lighthouse's mobile simulated network/CPU profile and a 390 × 844 viewport. Orders contains 20 records; Home displays actual fixture activity. It checks the final URL to avoid measuring the login page when a member session fails. The script explicitly clears the browser cache before each navigation; `disableStorageReset` retains the synthetic member session. Each run must report **LCP < 2500 ms** and **CLS < 0.1**, with finite numeric values. A missing audit fails. Three reports expose run variability; a failure is never hidden by a median or the Lighthouse overall score. Summary records include the exact Lighthouse version and resolved measurement settings.

TBT appears only as a diagnostic. A Lighthouse navigation has no representative user interactions and cannot establish INP. [Lighthouse's performance score includes TBT rather than INP](https://developer.chrome.com/docs/lighthouse/performance/performance-scoring).

The runner separately observes real keyboard/click Event Timing entries in Chromium for sign-in inputs/password visibility, Home/Orders search, the Orders filter, saved booking locations, booking step navigation/parcel typing and account-menu interactions. Every observed interaction must be **under 200 ms**. The observer uses its minimum 16 ms duration threshold; interactions shorter than that need not emit entries, so `performance.interactionCount` supplies explicit evidence when no entries exceed the threshold. Unsupported/missing interaction evidence fails. These samples run without Lighthouse CPU/network throttling and are labeled as synthetic responsiveness checks in the output.

**These samples do not establish field INP.** [INP measures interactions throughout a visit and evaluates real-user responsiveness](https://web.dev/articles/inp). Representative device visits and real-user 75th-percentile evidence remain required for the release acceptance in QA-PLAN.md. No Lighthouse/TBT verdict or fixture test should be entered as field INP acceptance.

## WEB-PERF-02 slow-response journeys

`performance-network.spec.ts` applies browser-independent route delays to all local requests: 562.5 ms latency, 1.6 Mbps per-response download completion time for documents/assets, and 750 kbps upload completion time. API requests receive the same latency before reaching the normal contract-validated fixtures; booking confirmation adds a held response to make busy-state and single-submit assertions observable. API fixture payloads do not receive a byte-rate download delay.

This is a deterministic **Fast 3G-style response-delay model**, not a native bandwidth emulator: downloads are buffered before delivery, concurrent transfers do not share an aggregate link, and streaming behavior is not reproduced. It works on WebKit without CDP. Actual network throttling on a real device remains manual release evidence.

Desktop and phone checks verify that sign-in shows a disabled progress button and sends one login; Home/Orders show loading states then real records, preserving search/filter input; and Book shows saved-address loading, retains parcel details across steps, shows a disabled submit during the held response and sends exactly one booking. Automatic browser guards fail uncaught errors, unexpected external traffic, broken assets and missing fixture API handlers.

## Current evidence

The budget checker and targeted ESLint/format checks pass locally. Linux Lighthouse measurements are pending CI execution. On 2026-10-14, `PLAYWRIGHT_BROWSER=webkit npm run test:e2e -- performance-network --workers=2` passed all eight desktop/phone checks in 38.9 seconds against the upgraded production build. Teardown waits for network idle before draining delayed handlers, preventing unfinished prefetch responses from contaminating the next test; no route errors are ignored. This document makes no claim about real devices, staging performance, production backend latency or field INP.
