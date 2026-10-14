# Deployment and release handoff

> Partly out of date (2026-10-13). The website no longer uses `GET /bookings/summary`, `GET /notifications/unread-count`, the `view` query parameter or `RENIER_API_QUERY_V1`; sections about B01 describe removed work. The current list of backend calls is `src/lib/server/customer-routes.ts`, checked by `tests/unit/contracts.test.ts`. See [PLAN.md](../PLAN.md).

Updated 2026-09-09. No public deployment was performed. This document defines the remaining rollout; it does not certify readiness.

Order-detail continuation (2026-09-07): cancellation/rescheduling/rating, signed proof and scoped tracking now consume existing APIs independently of B01. Before release, use designated accounts to verify ownership, rider completion/proof/rating, signed-URL expiry and Maps restrictions. Run backend concurrent cancellation/status-change, reschedule capacity/stop atomicity and duplicate-rating tests against PostgreSQL. Existing service methods contain separate read/write steps; browser preflight and in-memory submission locks are not transactional protection. No live orders or backend code changed in this milestone.

Profile recovery continuation (2026-09-08): personal-detail/email uncertainty uses read-only session reconciliation; password uncertainty offers sign-in again without repeating the write. Fixture coverage does not settle delayed Set-Cookie races, concurrent server writes, durable persistence or cross-client revocation. Recovery locks do not persist across page reloads. Keep these checks in designated-account release acceptance.

## Runtime and configuration

Avatar upload now performs existing storage upload and profile PATCH sequentially. Verify approved/pending account round-trips and signed avatar refresh with designated test accounts. A storage success followed by profile failure can leave an orphan; configure server-side retention/cleanup through the existing backend rather than deleting arbitrary objects from the website. No atomic or idempotent upload guarantee is claimed.

Use a separate Next-compatible Node service, recommended Node 24 LTS. Static export cannot run the cookie adapter. From the website directory, use `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`, then `npm start` (port 3001). This project uses Next standalone output, so `npm start` runs its generated server and carries the matching static/public assets; do not substitute `next start`. A provider should set `PORT` explicitly, or use `npm start -- --port <assigned-port>`. No host has been selected.

| Variable | Required behavior |
| --- | --- |
| RENIER_API_BASE_URL | Required server-only HTTPS origin of the existing shared Nest API. Current documented staging origin: https://renier-api-staging.up.railway.app. No fallback. |
| WEB_ORIGIN | Exact browser origin. HTTPS publicly; localhost/127.0.0.1 HTTP only for development. |

No database/JWT/storage private credentials belong in the website. Maps configuration is implemented; use an appropriately restricted website key for live acceptance. Map ID is optional. Firebase push configuration and lifecycle are implemented; real-device acceptance remains. Do not copy the mobile environment file.

## B01 rollout sequence

1. Review the separate backend changes: booking query DTO, controller/service, order/notification repositories, tests. No migration or mobile source change is required.
2. Run the new queries on isolated PostgreSQL with its existing order_status enum: >200 orders, two owners, every status, tied timestamps, literal wildcard search, empty/out-of-range pages, unread changes. This isolated PostgreSQL step now passes; see CUSTOMER-QUERY-ACCEPTANCE.md. Shared deployment and designated-account checks remain.
3. Deploy the additive backend through the existing release process. Verify authenticated `/bookings?view=active`, `/bookings/summary`, `/notifications/unread-count`, legacy `/bookings` page shape and `/notifications` array shape. Check roles/ownership with designated accounts; query parameters must not change the owner.
4. Enable `RENIER_API_QUERY_V1=true` in the website environment and restart it. Check home, filters/search/back-navigation, unread changes and errors against the same records shown by mobile.
5. If the API is not ready, leave the flag off. Do not enable it merely because fixture tests pass. An enabled flag with missing/broken endpoints shows real errors and retry; there is no simulated result.

## B01 trusted ingress remainder

No hosting-provider-verified client identity or trusted proxy topology is available. The current adapter does not forward arbitrary browser IP/identity headers, and backend throttling has not been changed or disabled. The global bucket can still collapse multiple website users onto the adapter IP; this blocks public rollout.

After the deployment topology is selected, implement authenticated/trusted ingress metadata and tests as described in master-plan B01. Confirm exact provider header replacement, backend peer/proxy trust and any server-only gateway secret before enabling forwarding. A secret alone does not make browser-provided X-Forwarded-For trustworthy. Verify direct mobile traffic cannot spoof gateway identities, preserve auth/upload limits, and measure multiple users including /me validation and foreground polling. Do not simply raise limits or globally trust XFF.

## Release acceptance still required

- P05/P06/P09 live acceptance for implemented scheduled booking/maps/address/preferences. P07/P08 tracking/proof/rating/same-day and browser push work, plus B02/B03 fixes, remain.
- Designated approved/pending/rejected accounts and mobile admin/rider test window. No live credentials or account mutations were used in this continuation.
- Approved legal/privacy/guideline content, business identity and verified support contacts. Owner confirms terms and contacts are not yet available.
- HTTPS domain, secure cookie/origin isolation, cache/no-store behavior, uploads and signed media limits, compatible security headers/CSP, accessible error/deep-link behavior and health checks. These are requirements, not currently certified deployment features.
- Real PostgreSQL and cross-client ownership/persistence, two-account cache isolation, multi-tab password/logout races, actual Safari/phone testing and Node 24 checks.
- Separate CI and controlled live-test job; no fixture credentials, raw customer data or signed media in artifacts. Existing backend lockfile audit findings require dependency review before release.

## Rollback

Retain the previous website artifact and backend revision. Disable the B01 flag and restart the website to return to its existing unfiltered orders/inbox/navigation home, then roll back the website artifact if needed. The additive API can remain deployed for old clients. No destructive database rollback is needed for this package. Keep the flag off if reverting the backend. Do not publish or change shared infrastructure merely to complete this checklist.

