# QA run: 2026-10-14-owner-completion

State: IN PROGRESS — release acceptance blocked on CI infrastructure and owner-provided accounts/device evidence. The locally verified code was committed through `8b4aeb6`; final safeguard and record commits follow on the same PR. Source of truth `renier-express` remains `e160a3b`.

| Run context | Value |
| --- | --- |
| Website branch / PR | `feature/qa-automation`, [PR #2](https://github.com/WatIsGameDev/RenierExpressWeb/pull/2), base `main` |
| Source backend/app commit | `e160a3b`; upstream fetch shows no newer main commits |
| Date / timezone | 2026-10-14, Asia/Manila |
| Local environment | macOS, Node 24.21.0, Playwright 1.63.0, WebKit Desktop Safari + iPhone 13 emulation |
| Fixture URL / flags | `http://localhost:3002`, fixture-only backend, same-day on for fixture checks, push off |
| Live execution | NOT RUN: designated accounts unavailable; preflight refuses to start without Member A |
| Staging writes | None; no staging requests or data mutations |
| CI environment | Ubuntu 24.04 pinned; no runner allocated due GitHub billing/spending limit |
| Owner contacts | Unavailable placeholder; owner will supply real contacts |

The following table is **release-case acceptance**, not a count of individual browser tests. A case requiring live/cross-client/manual evidence remains SKIP even when its fixture checks pass. The performance case is SKIP because infrastructure prevented execution; the CI job failure is recorded separately. PASS does not establish unrun layers.

| Case ID | Verdict | Notes | Defect link |
| --- | --- | --- | --- |
| WEB-AUTH-01 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-AUTH-02 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-AUTH-03 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-AUTH-04 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-AUTH-05 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-AUTH-06 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-AUTH-07 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-AUTH-08 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-AUTH-09 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-AUTH-10 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-AUTH-11 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-ACC-01 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-ACC-02 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-ACC-03 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-ACC-04 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-ACC-05 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-ACC-06 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-ACC-07 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-ORD-01 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-ORD-02 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-ORD-03 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-ORD-04 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-ORD-05 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-BOOK-01 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-BOOK-02 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-BOOK-03 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-BOOK-04 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-BOOK-05 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-BOOK-06 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-BOOK-07 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-BOOK-08 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-BOOK-09 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-SAME-01 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-SAME-02 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-SAME-03 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-SAME-04 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-SAME-05 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-DET-01 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-DET-02 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-DET-03 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-DET-04 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-DET-05 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-DET-06 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-DET-07 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-DET-08 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-ADDR-01 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-ADDR-02 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-ADDR-03 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-ADDR-04 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-NOTIF-01 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-NOTIF-02 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-NOTIF-03 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-NOTIF-04 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-NOTIF-05 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-CONT-01 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-CONT-02 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-CONT-03 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-CONT-04 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-CONT-05 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-CONT-06 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-RES-01 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-RES-02 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-RES-03 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-RES-04 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-SEC-01 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-SEC-02 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-SEC-03 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-SEC-04 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-SEC-05 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-SEC-06 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-SEC-07 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-SEC-08 | PASS | Production npm audit: zero vulnerabilities. Five development-only lint-chain findings remain documented. | — |
| WEB-SEC-09 | PASS | Built browser asset boundary check PASS on 33 assets; configured server-only values are never printed. | — |
| WEB-A11Y-01 | PASS | Verified in local fixture/unit checks; see automated totals below. | — |
| WEB-A11Y-02 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-A11Y-03 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-A11Y-04 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-A11Y-05 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-BRW-01 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-BRW-02 | SKIP | Live/manual acceptance pending owner accounts/data/devices; local fixture passes do not replace this layer. | — |
| WEB-PERF-01 | SKIP | Linux performance job never started because Actions billing is blocked; no measured budgets. | — |
| WEB-PERF-02 | SKIP | 8/8 synthetic WebKit delayed-response journeys PASS; real network/device acceptance remains unverified. | — |

| Verdict | Total |
| --- | --- |
| PASS | 26 |
| FAIL | 0 |
| SKIP | 56 |
| ERR | 0 |
| Total | 82 |

| Automated evidence | Result |
| --- | --- |
| Lint, formatting, types, build | PASS |
| Unit/component tests | 384/384 PASS including 10 offline cleanup safeguards |
| Full WebKit fixture run | 529 PASS, 215 SKIP, 0 FAIL; 212 visual skips reserved for CI and 3 existing functional skips |
| Interaction coverage | 822/822 overall, 625/625 P1 (100%) |
| Library branches | 346/381 (90.81%) |
| Feature helper branches | 91/91 (100%); booking drafts 76/76 (100%) |
| Live runner safety | 8/8 PASS plus 10 offline cleanup regressions; 26 discovered browser cases; no staging execution |
| Performance model | 8/8 desktop/phone WebKit journeys; Lighthouse budget self-test PASS |
| Runtime configuration | 10/10 PASS |
| Production dependency audit | 0 vulnerabilities |
| Development dependency audit | 5 high through braces/micromatch/fast-glob/Next ESLint; no patched braces release |
| Accessibility | No serious/critical or moderate/minor axe findings; documented exempt logotype |
| Visual references / Linux measurements | Not generated; CI never started |

Known open website S1/S2 defects from this local run: none. Live/device behavior is unknown until executed. Dependency-advisory severity is recorded separately; no unsupported website exploit severity is assigned. No cosmetic defect is silently accepted.

Reports/traces/screenshots remain outside the repository in ignored local outputs or external CI artifacts. CI produced no artifacts because it never obtained a runner.

- [PR CI attempt](https://github.com/WatIsGameDev/RenierExpressWeb/actions/runs/38531187554)
- [Explicit visual-baseline attempt](https://github.com/WatIsGameDev/RenierExpressWeb/actions/runs/38531334394)
- Local reports: ignored `coverage/` and `test-results/`; no shared external report URL yet.
- Owner setup: [OWNER-SETUP.md](../OWNER-SETUP.md)
- Manual/cross-client worksheet: [cross-client-acceptance.md](../cross-client-acceptance.md)

Release gate: **NOT MET**. Linux CI/visual/performance, required live/manual P1 cases and owner sign-off remain pending. Keep same-day disabled for deployment until Phase 5/7 acceptance passes.

Owner sign-off: **PENDING** — no PASS, name or acceptance date has been invented.
