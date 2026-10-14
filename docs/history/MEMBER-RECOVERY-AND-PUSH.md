# Member recovery and browser push prerequisite

> Historical record (September 2026). The current plan and progress register is [PLAN.md](../PLAN.md); project rules are in [AGENTS.md](../../AGENTS.md).

Updated 2026-09-08. Implementation evidence, not public-release acceptance.

## Optional onboarding (F08)

Approved members can open `/member/onboarding` from the Home link "How to book and track a delivery". Three steps explain preparation, booking review and tracking. Skip and completion preserve a validated member return destination; without one, Explore opens Home. Book a delivery opens booking creation. Each step focuses its heading. Existing login and booking deep links are not intercepted.

Completion uses only a convenience flag `renier-onboarding-v1:<member-id>` with value `complete` in this browser. It contains no credentials or profile/order payload, does not grant access and is scoped independently per member. Blocked storage never prevents completion/navigation. The guide remains directly accessible after completion; clearing browser storage makes the Home link appear again. Server member approval/session guards apply to the route.

## Offline recovery (F33)

The member shell reports the browser's offline state. Order detail retains its last successful in-memory read, labels its loaded time, and hides mutation controls, live tracking and proof media while offline or after a failed refresh. An authorization/not-found response hides cached details rather than restoring them. Reconnect permits fresh reads and deliberate retry.

The shared browser API client rejects non-GET writes before sending when the browser reports offline. Reconnecting never queues/replays the attempted write. Existing in-flight uncertain-response handling remains: connectivity detection cannot prove whether a request already sent reached the server. No service worker, persistent order cache or background mutation queue was added. Browser online status does not guarantee upstream availability; normal error/retry states still apply.

## Push ownership backend (B03 prerequisite)

Existing `POST /notifications/device-token` keeps its token/platform shape. A web registration transaction takes a token-scoped advisory lock, deactivates that token's associations to other profiles, and activates the authenticated owner's association. Concurrent web registrations leave one active owner. Existing mobile registration behavior is preserved.

New authenticated `DELETE /notifications/device-token` takes JSON `{ "token": "..." }` and returns `{ "unregistered": true }`. It deactivates only a row belonging to the authenticated profile and is idempotent, including unknown/non-owned tokens. It uses the same transaction lock as registration. Registration/unregister token fields must be strings of 1-4096 characters. The literal delete route precedes `DELETE /notifications/:id`; it does not delete an inbox item.

There is no B03 database migration. Both repository implementations follow ownership semantics, with PostgreSQL as the production store. This endpoint is not yet exposed through the website adapter and the website does not register push tokens yet.

## Verification

- Website lint, typecheck, production build and 123 unit/adapter/component tests passed.
- Full installed-Chrome suite: 142 desktop/mobile-emulation checks passed, including eight new onboarding/offline checks. Those eight also passed separately with query and intraday flags disabled.
- Guide tests cover per-account completion, requested destination, blocked storage, safe external-return rejection and keyboard heading focus. Offline tests cover read-only detail, reconnect, denied-cache removal and zero profile writes/no replay.
- Desktop guide and mobile offline-detail screenshots inspected. Ignored evidence directories: `test-results-onboarding-offline`, `test-results-member-recovery-full`, `test-results-member-recovery-legacy`.
- Backend build and 125 unit tests passed. Targeted E2E: 12 real isolated PostgreSQL tests (11 existing same-day tests plus one push ownership/concurrency test) and one notification-controller HTTP test passed.
- HTTP test uses a fixture guard to isolate controller routing, owner selection and DTO validation; it does not certify JWT authentication. PostgreSQL test exercises actual repository transactions and concurrent registration, owner-only removal and rebinding.
- See [SAME-DAY-DELIVERY.md](SAME-DAY-DELIVERY.md) for the isolated database setup. Run `npm run test:e2e -- --runInBand intraday-postgres.e2e-spec.ts device-token.e2e-spec.ts` from the backend with the documented loopback test URL. Each SQL run removes only its generated schema. The 42 full application E2E checks passed during the preceding B02 work and were not rerun for B03.

## Remaining implementation and release acceptance

B03/F27 still require explicit browser permission UX, Firebase web/VAPID configuration, supported-browser detection, service-worker delivery, foreground deduplication and ownership-checked notification destinations. Logout/account switching must unregister while authenticated, delete the local Firebase token and clear displayed notifications where supported. Rotation, permission revocation, denied/unsupported states, worker cache privacy and two-account device delivery require tests. Do not claim browser push is ready from the backend prerequisite alone.

F08/F33 still need real-device accessibility/offline acceptance. Mobile-sized Chromium is not Safari or an installed iPhone app. B01/B02 deployed API acceptance, designated admin/rider round-trips, real Maps/storage, approved legal/support content, hosting and security rollout remain separate release requirements. No shared migration, live customer write, push message, deployment or mobile-source edit was performed.

## Browser push continuation (2026-09-09)

F27/B03 browser implementation now includes explicit opt-in/disable, bundled worker, owner-checked generic delivery/clicks, token renewal and login/logout cleanup. Backend web payloads are data-only; mobile payloads stay compatible. Keep RENIER_API_PUSH_V1=false until Firebase web/VAPID, real-device delivery and target-domain checks pass. This supersedes earlier statements that browser lifecycle code is absent. [Contracts, setup, evidence and limits](BROWSER-PUSH.md).
