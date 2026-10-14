# QA run: <date>-<run-id>

State: IN PROGRESS / DONE. This record describes the layers actually run; fixture passes do not establish live-backend or cross-client acceptance.

| Run context | Value |
| --- | --- |
| Website branch and commit | |
| `renier-express` source commit | |
| Date and time (Asia/Manila) | |
| Environment and URL | Fixture / staging / deployed |
| Node, Playwright and browser versions | |
| OS, desktop and phone project sizes | |
| Feature flags | Same-day, push |
| Layers run | L1–L6, as applicable |
| Account types and data manifest | No passwords or tokens |
| Live writes authorized | No / owner authorization reference |

| Case ID | Verdict (PASS / FAIL / SKIP / ERR) | Notes and evidence | Severity (S1–S4 for FAIL) | Defect link |
| --- | --- | --- | --- | --- |
| WEB-… | | | | |

| Verdict | Total |
| --- | --- |
| PASS | |
| FAIL | |
| SKIP | |
| ERR | |
| Total | |

| Open defects by severity | Total | Release decision or reason |
| --- | --- | --- |
| S1 Blocker | | |
| S2 Major | | |
| S3 Minor | | |
| S4 Cosmetic | | |

| Coverage (FE3 / FE8) | Covered / total | Percentage |
| --- | --- | --- |
| Interaction controls, all | | |
| Interaction controls, P1 | | |
| `src/lib/**` branches (target ≥90%) | | |
| Feature `.ts` helper branches (target ≥90%) | | |
| Booking draft branches (target 100%) | | |

Reports and screenshots belong in CI artifacts or a shared folder, outside the repository. Record accessible links and their retention/expiry here.

- Playwright HTML report: <link>
- Traces, screenshots and visual diffs: <link>
- Unit/branch coverage report: <link>
- Moderate/minor axe findings: <none or report link and disposition>
- Flaky tests (including successful retries): <none or defect links>
- Unrun cases and cleanup evidence: <notes>

Release gate from QA-PLAN.md section 7: <met / not met, with reasons>.

Owner sign-off: <name, date, PASS / refused / pending, accepted S3 defects>.
