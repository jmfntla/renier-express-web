# Resume here — website functionality and booking

> Historical record (September 2026). The current plan and progress register is [PLAN.md](../PLAN.md); project rules are in [AGENTS.md](../../AGENTS.md).

Updated 2026-09-09 at the owner's request before moving to another conversation.

## Owner's priorities and constraints

Continue completing the member website, especially the entire booking process and functional Maps. Finish substantial work, keep documentation current, and report DONE / IN PROGRESS / NOT STARTED accurately. Preserve the website navbar, floating bell inbox (never a separate notification page), top-right account menu and logo-to-Home behavior. Read AGENTS.md, WEBSITE-DESIGN-REQUIREMENTS.md, IMPLEMENTATION-STATUS.md and the master `../../PLANFORAGENTS.md` before work. Update the master register before edits and before handoff.

Do not resume Docker/WSL troubleshooting. The owner explicitly redirected effort to the website after startup errors wasted time. Native Next.js preview and fixture tests work without Docker. No subagents requested. Preserve all existing uncommitted files; this workspace has extensive prior work and no website baseline commit. No public deployment or shared customer writes were performed this turn.

## Completed this conversation

- Connected the owner-supplied Maps key to the website's `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` in ignored `.env.local`. Do not echo its value or copy it into committed files. Backend/mobile `GOOGLE_MAPS_API_KEY` had not been read by browser code.
- Removed mandatory map ID: standard Google Maps supports a draggable circle point and keyboard-accessible **Use center of map**. A configured map ID still enables advanced pins. Rider tracking has the standard-map path too. No demo ID/deprecated marker.
- Location confirmation waits for coverage refresh; authorization failures invalidate selection and reject late/subsequent results. Geolocation denial can retry without rebuilding the map. Cancel restores the previous location, and confirm/cancel return focus.
- Added provider/loader lifecycle regressions, no-map-ID rider tests and a complete component integration from two newly searched locations through scheduled COD booking confirmation. Existing scheduled, same-day, capacity, fee-change, uncertain-result and address-save browser checks remain.
- Added opt-in `tests/browser/maps-live.spec.ts`: real Google with fixture member/settings, no shared writes, no operator geolocation, traces disabled. Normal shipping/tracking outage tests abort Google requests explicitly so local keys do not make fixture checks contact Google.
- Updated README, environment/deployment docs, booking acceptance, status and master plan. Coworker guide: GOOGLE-MAPS-SETUP.md.

## Verification and running preview

