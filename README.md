# Renier Express customer website

Standalone Next.js/React/TypeScript customer client of the existing Renier Express Nest API. The Flutter app and shared backend remain in the sibling repository.

## Run

Use Node 24 LTS (`.nvmrc`). From this directory:

```powershell
npm ci
Copy-Item .env.example .env.local
npm run dev
```

Open http://localhost:3001. Do not overwrite an existing local environment file.
`RENIER_API_BASE_URL` is the explicit HTTPS origin of the existing API. `WEB_ORIGIN` must match the browser origin exactly. Local HTTP is limited to localhost/127.0.0.1; public origins require HTTPS.
No database credentials, JWT signing secrets or mobile environment files belong here.

## Implemented in this milestone

- Optional three-step delivery guide with per-account browser completion; offline notice and read-only loaded order details with no queued writes. See [member recovery and push handoff](docs/MEMBER-RECOVERY-AND-PUSH.md).

- Floating notification inbox from the navbar bell, with existing read/delete/paging controls and responsive dismissal; legacy inbox URLs open the panel on Home. Logo navigation preserves member sessions; Help account/sign-in shortcuts removed.
- Branded missing-page and route-error recovery, full-document retry and guarded navigation back to Orders; outage/recovery behavior covered by desktop/mobile browser fixtures.
- Sign-in, team-assisted password recovery, invite/photo registration, pending approval checks and rejected account handling.
- Server-side member guards and an allowlisted same-origin adapter; access token in an HttpOnly cookie.
- Paged order search, structured tables and order detail/history with sender/attempt fields, cached ETA, scoped rider tracking/deferred map, signed proof viewer, cancellation/rescheduling and ratings. B01 adds status filters, home totals/previews and global unread counts behind a default-off deployment flag.
- Personal details, email/password changes, and notification inbox actions.
- Profile avatar selection, local JPEG preview/resize, authenticated upload/save and signed photo refresh; live storage acceptance remains.
- Concise member-facing layouts using the mobile brand tokens and local fonts.

This is not yet ready for customer release. Scheduled booking, saved addresses, Maps selection, notification preferences and advanced detail actions are implemented with fixture verification. Live Maps/storage/booking/address/rider acceptance, broader backend action concurrency, same-day shared/mobile rollout, browser push and deployed home statistics remain.
Approved terms/privacy and verified support contacts are owner-confirmed release requirements. Their routes show unavailable states; no placeholder contacts or invented policies are published. The registration checkbox confirms information accuracy; it is not approved legal consent.
No live-account or mobile cross-client acceptance is claimed.

