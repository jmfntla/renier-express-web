# Browser push implementation and rollout

> Historical record (September 2026). The current plan and progress register is [PLAN.md](../PLAN.md); project rules are in [AGENTS.md](../../AGENTS.md).

Updated 2026-09-09. F27/B03 implementation is present; live delivery acceptance is pending.

## Member behavior

Notification preferences has a separate This browser section. Enable requests permission only on a click. Denied, unavailable and unsupported states leave the bell inbox and account-wide channel preferences usable. Secure context, service workers, PushManager and Web Locks are required. Firebase also checks its supported APIs. Browser restrictions and Home Screen requirements still need actual device acceptance.

Firebase 12.18.0 is loaded lazily. A bundled worker at `/push/worker.js` uses `/push/` scope, has no fetch handler and never caches authenticated pages/API responses. `prebuild` and `predev` generate the worker using pinned esbuild. Ship the generated public file with the Next deployment. Rebuild after public Firebase configuration changes.

Existing registrations renew on page initialization and window focus, limited to once per minute within the active effect. A current-account check and cross-tab Web Lock precede enable, renewal and disable. Renewal rechecks that another tab has not disabled push. There is no automatic permission prompt or silent opt-in for a newly signed-in account.

Foreground messages refresh the inbox/unread queries and show a generic update link. Background messages are generic OS notifications, never customer names, addresses or delivery details. The backend sends web tokens only profile ID, random event ID and optional order ID, with a five-minute TTL; mobile notification/data payloads are unchanged. The worker rejects legacy automatic notification payloads before Firebase handles them, avoiding private automatic display and duplicate custom display.

## Ownership and cleanup

`GET /api/push` returns authenticated current profile ID, availability/public configuration and whether the browser binding matches. `POST /api/push` accepts only `{ token, profileId }`, requires approved current ownership and forces platform web. Rotation unregisters the previous owned token before registering the replacement. The response sets a bounded HttpOnly, SameSite Strict cookie (Secure and __Host-prefixed on HTTPS), containing only the device token/profile binding. App code does not put tokens in localStorage; Firebase itself stores registration metadata in its IndexedDB database.

`DELETE /api/push` accepts `{ profileId }` and unregisters the current owned binding. Login/logout cleanup closes shown notifications, deletes the Firebase token when configuration is accessible, unsubscribes the browser subscription and unregisters only the exact push scope. Server logout unregisters before clearing session/binding cookies; upstream failures keep sign-out retryable. Expired/denied sessions still clear local state. Without session/configuration, local unsubscribe prevents delivery but remote token retirement may await Firebase dead-token handling. Cleanup is not an atomic distributed transaction; injected network failures and real-device retry behavior require acceptance.

`POST /api/push/validate` accepts only profile/event/optional order IDs. Every display/click validates the live member session and matching browser binding; order messages additionally read the owned booking through the existing API. Destinations are fixed member booking paths or Home with the bell inbox open. Wrong owner, denial, outage or malformed payload fails closed. Worker clicks revalidate before opening/focusing the app. Already-displayed notifications contain only generic text and minimal routing IDs. Duplicate event IDs are bounded in memory and background tags suppress already-shown duplicates; no full payload cache is introduced.

## Configuration and release sequence

Keep `RENIER_API_PUSH_V1=false` until release acceptance. Add the public Firebase web app values listed in `.env.example`: NEXT_PUBLIC_FIREBASE_API_KEY, PROJECT_ID, MESSAGING_SENDER_ID, APP_ID and VAPID_KEY (all with the FIREBASE prefix). They must match the backend FCM project. Never use service-account credentials in the website. No private key or existing mobile environment file was copied.

1. Deploy/review the B03 backend owned unregister/rebinding and new data-only web payload changes; no B03 migration is needed.
2. Configure the Firebase web app, registration API/VAPID and public HTTPS origin; rebuild worker and website together.
3. Verify real permission grant/denial/revocation, foreground/background delivery, click ownership, token rotation, account A -> logout -> account B, late old-account pushes, worker updates and offline cleanup. Check rendered CSP against actual Firebase network calls.
4. Enable the server flag for designated acceptance, then normal rollout after checks pass. To disable, turn the flag off and restart; validation stops displays/clicks, while authenticated unregister remains available. No production deployment or message send was performed here.

Official references: [FCM web setup](https://firebase.google.com/docs/cloud-messaging/web/get-started), [receiving messages](https://firebase.google.com/docs/cloud-messaging/web/receive-messages), [messaging API](https://firebase.google.com/docs/reference/js/messaging). Firebase permission, transport and browser support are external dependencies, not established by mocks.

## Evidence and limits

Website unit/component/adapter/worker tests cover explicit permission, unsupported/denied recovery, owner checks, stale tabs, rotation, disable versus renewal, token deletion, cookie redaction, logout retry, minimal payloads and worker deduplication/click validation. Browser tests install the actual generated worker without Firebase credentials and verify its scope, no member-page control/cache, default-off UI, denied permission, preferences and session regression behavior. Full 168 desktop/mobile Chrome checks passed before final bounded cleanup refinements; final verification is recorded in IMPLEMENTATION-STATUS.md.

Backend build and 126 unit tests pass, including mobile payload compatibility; one owned token-controller HTTP integration test passes. Previous isolated PostgreSQL ownership/concurrency evidence is recorded in MEMBER-RECOVERY-AND-PUSH.md. Real FCM delivery, enabled SDK registration against Firebase, iPhone/Safari behavior and target-domain CSP remain unverified. The default-off preview does not claim working push delivery.