- Lint, typecheck, production build: PASS.
- Unit suite: **175 PASS**.
- Earlier full desktop/mobile browser run: **178 PASS**, two old assertions assuming an absent key failed, two live Google checks skipped by default. Corrected the two stale assertions to simulate provider outages; **all 36 shipping/tracking checks PASS** afterward.
- Fresh follow-up regression: lint/typecheck/production build, **175 unit/component checks** and **180 desktop/mobile browser checks PASS**; the two opt-in live Google checks were skipped. The initial browser invocation lacked Playwright's managed binary, and the first installed-Chrome retry hit local C: `ENOSPC` while writing test artifacts. The passing rerun used the documented installed-Chrome fallback with temporary browser/output artifacts on D:. These were local test-environment failures, not product failures; no source change, Google retry, backend, Docker, deployment or shared write occurred.
- Storage follow-up: a read-only audit attributed about 6.5 GiB to Codex paths, not enough to account for the near-full C: drive; videos, downloads, applications, Android/Gradle caches, Docker and hibernation are separately larger. On Windows, `npm run test:e2e` now directs transient Playwright profiles/results to `D:\RenierExpress\website-test-artifacts` by default (override `RENIER_WEB_TEST_ARTIFACT_ROOT`; Linux CI retains local output). Lint/typecheck, the 15 desktop shipping checks and six restored-build auth checks PASS through the new runner. A `.next` junction to D: was tried and fully reverted because Next resolves runtime modules relative to the physical build directory; source and its normal C: build cache remain in place. This does not relocate the Codex app or release output.
- P02 session durability: login, password rotation and browser-only logout now share an exclusive browser session lock. A local operation queued behind a delayed password response stays queued when the sibling-tab password broadcast arrives, then clears the replacement cookie and sends both tabs to Login. Lint/typecheck/build, the full 175-check unit suite and full 186-case desktop/mobile fixture browser run PASS; the two opt-in Maps-live checks skipped. This does not call backend `logout-all` or claim an absolute guarantee for browsers without Web Locks, mobile, or external non-coordinating responses; those require server-side device/session revocation.
- P11 source-runtime alignment: this standalone-output project no longer invokes incompatible `next start` locally or in ordinary fixture tests. `npm start` launches the generated standalone server (default 3001, accepts `--port`/`PORT`), and postbuild copies its static/public assets beside it; the existing release artifact/container startup remains unchanged. Lint/typecheck/build, invalid-port rejection, direct port-3101 Login smoke, 175 unit checks and the full 186-case browser run PASS through the source standalone server; the two opt-in Maps-live checks skipped. No Docker, deployment or provider retry occurred.
- Production preview restarted with the current build at **http://localhost:3001**. `RENIER_API_QUERY_V1`, `RENIER_API_INTRADAY_V1`, `RENIER_API_PUSH_V1` are all **false**. It runs via native `npm start`; standalone startup now loads local `.env.local` while preserving explicit runtime values, fixing the preview's prior missing-server-configuration login failure. Anonymous session preflight returns the expected 401. Preview was reopened for owner UI/login review on 2026-09-09, so inspect port/process before restarting in a later conversation. Older release archive predates current changes.
- Shared backend/mobile unchanged this conversation. Tests use fixture APIs; no actual booking was created.

## Actual Maps blocker — wait for owner update

One actual Google browser request returned **ApiTargetBlockedMapError**. It is an allowed-API restriction failure; the key is now being sent correctly. Live Maps, Places and Geocoding acceptance has not passed.

Owner said their coworker has Cloud access and explicitly asked for step-by-step instructions, then said they will report when it is done. **Do not ask again for access, repeatedly test unchanged restrictions, or treat the key as missing.** Give the coworker GOOGLE-MAPS-SETUP.md. It recommends a separate website-restricted key, enabled/allowed Maps JavaScript API, Places API (New), Geocoding API, billing and exact localhost referrers for ports 3001 and 3002. Preserve mobile/backend restrictions. Map ID is optional.

After owner confirms configuration, rebuild if the key changed, reload and run the opt-in desktop/mobile Google test. Inspect actual provider-rendered map, autocomplete events/shadow DOM selectors, point dragging, center selection, denied permissions and CSP. Mocked provider tests cannot establish live rendering. Stop on a specific unresolved external error and record it.

## Booking status and next meaningful work

DONE in source/isolated tests: scheduled address/contact/parcel/date/COD/review/quote/capacity/submission/confirmation, post-booking save, saved-address management/recovery, order history/detail/tracking/proof and eligible cancellation/rescheduling/rating. Source and isolated same-day lifecycle tests are also implemented.

IN PROGRESS: live Maps acceptance; same-day shared migration/API rollout and member/admin/rider operational acceptance; real shared persistence/fees/capacity/storage acceptance. Same-day is intentionally disabled until deployed contracts are verified. In-page duplicate submission protection is not cross-tab/reload/server idempotency. Do not claim all booking delivery operations are production-complete based on fixtures.

NOT STARTED externally: public HTTPS deployment/target-domain acceptance, approved legal/support publication (owner has no official content yet), real Firebase/device push acceptance and designated end-to-end operational run if no records/window are provided. Larger historical status lives in the master plan; do not restart completed scaffolding or packaging work.

Backend safety if a proven booking issue needs shared-source changes: read `../../renier-express/AGENTS.md` and backend/test/ISOLATION.md first. Never boot backend/E2E against its normal .env or shared DB. Previous E2E environment leakage incident and checked cleanup are documented; current isolation ignores .env and blocks application SQL. No Docker prerequisite should be invented for independent website improvements.
