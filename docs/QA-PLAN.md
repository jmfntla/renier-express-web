# QA test plan

How to test the Renier Express member website so that a release can be trusted. It covers what "quality" means here, the layers of testing, the environments and data, every test case by area, how results are recorded, and the gate a release must pass.

Status and progress live in [PLAN.md](PLAN.md) (Phase 8). This file is the plan itself.

## 1. What quality means for this website

The website is the member side of `renier-express` in a browser. A release is good when:

1. **It matches the system.** Every member feature works as in the mobile app, against the same backend, with the same rules, statuses and messages. Data entered on one client appears correctly on the other.
2. **It is correct under failure.** Lost responses, outages, expired sessions, offline use and double clicks never create duplicate orders, lose input or show invented data.
3. **It is secure.** Members see only their own data. Sessions stay in HttpOnly cookies. Only allow-listed backend calls are possible.
4. **It is accessible.** WCAG 2.2 AA: keyboard, screen readers, zoom, reduced motion, contrast.
5. **It works where members are.** Safari, Chrome, Edge and Firefox on desktop; Safari on iPhone and Chrome on Android; widths from 320 px.
6. **It is fast enough.** Pages load and respond quickly on a phone connection.
7. **Its words are right.** Copy follows AGENTS.md, and help and legal content matches what the backend does.

## 2. Test layers

| Layer | What runs | Tool | Data | When |
| --- | --- | --- | --- | --- |
| L1 Static | Lint, formatting, strict types, build | ESLint, Prettier, TypeScript, Next | None | Every change |
| L2 Unit and contract | Validation rules, route allowlist, adapter security, helpers, and every backend call checked against the backend's Swagger snapshot | Vitest (`npm test`) | In memory | Every change |
| L3 Fixture browser | Every page and flow in a real browser against mocked API responses, desktop and phone sizes | Playwright (`npm run test:e2e`) | Fixtures | Every change |
| L4 Live API | The website's own server against Railway staging with test accounts. Read-only by default; write cases are opt-in | Playwright `live` project (to build, section 8) | Staging | Daily, after backend changes, before release |
| L5 Cross-client | The same account used on the website, the mobile app and the admin app, checking that each sees the other's changes | Manual script (section 5.12) | Staging | Before release, after backend changes |
| L6 Non-functional | Accessibility, security, performance, browser and device coverage | axe, VoiceOver, Lighthouse, real devices, manual | Fixtures and staging | Before release |

Each layer catches what the one before it cannot. Fixture tests prove the website's behaviour, but not that the backend agrees: only L4 and L5 do.

## 3. Environments and test data

| Environment | Used by | Notes |
| --- | --- | --- |
| Fixture server (port 3002) | L3 | Started by Playwright. A test-only preload answers `/me` for `api.example.invalid`; pages mock the rest. Never reaches a real backend. |
| Local preview (port 3001) against staging | L4, L5, L6 | `npm run build && npm start` with `.env.local` pointing at `https://renier-api-staging.up.railway.app`. |
| Deployed website (later) | Release smoke | Same checks as L4, read-only, against the public URL. |

**Test accounts** on staging (the owner creates them and keeps the passwords outside the repository):