## Checks

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm start
```

Browser tests start a separate built server on port 3002. A test-only Node preload supplies synthetic /me responses exclusively for api.example.invalid; browser routes supply synthetic customer data. The preload is never imported by production code. Fixtures are confined to tests and no real accounts are created.
`npm start` runs the generated standalone server, not `next start`. It defaults to port 3001; after a build, use `npm start -- --port 3101` or set `PORT` when a different local/provider port is required. When present, `.env.local` supplies local preview configuration without overriding supplied Railway/runtime values. The build copies the matching static and public assets beside that server.
On Windows, `npm run test:e2e` stores transient Playwright profiles, traces, screenshots and results in `D:\RenierExpress\website-test-artifacts`, not C:. Override that root with `RENIER_WEB_TEST_ARTIFACT_ROOT` when needed. Linux CI retains the local `test-results` default. This does not move the application source or production release artifacts.
If Playwright's browser download is unavailable and Chrome is installed:

```powershell
$env:PLAYWRIGHT_CHANNEL = 'chrome'
npm run test:e2e
```

The default test browser is Chromium, including mobile viewport emulation; this does not constitute Safari/iOS device testing.
Stop the existing website server before starting another on port 3001.

## Handoff

Read `../PLANFORAGENTS.md`, `AGENTS.md`, `docs/IMPLEMENTATION-STATUS.md` and `docs/API-CONTRACTS.md`.
Always update the master plan before and after planned work.
The website is an independent Git repository; changes are currently uncommitted.

`src/app` owns routes, `src/features` member features, `src/components` shared UI, `src/lib/server` the adapter, and `src/styles/tokens.css` the mobile palette.
Fonts are served locally through Fontsource. Retain their packaged licenses if extracting assets.

## B01 rollout and documentation

Leave `RENIER_API_QUERY_V1=false` until the sibling backend query additions have been deployed and verified on the configured shared API. Set it to `true` in the website server environment and restart only after that verification. Without it, existing order search works and the new data surfaces remain disabled. The flag does not enable a demo mode.

- [Feature parity](docs/FEATURE-PARITY.md): every F01-F33 feature and remaining work.
- [Deployment](docs/DEPLOYMENT.md): contract rollout, runtime setup, release gates and rollback.
- [Design QA](docs/DESIGN-QA.md): rendered fixture evidence and untested devices.
- [API contracts](docs/API-CONTRACTS.md): requests, ownership, gate and invalidation rules.
- [Implementation status](docs/IMPLEMENTATION-STATUS.md): exact verification and next work.
- [Newer mobile/backend parity](docs/NEWER-MOBILE-PARITY.md): member-facing comparison against `renier-express` `872fd0f`, implemented gaps and backend-main divergence.

## Profile recovery

Unconfirmed profile/email saves pause further account-form writes and offer a read-only check of saved details. An uncertain password change clears the password form and directs the member to sign in again. Validation failures still allow correction. The lock is local to the mounted page; backend concurrency and live persistence acceptance remain. See [API contracts](docs/API-CONTRACTS.md) for exact recovery limits.

## Shipping and preferences

Approved members can use `/member/saved-addresses`, `/member/bookings/new` and `/member/notification-preferences`. These use existing shared API endpoints and do not require the B01 flag. New address selection requires a Google key authorized for the website APIs; map ID is optional. Existing saved locations still work without Maps.

Set `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` before building, with Maps JavaScript API, Places API (New), and Geocoding enabled and allowed by the key. Use website referrer restrictions for public release. `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` optionally enables advanced pins; standard Maps works without it. Rebuild/restart after changing public values. The owner-provided key is configured locally, but Google returned `ApiTargetBlockedMapError`; live acceptance awaits its API restriction correction. See [booking and Maps status](docs/BOOKING-AND-MAPS.md).

Scheduled booking has no automatic retries. After an uncertain result, check Orders before starting another booking. Address saves after confirmation are separate actions. Notification preferences apply to the account's registered devices; this browser's push subscription remains unavailable.

Current shipping/preferences checks and exact remaining acceptance: docs/IMPLEMENTATION-STATUS.md. Maps SDK coordination uses test-only jsdom mocks, while Playwright exercises saved locations and missing-Maps handling against synthetic fixtures. No live booking was created during implementation.

## Same-day pickup

Implemented behind `RENIER_API_INTRADAY_V1=false` by default. The current wizard supports same-day pickup with a separately selected delivery date and live order-status polling. Keep it disabled until the exact deployed backend contract is accepted: the newly cloned backend reuses migration number `0004` for simulation isolation and does not contain the earlier website-specific B02 migration. [Current comparison](docs/NEWER-MOBILE-PARITY.md) and [historical B02 implementation](docs/SAME-DAY-DELIVERY.md).

## Release safeguards and CI

Registration now prevents overlapping submissions and directs uncertain account creation to a sign-in check. Photo upload failures preserve entered details. HTML uses per-response nonce CSP/private dynamic rendering; `GET /api/health` reports bounded shared-API reachability without infrastructure details. The Node 24 GitHub workflow is in `.github/workflows/checks.yml` and awaits its first hosted run. [Behavior, tests and release limits](docs/RELEASE-SECURITY.md).

## Browser push continuation (2026-09-09)

F27/B03 browser implementation now includes explicit opt-in/disable, bundled worker, owner-checked generic delivery/clicks, token renewal and login/logout cleanup. Backend web payloads are data-only; mobile payloads stay compatible. Keep RENIER_API_PUSH_V1=false until Firebase web/VAPID, real-device delivery and target-domain checks pass. This supersedes earlier statements that browser lifecycle code is absent. [Contracts, setup, evidence and limits](docs/BROWSER-PUSH.md).

B01 SQL acceptance (2026-09-09): seven isolated PostgreSQL checks now pass for >200-record totals/search/filters/paging/unread and owner isolation. Fixed notification timestamp ties using descending ID so pages do not duplicate/skip tied rows. Combined B01/B02/token integration: 20 PASS. Shared API rollout and trusted ingress remain; keep query gate disabled. [Evidence and setup](docs/CUSTOMER-QUERY-ACCEPTANCE.md).

## Railway deployment

This repository intentionally has no Dockerfile. Railway should use its normal Node/Railpack build: `npm run build`, then `npm start`. The existing standalone `start` script accepts Railway's assigned `PORT`. Set the required environment values in the Railway service (never commit `.env.local`), then use `/api/live` as the deployment health check. See [DEPLOYMENT.md](docs/DEPLOYMENT.md) for the exact variables and acceptance steps.