## Verification commands and limits

Website: README.md contains exact production-build/Playwright commands. Browser fixtures run on port 3002, with the test-only preload and new API flag enabled. The normal server uses no preload.

Backend tests were run from the sibling backend with `PERSISTENCE_MODE=memory`, empty `S3_BUCKET` and `FIREBASE_PROJECT_ID`, and `DATABASE_URL=postgresql://invalid:invalid@127.0.0.1:1/disabled`, all scoped to the test process. Commands: `npm test -- --runInBand`, `npm run build`, `npm run test:e2e -- --runInBand app.e2e-spec.ts`. This memory mode is test-only, not a supported deployment.

The full `test:e2e` also includes external directions tests. Its two OSRM reads failed on HTML responses; Google tests returned early without a key. Application E2E passes separately. Missing local prophet/xgboost packages produce expected existing AI fallback logs; no trained-model acceptance is claimed. See IMPLEMENTATION-STATUS.md for exact results.

## Shipping/Maps rollout

P05/P06/P09 consumers use existing `/addresses`, `/settings`, `/ai/capacity/:date`, `/bookings` and `/me/notification-preferences`, independently of the B01 flag. No new backend migration is required. Verify approved/pending/other-owner boundaries and full address metadata against designated real records before release.

Configure NEXT_PUBLIC_GOOGLE_MAPS_API_KEY at build time, with HTTP-referrer restrictions and enabled/allowed Maps JavaScript, Places API (New), and Geocoding. NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID is optional for advanced pins; standard maps use a draggable point and a map-center selection button. Rebuild after changing values. Keep attribution/Google widget intact and verify real API errors, denied geolocation, keyboard selection and live coverage. No demo map ID is used. The owner-provided local key currently returns ApiTargetBlockedMapError; see BOOKING-AND-MAPS.md. Missing/denied configuration leaves a truthful unavailable picker; saved locations still work.

Implementation references: [Google script loading](https://developers.google.com/maps/documentation/javascript/load-maps-js-api), [Places New widget](https://developers.google.com/maps/documentation/javascript/place-autocomplete-new), [draggable advanced markers](https://developers.google.com/maps/documentation/javascript/advanced-markers/draggable-markers). Mock SDK tests do not prove provider integration.

No live booking/address/preference mutation was performed during implementation. Verify fee/cutoff changes, capacity races, uncertain results, post-success independent saves, shared mobile records and notification preference persistence after backend restart. Do not resend uncertain bookings automatically. Existing API lacks idempotency keys and atomic client quote locking.

## B02 / P07 rollout

RENIER_API_INTRADAY_V1 defaults false; it independently gates same-day wizard choice and adapter writes. Do not enable it based on a migration number alone. The earlier website-specific B02 branch called its invitation-ownership change migration `0004`, while the newly cloned `renier-express` main at `872fd0f` uses `0004` for simulation isolation and lacks that ownership migration. Identify the deployed source, verify its same-day DTO/outcomes with designated member and rider accounts, and only then enable the flag. See [current parity comparison](NEWER-MOBILE-PARITY.md) and the [historical same-day handoff](SAME-DAY-DELIVERY.md).

## Member recovery and push continuation (2026-09-08)

Optional onboarding/offline recovery require no new environment variables and pass with B01/intraday flags disabled. B03 owned unregister/rebinding needs a normal backend code rollout but no new migration; no rollout was performed. Browser push must remain unpromised until SDK/worker, logout cleanup, permission and real-device delivery acceptance are complete. See [MEMBER-RECOVERY-AND-PUSH.md](MEMBER-RECOVERY-AND-PUSH.md).

## Implemented release safeguards (2026-09-08)

Nonce CSP/security headers, private dynamically rendered HTML and a sanitized bounded `/api/health` probe are now implemented. Preserve headers and disable CDN HTML caching; static Next assets remain cacheable. HSTS is enabled only by configured HTTPS WEB_ORIGIN. Real Google Maps/provider policy compatibility and target-domain HTTPS acceptance remain mandatory. Do not interpret API reachability as database/storage/push health. Website CI workflow now exists with fixture-only Node 24 checks, but its hosted execution is unverified. Exact behavior and follow-up: [RELEASE-SECURITY.md](RELEASE-SECURITY.md).

## Browser push continuation (2026-09-09)

F27/B03 browser implementation now includes explicit opt-in/disable, bundled worker, owner-checked generic delivery/clicks, token renewal and login/logout cleanup. Backend web payloads are data-only; mobile payloads stay compatible. Keep RENIER_API_PUSH_V1=false until Firebase web/VAPID, real-device delivery and target-domain checks pass. This supersedes earlier statements that browser lifecycle code is absent. [Contracts, setup, evidence and limits](BROWSER-PUSH.md).

B01 SQL acceptance (2026-09-09): seven isolated PostgreSQL checks now pass for >200-record totals/search/filters/paging/unread and owner isolation. Fixed notification timestamp ties using descending ID so pages do not duplicate/skip tied rows. Combined B01/B02/token integration: 20 PASS. Shared API rollout and trusted ingress remain; keep query gate disabled. [Evidence and setup](CUSTOMER-QUERY-ACCEPTANCE.md).

## Railway deployment setup (2026-09-09)

This independent website repository intentionally uses Railway's normal Node/Railpack build, not Docker. Railway should run `npm run build` and `npm start`; the source `start` script launches the generated standalone server and receives Railway's assigned `PORT`. Configure `RENIER_API_BASE_URL`, `WEB_ORIGIN` and the feature flags in Railway's Variables tab, then use `/api/live` for the service health check. No public deployment is certified until the remaining acceptance work in this document is complete.
