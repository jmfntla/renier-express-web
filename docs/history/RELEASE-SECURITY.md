# Release security and registration recovery

> Historical record (September 2026). The current plan and progress register is [PLAN.md](../PLAN.md); project rules are in [AGENTS.md](../../AGENTS.md).

Updated 2026-09-08. Local implementation evidence; public deployment acceptance remains.

## Registration recovery

The synchronous submission lock now starts before asynchronous validation. Duplicate submit events cannot overlap invite checks, uploads or registration writes in the mounted form. Validation failure releases controls and focuses the invalid field. A definite server rejection permits correction. A successful photo upload is reused while correcting the same registration, avoiding another upload of the same image.

Lost, server-error, unreadable or unexpected account-creation responses pause further submissions, clear passwords and the selected ID photo, and offer Sign in to check the result. This lock is local to the mounted form; it is not backend idempotency and does not survive reload or another tab. A failed photo upload happens before account creation and leaves fields/photo available for explicit retry. An upload that succeeded remotely but lost its response may leave an orphaned object; cleanup remains a backend operational requirement.

JPEG/PNG/WebP files up to 20 MB are decoded locally and converted to JPEG, limited to 2200 px longest side and a 5 MB upload. Remove photo resets both file controls and releases the preview URL. Switching verification method clears the photo; version checks suppress delayed decodes after replacement/removal/unmount. Upload tickets remain server-side. Browser tests cover real PNG decoding and resize, failed upload/reuse, invalid images/invites, stale selection, concurrent submit events, validation focus, safe destinations and uncertainty. No real ID or account was used.

## Security response policy

`src/proxy.ts` generates a fresh nonce and overwrites inbound nonce/CSP headers before Next renders the page. The root layout waits for the request, so pages are dynamic rather than sharing prerendered script nonces. HTML/API responses are private/no-store; static Next assets remain cacheable. Deployment/CDN configuration must preserve these response headers and must not cache HTML.

The enforced policy permits only nonce-authorized scripts and their trusted descendants, disables inline event handlers, forbids objects/base tags and framing, and limits form destinations to this origin. It also sends nosniff, DENY framing, a strict-origin-when-cross-origin referrer policy and restricted permissions. Same-origin camera/geolocation remain available for registration and address selection. Microphone/payment/USB are disabled. HTTPS configuration enables one-year HSTS (without subdomain/preload commitments) and insecure-request upgrading; localhost HTTP does not. Forwarded-protocol headers do not control that decision.

Inline styles remain permitted because Maps and React layout controls use them. HTTPS image sources remain permitted for shared-API signed media across storage providers; individual images retain their existing URL validation and private-media referrer handling. Maps connections/fonts/frames have Google-specific sources, and the loader copies the document script nonce. Production scripts do not permit eval. Real Maps SDK/device behavior remains unverified, including whether the configured Maps features require additional capabilities. Do not relax the policy broadly to hide provider violations. Firebase sources must be reviewed with the still-unimplemented browser push package.

Implementation follows [Next.js nonce/dynamic-rendering guidance](https://nextjs.org/docs/app/guides/content-security-policy). Google documents nonce propagation and its provider directives in the [Maps CSP guide](https://developers.google.com/maps/documentation/javascript/content-security-policy). Our narrower policy needs live Maps acceptance before release.

## Health check

`GET /api/health` validates server configuration and makes one unauthenticated GET to the fixed shared API `/health`, with no redirects, no caching, a three-second timeout and a 16 KiB response limit. A valid shared success envelope with status `ok` returns `{ "status": "ok", "api": "reachable" }`. Configuration errors, transport/HTTP failures, oversized/malformed responses and non-ok status return HTTP 503 with `{ "status": "unavailable" }`. No URL, error body, credentials or persistence details are returned.

This verifies the website can reach the API health route. The current shared route does not probe PostgreSQL, FCM, Maps or object storage, so a 200 does not certify those dependencies. Use an appropriate deployment readiness probe cadence; do not configure this endpoint as a high-frequency user poll or a liveness restart loop during upstream outages.

## Continuous integration

`.github/workflows/checks.yml` is designed for the independent website repository root. On main pushes, pull requests and manual runs it uses Node 24 from `.nvmrc`, installs the lockfile, runs lint/typecheck/unit/build and runtime configuration validation, then installs Chromium and runs full desktop/mobile fixture tests plus default-off auth/onboarding/registration compatibility tests. It has read-only repository permissions, cancellation of superseded runs and a 20-minute timeout. It uses the reserved invalid API origin/test-only preload, no account secrets, Docker, deployments or artifact uploads.

The workflow YAML parses locally; the local commands were exercised on installed Windows Node 25/Chrome. Hosted Ubuntu/Node 24 execution is pending repository publication and is not claimed as passing. Add the hosted job as a required check after verifying its first run. Live-service tests remain separate controlled acceptance work.

## Remaining release requirements

Browser push lifecycle, trusted ingress throttling, shared B01/B02 rollout and designated admin/rider/member round-trips remain. Target-domain HTTPS, real Maps/media/storage and Safari/device checks, approved legal/support content and hosting/rollback verification are still needed. No backend/mobile source changes, shared migrations, customer writes, push messages or deployment were performed in this continuation.

Final compatibility verification (2026-09-08): 38 auth/onboarding/registration/security desktop/mobile checks PASS with B01 and intraday flags disabled. Production preview rebuilt/restarted on port 3001 with both flags disabled. Full security suite: 162 browser checks; unit: 132. Hosted CI and real-device/Maps/HTTPS acceptance remain.

## Browser push continuation (2026-09-09)

F27/B03 browser implementation now includes explicit opt-in/disable, bundled worker, owner-checked generic delivery/clicks, token renewal and login/logout cleanup. Backend web payloads are data-only; mobile payloads stay compatible. Keep RENIER_API_PUSH_V1=false until Firebase web/VAPID, real-device delivery and target-domain checks pass. This supersedes earlier statements that browser lifecycle code is absent. [Contracts, setup, evidence and limits](BROWSER-PUSH.md).