| Account | Purpose |
| --- | --- |
| Member A, approved, email confirmed | Most live cases |
| Member B, approved | Ownership checks (A must not see B's orders or addresses) |
| Member C, pending approval, email unconfirmed | Pending page, email confirmation |
| Member D, rejected; Member E, suspended | Account status pages |
| Rider (on the app) and admin (on the app) | Cross-client checks and same-day pickup |

**Test data:** orders for Member A in each state come from the backend's seeder (`cd ../renier-express/qa && npm run seed -- --stage out_for_delivery`), which writes a manifest and removes everything with `--teardown`. Anything a website test creates is labelled with its run ID (for example item description `QA <run-id>`) and removed at the end of the run: bookings cancelled, addresses deleted, email changes cancelled.

**Rules:** writes to staging only with the owner's go-ahead for that run. Never point write cases at production. Never commit credentials; live tests read them from environment variables.

## 4. Verdicts and severity

The same verdicts as the backend's QA suite:

| Verdict | Meaning |
| --- | --- |
| PASS | Every check in the case held. |
| FAIL | The website behaved wrongly. A defect. |
| SKIP | The case could not run (missing account, data or permission to write). Not a pass. |
| ERR | The test itself broke. Fix the test before trusting the run. |

The WebKit baseline is empty and W1 is DONE. Every failure is a FAIL until shown to be a test ERR; successful retries remain flaky failures in CI.

| Severity | Meaning | Example |
| --- | --- | --- |
| S1 Blocker | Data loss, security hole, duplicate orders, or members cannot sign in or book | A member sees another member's order |
| S2 Major | A feature is broken or wrong with no reasonable workaround | Reschedule saves the wrong date |
| S3 Minor | Works, but confusing or wrong in a small way | Wrong status colour |
| S4 Cosmetic | Layout or wording only | Misaligned button on one width |

## 5. Test cases

IDs are `WEB-<area>-<nn>`. **How:** F = fixture browser (L3), U = unit (L2), L = live (L4), X = cross-client (L5), M = manual. **Writes:** whether the live version changes staging data. **Now:** the existing automated test, or "gap" if none exists yet. P1 cases block a release.

### 5.1 Sign-in and account status (AUTH)

| ID | Case | How | Writes | P | Now |
| --- | --- | --- | --- | --- | --- |
| WEB-AUTH-01 | Sign in with valid details lands on Home; wrong password shows the backend message; fields validate | F, L | No | P1 | auth.spec |
| WEB-AUTH-02 | Admin and rider accounts are refused with "use the mobile app" | U, L | No | P1 | adapter.test |
| WEB-AUTH-03 | Every member page sends signed-out visitors to sign-in with the exact safe return path | F, L | No | P1 | auth.spec (exact returnTo for every guarded page), keyboard-journeys.spec (form sign-in return) |
| WEB-AUTH-04 | Registration with ID photo: local JPEG conversion, upload, validation, uncertain-result lock | F | No | P1 | registration-recovery.spec |
| WEB-AUTH-05 | Registration with invite code, including invalid code and prefill from a link | F, L | No (invalid code) | P1 | registration-recovery.spec |
| WEB-AUTH-06 | Registration requires agreeing to the Terms and Privacy Policy | F | No | P2 | registration-recovery.spec |
| WEB-AUTH-07 | Password reset: code request, wrong code, weak password, success, sign in with new password | F, L | Yes | P1 | auth.spec |
| WEB-AUTH-08 | Pending account sees Pending approval and Profile only; "Check status" updates after approval | F, L, X | No | P1 | account-status.spec (Check status after approval) |
| WEB-AUTH-09 | Rejected account sees the reason; suspended account is refused | F, L | No | P2 | account-status.spec |
| WEB-AUTH-10 | Sign out clears the cookie, other tabs and Back navigation | F | No | P1 | session-tabs.spec |
| WEB-AUTH-11 | Session expiry mid-task returns to sign-in without losing the return path | F, L | No | P2 | route-recovery.spec |

### 5.2 Account and profile (ACC)

| ID | Case | How | Writes | P | Now |
| --- | --- | --- | --- | --- | --- |
| WEB-ACC-01 | Edit name and mobile number with the shared rules; lost response locks until checked | F, L | Yes | P1 | profile-validation.spec |
| WEB-ACC-02 | Change email: code to new address, wrong code, confirm, cancel, pending state on load | F, L | Yes | P1 | profile-validation.spec |
| WEB-ACC-03 | Change password: strong rule, wrong current password, other devices signed out | F, L, X | Yes | P1 | profile-validation, session-tabs |
| WEB-ACC-04 | Email confirmation reminder shows only when unconfirmed; code, resend and cooldown | F, L | Yes | P2 | email-confirmation.spec |
| WEB-ACC-05 | Profile photo: preview, cancel, save, invalid file, expired photo link | F, L, X | Yes | P2 | avatar-upload, profile-overview |
| WEB-ACC-06 | Profile counts match the member's orders (total exact, by status from recent orders) | F, L | No | P2 | profile-overview.spec |
| WEB-ACC-07 | Onboarding guide shows once after approval and is remembered across devices | F, L, X | Yes | P2 | onboarding-offline.spec |

### 5.3 Home and orders (ORD)

| ID | Case | How | Writes | P | Now |
| --- | --- | --- | --- | --- | --- |
| WEB-ORD-01 | Home shows ongoing and recent orders grouped by the backend's closed statuses | F, L | No | P1 | customer-queries.spec |
| WEB-ORD-02 | Orders: All pages through every order; search by reference, recipient and address | F, L | No | P1 | customer-queries.spec |
| WEB-ORD-03 | Ongoing, Delivered and Cancelled filters, paging, and the 200-order note | F, L | No | P2 | customer-queries.spec |
| WEB-ORD-04 | Load errors show retry, never a false empty state | F | No | P1 | customer-queries.spec |
| WEB-ORD-05 | Same orders, statuses and dates as the mobile app for the same account | X | No | P1 | manual |

### 5.4 Booking (BOOK)

| ID | Case | How | Writes | P | Now |
| --- | --- | --- | --- | --- | --- |
| WEB-BOOK-01 | Scheduled booking with saved addresses, without and with COD, shows server totals | F, L | Yes | P1 | shipping.spec |
| WEB-BOOK-02 | Field rules match the backend (phone, name, address and description lengths, COD limit) | U, F | No | P1 | input-rules.test, shipping.spec |
| WEB-BOOK-03 | Pickup and delivery at the same place are stopped before review | U, F, L | No | P1 | shipping.spec |
| WEB-BOOK-04 | Parcel details: all three sides or none, limits, review, sent with booking, shown on order | U, F, L | Yes | P2 | shipping.spec |
| WEB-BOOK-05 | Capacity full and quote or cutoff changes require another review | F | No | P1 | shipping.spec |
| WEB-BOOK-06 | Lost booking response never resends; "Check your orders" leads to the result | F | No | P1 | shipping.spec |
| WEB-BOOK-07 | Map search, map click, current location and coverage on a real Google key | L (maps-live), M | No | P1 | maps-live.spec (opt-in) |
| WEB-BOOK-08 | Saving pickup and recipient addresses from the confirmation | F, L | Yes | P2 | shipping.spec |
| WEB-BOOK-09 | A website booking appears correctly in the mobile app and the admin app | X | Yes | P1 | manual |

### 5.5 Same-day pickup (SAME)

| ID | Case | How | Writes | P | Now |
| --- | --- | --- | --- | --- | --- |
| WEB-SAME-01 | Option is closed after the daily cutoff | F | No | P2 | intraday.spec |
| WEB-SAME-02 | No rider nearby: backend refusal shown, draft kept, scheduled choice available | F, L | No | P1 | intraday.spec |
| WEB-SAME-03 | Accepted by rider: waiting state, deadline, then accepted | F, L, X | Yes | P1 | intraday.spec |
| WEB-SAME-04 | Declined or expired: pickup moves to tomorrow with the right dates | F, L, X | Yes | P1 | intraday.spec |
| WEB-SAME-05 | Lost same-day response never resends | F | No | P1 | intraday.spec |

### 5.6 Order detail and actions (DET)

| ID | Case | How | Writes | P | Now |
| --- | --- | --- | --- | --- | --- |
| WEB-DET-01 | Detail shows sender, recipient, dates, parcel, payment and history with the app's status colours | F, L | No | P1 | order-evidence.spec |
| WEB-DET-02 | Tracking: rider and last location while out for delivery; hidden when closed or access lost | F, L, X | No | P1 | order-tracking.spec |
| WEB-DET-03 | Delivery estimate shows an arrival time from when it was calculated | U, F, L | No | P2 | parcel-and-estimate.test |
| WEB-DET-04 | Pickup and delivery proof: photo, signature, viewer, expired link refresh | F, L | No | P2 | order-evidence.spec |
| WEB-DET-05 | Cancel: allowed statuses only, fresh status check, uncertain result reconciles | F, L | Yes | P1 | order-actions.spec |
| WEB-DET-06 | Reschedule: delivery date, pickup effect, capacity, server-confirmed dates | F, L, X | Yes | P1 | order-actions.spec |
| WEB-DET-07 | Rating: only when allowed, once, saved and shown | F, L | Yes | P2 | order-actions.spec |
| WEB-DET-08 | Opening another member's order ID shows no data | L | No | P1 | gap (live) |

### 5.7 Saved addresses (ADDR)

| ID | Case | How | Writes | P | Now |
| --- | --- | --- | --- | --- | --- |
| WEB-ADDR-01 | Add, edit and delete pickup and recipient addresses with the shared rules | F, L, X | Yes | P1 | shipping.spec |
| WEB-ADDR-02 | Lost responses on create, edit and delete reconcile without repeating | F | No | P1 | shipping.spec |
| WEB-ADDR-03 | Older addresses that break today's rules still open for editing | U, L | No | P3 | input-rules.test |
| WEB-ADDR-04 | Search within a category | F | No | P3 | shipping.spec |

### 5.8 Notifications (NOTIF)

| ID | Case | How | Writes | P | Now |
| --- | --- | --- | --- | --- | --- |
| WEB-NOTIF-01 | Bell opens the floating inbox over the current page; alignment and dismissal rules | F | No | P1 | notification-panel.spec |
| WEB-NOTIF-02 | Read, mark all, delete, clear all, paging; unread dot updates | F, L | Yes | P1 | notification-delete, customer-queries |
| WEB-NOTIF-03 | Status changes made by the rider or admin arrive in the website inbox | X | Yes | P1 | manual |
| WEB-NOTIF-04 | Preferences change one channel and persist, and match the app | F, L, X | Yes | P2 | preferences.spec |
| WEB-NOTIF-05 | Old `/member/notifications` links open Home with the inbox | F | No | P3 | notification-panel.spec |

### 5.9 Content and navigation (CONT)

| ID | Case | How | Writes | P | Now |
| --- | --- | --- | --- | --- | --- |
| WEB-CONT-01 | Help, guidelines, terms, privacy and contact pages load and link to each other | F | No | P2 | auth.spec |
| WEB-CONT-02 | No non-working contact details anywhere | F | No | P1 | auth.spec |
| WEB-CONT-03 | Content matches what the backend does (fees, cutoff, reset, same-day) | M | No | P2 | manual review |
| WEB-CONT-04 | Copy rules: no decorative subtitles, development notes or "use the app" text | M | No | P3 | manual review |
| WEB-CONT-05 | Navbar, account menu and logo follow WEBSITE-DESIGN-REQUIREMENTS.md | F, M | No | P1 | website-navigation.spec |
| WEB-CONT-06 | Missing pages and route errors recover without losing the session | F | No | P2 | route-recovery.spec |

### 5.10 Resilience (RES)

| ID | Case | How | Writes | P | Now |
| --- | --- | --- | --- | --- | --- |
| WEB-RES-01 | Offline: notice, read-only loaded detail, nothing sent, no replay on reconnect | F | No | P1 | onboarding-offline.spec |
| WEB-RES-02 | Backend outage shows a retry, never invented data | F, L | No | P1 | route-recovery, customer-queries |
| WEB-RES-03 | Double clicks and repeated submits send one request | F | No | P1 | several specs |
| WEB-RES-04 | Two tabs: sign-out and password change propagate | F | No | P2 | session-tabs.spec |

### 5.11 Security (SEC)

| ID | Case | How | Writes | P | Now |
| --- | --- | --- | --- | --- | --- |
| WEB-SEC-01 | Only allow-listed backend routes and query parameters are reachable | U | No | P1 | customer-routes, adapter |
| WEB-SEC-02 | Every backend call exists and sends only accepted fields | U | No | P1 | contracts.test |
| WEB-SEC-03 | CSP, security headers and no-store on every response | F, L | No | P1 | security.spec |
| WEB-SEC-04 | Session cookie is HttpOnly, Secure (HTTPS) and SameSite; no tokens in localStorage or sessionStorage | U, F, L | No | P1 | adapter.test, account-status.spec (storage scan); HTTPS cookie flags remain unit-verified |
| WEB-SEC-05 | Writes from another origin are refused | U | No | P1 | adapter.test |
| WEB-SEC-06 | Member B cannot read or change Member A's orders or addresses | L | No | P1 | gap (live) |
| WEB-SEC-07 | Text with HTML or script in names, addresses and notes is shown as text | F | No | P1 | untrusted-text.spec |
| WEB-SEC-08 | `npm audit` has no high or critical issue in production dependencies | M | No | P2 | PASS: production audit 2026-10-14 reports 0 after remediation; development-only findings recorded in PLAN.md |
| WEB-SEC-09 | Server-only settings do not appear in the browser bundle | U, M | No | P2 | npm run test:client-boundary; checks built assets without printing configured values |

### 5.12 Cross-client script (X)

Run with Member A on the website and in the mobile app, with the rider and admin apps on hand:

1. Book on the website. It appears in the app's Orders and in the admin order list with the same reference, dates, parcel details and totals.
2. Admin confirms, batches and assigns; rider starts. Each status shows on the website (order page and inbox) within a minute.
3. Rider sends location. Website tracking shows the rider and a recent position.
4. Rider completes with proof. Website shows delivered, proof and a rating option. Rate on the website; it shows in the app.
5. Add an address in the app. It appears on the website, and the reverse.
6. Change a notification preference on the website. The app shows the same setting.
7. Finish onboarding on the website. The app does not show it again.
8. Change the password on the website. The app session ends.

### 5.13 Accessibility, browsers and performance (L6)

| ID | Case | How | P | Now |
| --- | --- | --- | --- | --- |
| WEB-A11Y-01 | Automated axe scan of every page and dialog state: no serious or critical issue | F | P1 | accessibility.spec (all 53 states) |
| WEB-A11Y-02 | Every flow in this plan can be done with the keyboard alone, with visible focus | F, M | P1 | keyboard-journeys.spec (eight core journeys), inventory.spec (control reachability); map creation: location-picker.test; full manual keyboard acceptance remains |
| WEB-A11Y-03 | VoiceOver on macOS Safari and iOS: sign in, book, track, cancel, inbox | M | P1 | gap |
| WEB-A11Y-04 | 200% zoom and 320 px width: no lost content or sideways scrolling | F, M | P2 | accessibility.spec (320 CSS px reflow in all states); actual zoom remains manual |
| WEB-A11Y-05 | Reduced motion respected; status colours and text meet AA contrast | F, M | P2 | accessibility.spec (reduced motion and axe contrast), auth.spec; logotype exception in PLAN.md; manual visual checks remain |
| WEB-BRW-01 | Desktop Safari, Chrome, Edge and Firefox (latest): the P1 cases' happy paths | M | P1 | gap |
| WEB-BRW-02 | iPhone Safari and Android Chrome: sign in, book with map, track, inbox | M | P1 | gap |
| WEB-PERF-01 | Lighthouse (mobile) on Sign in, Home, Orders and Book: LCP under 2.5 s, CLS under 0.1, INP under 200 ms | F, M | P2 | Linux fixture Lighthouse runner and Event Timing samples; CI measurements and field INP pending |
| WEB-PERF-02 | Usable with throttled "Fast 3G": loading states show, nothing times out | F, M | P3 | performance-network.spec (8 desktop/phone checks); synthetic per-response model, actual network/device acceptance pending |

## 6. When each layer runs

| Moment | Runs |
| --- | --- |
| Every commit and pull request | L1, L2, L3 (CI jobs configured for Chromium and WebKit; locally WebKit only) |
| Daily on `dev`, and before merging to `main` | L4 read-only against staging |
| After `renier-express` changes | `npm run contracts:update`, then L2, L4 read-only and the cross-client script items the change touches |
| Before a release | Everything: L4 with writes, L5, L6, the device matrix, then sign-off |
| After deploying | Read-only L4 smoke against the public URL |

## 7. Release gate

A release can go out when all of these hold:

1. L1 to L3 pass on the required browsers, with no known failures or flaky retries.
2. Every P1 case is PASS on its live or manual layer, with none left SKIP.
3. No open S1 or S2 defect. Any S3 left open is listed in the run record with a reason.
4. Axe shows no serious or critical issue, and the VoiceOver walkthrough passes.
5. The cross-client script passes end to end.
6. The run record (section 9) is committed, and the owner signs it off.

## 8. Work needed to run this plan

| ID | Work | Why | Size |
| --- | --- | --- | --- |
| W1 | Use shared `tab()` for WebKit, real fixture token rotation for cookie tests, and skip Notification API cases only where unsupported | Keep every WebKit failure actionable | S |
| W2 | Stop the occasional load timeouts in `intraday` and `shipping` (wait on the specific response instead of fixed timing, or limit workers) | Unhandled calls and missing readiness waits must fail visibly | S |
| W3 | Build the L4 `live` Playwright project: `npm run test:live`, accounts from `QA_*` environment variables, read-only by default and writes only with `LIVE_ALLOW_WRITES=true`, every created record labelled with the run ID and cleaned up | Fixtures cannot prove the backend agrees | M |
| W4 | Add `@axe-core/playwright` and scan each page and dialog state in the fixture suite | WEB-A11Y-01 | S |
| W5 | Add the missing fixture cases: AUTH-06, AUTH-08 polling, AUTH-09, SEC-07, and a storage scan for SEC-04 | Close the gaps in section 5 | S |
| W6 | Add a WebKit job to CI next to Chromium | Members on iPhone and Mac use WebKit | S |
| W7 | Run-record template and results folder (section 9) | Evidence a release can point to | S |
| W8 | Lighthouse script with the budgets in WEB-PERF-01 | Performance regressions show up | S |

Order: W1, W2, W7, then W3 (needs accounts from the owner), then W4 to W6 and W8.

## 9. Recording results

Each run of record is a file `docs/qa/runs/<date>-<run-id>.md` with:

- the website commit, the `renier-express` commit, the environment and browser versions;
- a table of case ID, verdict, and notes (with a defect link for each FAIL);
- the Playwright HTML report and screenshots attached to the run (CI artifacts or a shared folder, not the repository);
- the totals by verdict and severity, interaction coverage (all/P1) and unit branch coverage (FE8), and the sign-off line.

Use [docs/qa/runs/TEMPLATE.md](qa/runs/TEMPLATE.md). W7 is DONE; item statuses and exact evidence remain in PLAN.md.

**Defects:**
- Website defects go in GitHub issues on `WatIsGameDev/RenierExpressWeb`, titled with the case ID and severity.
- Backend or app defects go to `jmfntla/renier-express`, and are added to PLAN.md's findings.
- Each defect records the steps, expected and actual result, account type (never the password), environment and evidence.

## 10. Who does what

| Role | Responsibilities |
| --- | --- |
| Owner | Create and hold the staging test accounts; allow write runs; run the rider and admin side of the cross-client script; decide on S3 defects; sign off releases; provide real support contacts. |
| Developer | Build and maintain the automated layers (W1 to W8), run them, write run records, file defects, fix website defects. |
| Testers (optional) | Device, browser and VoiceOver passes; exploratory testing around new features. |

Owner account/data/device setup and execution commands are documented in [OWNER-SETUP.md](qa/OWNER-SETUP.md). Manual and cross-client results must be recorded in [cross-client-acceptance.md](qa/cross-client-acceptance.md); missing evidence remains SKIP.
