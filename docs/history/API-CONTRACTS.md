# Implemented adapter contracts

> Partly out of date (2026-10-13). The website no longer uses `GET /bookings/summary`, `GET /notifications/unread-count`, the `view` query parameter or `RENIER_API_QUERY_V1`; sections about B01 describe removed work. The current list of backend calls is `src/lib/server/customer-routes.ts`, checked by `tests/unit/contracts.test.ts`. See [PLAN.md](../PLAN.md).

Baseline: sibling backend commit c2ff0d0659691f48a437be68ceb48abc97ab57c4 plus the uncommitted B01 additions documented below. The deployed API version is not verified.
Read controllers, DTOs and services again if the commit changes.

## Account-write recovery

ProfileSettings treats lost transport, 5xx and unreadable responses as unconfirmed outcomes. Its synchronous lock prevents another personal-detail/email/password write in the mounted page. Explicit 4xx failures retain correction/retry behavior. Check saved details cancels stale session reads and fetches GET /api/auth/session with staleTime=0; it never repeats the mutation. A matching own-profile name/contact or normalized email clears the lock. A mismatch or failed read retains inputs and the lock, because an earlier write may still be finishing. Matching confirms current values, not atomicity or durable persistence. Successful recovery moves keyboard focus to feedback.

A profile read cannot prove which password is active. An uncertain password outcome clears the password form and offers sign-in with the new password, preserving returnTo=/member/profile. No automatic password retry, password persistence, token inspection or session-cookie change is added. Recovery state lasts only while the page is mounted; it is not an idempotency guarantee across reloads/tabs. Delayed Set-Cookie/server concurrency and live revocation remain separate release checks. Existing adapter/upstream contracts are unchanged.

## Auth

Avatar endpoint: POST /api/profile-photo accepts one multipart file only, requires same-origin mutation headers and a current approved/pending member. Rejects rejected members, query parameters, extra multipart fields, oversized/non-JPEG files and invalid JPEG prefix. Upload is fixed server-side to POST /upload/image with bucket=avatars and filename=avatar.jpg; the returned objectPath is passed directly to PATCH /me/profile as avatarPath. Browser receives only sanitized profile, never the path. Both steps use the verified bearer token; neither is retried. A failed second step can leave an unused upload; backend cleanup remains a release concern. JPEG prefix checking is not a full server-side decoder.

Browser requests use /api/auth/:action. Only explicit handlers exist.

| Action | Existing upstream | Browser result |
| --- | --- | --- |
| POST login/register | /auth/login or /auth/register | Sanitized profile and destination; accessToken stored only in cookie |
| GET session | /me | Whitelisted profile |
| POST forgot-password | /auth/forgot-password | Neutral acknowledgement |
| GET invite?code= | /invite-codes/:code | valid/message/reason; case preserved |
| POST registration-photo | POST /upload/registration/ticket then multipart /upload/registration/dcph-id | objectPath only |
| POST logout | No upstream call | Clears this browser session |

### Browser mutation ordering (P02, verified 2026-09-09)

The browser session coordinator takes one exclusive Web Lock for login, password rotation and local logout. Because browsers apply `Set-Cookie` before resolving `fetch`, a later coordinator operation cannot begin until the earlier cookie response has been received; this makes a queued local logout clear a completed login/password cookie rather than being overwritten by it. A tab with local session work queued ignores a sibling broadcast until its operation finishes, so a password-rotation broadcast cannot abandon a user-requested local logout. The coordinator does not alter the existing browser-only logout contract or call `logout-all`.

This is a progressive browser guarantee only. A browser without the Web Locks API remains functional but cannot gain cross-tab delayed-response ordering from client code alone. A response already emitted by an external/non-coordinating client, or a native/mobile session, still needs server-side session/device revocation to make a stale token harmless. The backend's existing `POST /auth/logout-all` revokes all devices and is intentionally not substituted for browser-only logout.

Lint/typecheck/build, 175 full unit checks and the 186-case desktop/mobile fixture browser run pass; two opt-in live Maps checks are skipped. The new fixture holds a password replacement response, queues local logout in a second tab, releases the `Set-Cookie` response, then verifies both tabs are sent to Login and the cookie is absent. This is browser fixture evidence, not a deployed/mobile revocation claim.

Auth expiresAt is Unix seconds. Upload-ticket expiry is milliseconds and is not used as session expiry.
Postgres token responses are required; null expiry/memory-mode sessions fail closed.
The backend may return private fields; z.object whitelists strip unknown fields before returning browser JSON.
Profile avatarUrl is restricted to credential-free HTTPS; invalid URLs become unavailable photos without rejecting the profile. Avatar paths remain stripped. Profile photo refresh rereads /api/auth/session; account statistics reuse the gated bookings/summary contract.

Sources: backend/src/modules/auth, modules/account, modules/upload, common/auth/jwt.ts.
Photo form performs JPEG conversion with createImageBitmap/canvas, at most 2200px longest side, then submits up to 5 MiB. Adapter bounds streamed requests, checks JPEG MIME/signature and keeps upload tickets server-side. Full malicious-image decoding limits and deployed upload throttling remain backend concerns.

## Member operations

The catch-all route /api/customer/[...path] is an allowlist, not an open proxy.
Every request validates /me with the cookie bearer token. Only members are admitted; rejected users cannot use operations. Pending users may edit personal details/email/password. Orders and inbox require approval.

| Method/path | Response |
| --- | --- |
| GET bookings?limit&offset&search&view | items,total,limit,offset,hasMore |
| GET bookings/summary | Own total/active/completed/cancelled/returnedToSender/needsAttention integer counts; B01 gate required |
| GET notifications/unread-count | Own unreadCount integer over all records; B01 gate required |
| GET bookings/:id | Whitelisted order details and history |
| GET bookings/:id/tracking | available/status, scoped rider recognition/contact fields and nullable recorded location; no rider IDs |
| PATCH bookings/:id/cancel | Empty JSON object; id and literal cancelled status |
| PATCH bookings/:id/reschedule | Strict newDate YYYY-MM-DD; whitelisted updated detail |
| POST bookings/:id/rating | Integer stars 1-5, optional comment <=500; id/orderId/stars/comment/createdAt |
| PATCH me/profile | Sanitized profile |
| POST me/change-email | message |
| POST me/change-password | message; rotates cookie from returned token |
| GET/PATCH me/notification-preferences | Four categories with inApp/push booleans; UI implemented; channel-specific PATCH |
| GET notifications?limit&offset | Notification array |
| PATCH notifications/:id/read | Notification |
| PATCH notifications/read/all | Count |
| DELETE notifications/:id | Boolean |
| DELETE notifications | Count |

Backend order service conceals cross-member IDs with 404. The adapter supplies only its verified bearer token; it never forwards browser Authorization, Cookie or arbitrary proxy headers.
Lists allow limit 1..200 and bounded nonnegative offset, reject duplicate/unknown parameters. B01 extends search to pickup address and treats SQL wildcard characters as literal search text. Existing callers retain the page envelope and default All view; notifications retain the array shape.
No mutation response is retried automatically. A failed current-password check does not clear the browser cookie. Expired /me responses also do not overwrite potentially newer password-rotation cookies.

## Release caveats

B01 rate limiting/proxy trust and full origin/security-header deployment checks remain. HttpOnly cookies reduce token exposure but do not replace XSS prevention.
No refresh-token endpoint is invented. Expiry/revocation requires sign-in.
Maps selection/tracking and signed proof viewing are implemented but require browser configuration/live acceptance. Browser push remains unimplemented.
Backend response fixtures validate the inspected contract, not the currently deployed server.

## Order details/actions (2026-09-07)

Sources: modules/booking/booking.controller.ts and booking.service.ts, modules/rating/rating.controller.ts and rating.service.ts, rating DTO and store/types.ts. These are existing contracts and do not require B01.

Detail adds optional canRate/rating, orderedByName/contact, failedAttemptCount, cached estimatedDeliveryMinutes/etaSource/etaComputedAt, pickupProof and pod. Proof exposes only signed HTTPS photo/signature URLs, capturedAt, coordinates, remarks and collection/payment fields. Raw storage paths, sender/rider/profile IDs and unrelated fields are stripped. Invalid/non-HTTPS media URLs become unavailable images. Images use no-referrer and bypass the shared image optimizer. Explicit refresh rereads detail for new signatures.

Cancel supports order_placed/confirmed/batched/assigned. Reschedule supports confirmed/batched/assigned/failed_attempt and moves BOTH preferred dates/all stops to newDate before reconfirming/rebatching. Browser checks fresh detail and capacity, but backend remains authoritative. It does not offer administrative variants. Rating uses canRate plus delivered/no existing rating; strict request forbids injected identity fields.

Actions have no automatic retry. Network/5xx/contract failures after dispatch lock further submission in the current page; read-only reconciliation checks for the resulting cancelled status, selected dates or saved rating. A page reload loses this in-memory lock, so backend idempotency/concurrency remains a release requirement. Browser preflight cannot close the backend race between eligibility/capacity reads and writes. No backend concurrency guarantee is claimed.

Tracking polls only while the page's order is out for delivery, stops on a terminal response/unmount and uses only the booking-scoped route. Global GPS/rider lookup paths remain blocked. Recorded locations older than two minutes, invalid times or future-skewed times are labelled old/unverified; errors distinguish retained data. Access-denied responses hide cached rider identity, and denied detail reads remove cached order/proof.

## B01 deployment gate and status semantics

`RENIER_API_QUERY_V1` is server-only and defaults to disabled. Only the exact value `true` enables new consumers. Deploy/verify the backend first, then enable the website flag. No automatic probing, empty-data fallback or client filtering substitutes for these endpoints. With the flag off, summary/unread-count and any `view` query return a safe 503 after session/approval checks, without calling the new upstream contract. Existing unfiltered orders/inbox remain available.

- `view`: optional `all|active|delivered|cancelled`, validated by a bookings-specific DTO. The adapter rejects duplicate/unknown query fields and notification `view` queries.
- Active: order_placed, confirmed, batched, assigned, out_for_pickup, picked_up, in_transit, arrived_at_hub, out_for_delivery, failed_attempt, rescheduled.
- Completed: exactly delivered. Returned-to-sender is terminal and visible in All, with its own summary count. Needs-attention is exactly failed_attempt.
- SQL and memory repositories apply sender ownership, view and case-insensitive literal search before pagination/count. Search covers reference, recipient, pickup and dropoff. Tied timestamps sort by id descending after createdAt descending.
- SQL uses parameterized owner/search/`order_status[]` values and server aggregate COUNT/FILTER queries; the website never downloads all orders to calculate totals. No migration is needed.
- Literal `/bookings/summary` is declared before `:id`; the member role and token determine owner. Incoming senderId cannot override it. Unread counts use the authenticated profile ID.
- Query cache keys include account and filter/page; home uses separate small active/all pages. URL changes reset search input, view changes reset offset, and a shrunken result set redirects to the last valid page. Inbox read/delete invalidates global unread count only after successful mutation.
- Future booking/cancel/reschedule implementations must invalidate `[member.id, "orders"]` and `[member.id, "order-summary"]` after confirmed success. They are not implemented in this milestone.

Source: booking controller/service and booking-query DTO; order and notification repositories in the sibling backend. Tests: customer-queries.spec.ts, app.e2e-spec.ts, website adapter tests and customer-queries browser tests. Fixture evidence does not certify deployed PostgreSQL or proxy behavior.

## P05/P06/P09 existing shipping and preferences APIs

All require approved membership in the website adapter. No B01 flag is needed.

| Adapter path | Existing upstream and contract |
| --- | --- |
| GET/POST addresses | /addresses; list array / sanitized created address |
| PATCH addresses/:id | Complete AddressDto, including coordinates, label, type, default, optional contact/notes/place. Browser owner/id fields rejected. |
| DELETE addresses/:id | {deleted:true}; preserve ownership-safe 404 |
| GET settings | Customer subset: deliveryFeePhp, cutoffTime, isPastCutoff, earliestBookablePickupDate, coverageAreas |
| GET ai/capacity/:date | Valid YYYY-MM-DD only; date/remainingCapacity/totalCapacity/usedCapacity/source/forecastedDemand |
| POST bookings | Scheduled DTO customer subset; no fee, sender override, remarks, item-photo or recipientId. Returns id/referenceCode/status and server fee/COD/collection values. |
| GET/PATCH me/notification-preferences | Four category pairs. PATCH accepts nonempty category/channel subsets, rejects unknown fields, sends only the changed boolean. |

Saved-address responses normalize missing/null addressType to sender and null optional text to undefined. PATCH retains metadata; a changed map selection replaces placeId (empty string clears an absent replacement). Defaults are independent flags; uniqueness is not promised. Saved address notes are not booking delivery instructions.

Booking dates are validated calendar dates without timezone serialization. Amounts use integer centavos; COD-off sends zero item amount while fee remains collectible. Server controls fee, dates, coverage and capacity. Client rechecks before review and again before the single POST; changed quote requires another explicit confirmation. This cannot provide transactional quote locking across a concurrent server setting change; returned values are authoritative. No idempotency contract exists. Transport/5xx/unreadable/invalid creation responses lock automatic/manual form resend and direct the member to Orders. Optional post-success address writes have independent uncertainty states.

Maps uses browser-only official Places New and Maps JavaScript APIs, not mobile REST requests. Search text/drag/new point invalidates selection, later async results are ignored by sequence, and explicit confirmation pairs returned address text with coordinates. Coverage uses live circles with the backend's 6371km Haversine semantics. No fallback coordinates are manufactured. Google widget/map APIs are mock-component-tested only until configured.

Account preference updates affect mobile as well; controls do not request browser notification permission. Existing backend persistence is asynchronous write-through and needs restart/cross-client verification. UI restores previous values after failed writes and offers refresh to resolve uncertainty.

## Same-day requests (B02/P07)

POST /api/customer/bookings/intraday requires an approved member, same-origin mutation headers and RENIER_API_INTRADAY_V1=true. It forwards only recipient, pickupLatitude/Longitude, dropoffLatitude/Longitude, addresses, itemDescription, `preferredDeliveryDate`, paymentOnDelivery and codAmount. Pickup is same-day; delivery may be today or later. No rider target, sender identity or client fee fields are accepted. Output is { order } with safe reference/status/amounts/intradayExpiresAt; assignedRider and private IDs are dropped. Missing COD-off codAmount becomes zero. Existing detail adds optional intradayExpiresAt. No automatic mutation retries. See NEWER-MOBILE-PARITY.md for the current contract comparison and SAME-DAY-DELIVERY.md for the earlier B02 history.

## Browser push ownership prerequisite (2026-09-08)

The earlier website-specific backend work supports owned `DELETE /notifications/device-token` with `{ token }` and an idempotent `{ unregistered: true }` response. Web token registration serializes rebinding and retires other owners. The newly cloned `renier-express` main at `872fd0f` does not include that DELETE route or repository operation, so `RENIER_API_PUSH_V1` must remain false against it. Exact divergence: [NEWER-MOBILE-PARITY.md](NEWER-MOBILE-PARITY.md); historical semantics and evidence: [MEMBER-RECOVERY-AND-PUSH.md](MEMBER-RECOVERY-AND-PUSH.md).

## Read-only website health

`GET /api/health` returns `{ status: "ok", api: "reachable" }` only for the configured API's valid health envelope; otherwise HTTP 503 `{ status: "unavailable" }`. It sends no credentials, follows no redirects, limits the response to 16 KiB and times out after three seconds. It checks API reachability, not database/storage/FCM health. See [RELEASE-SECURITY.md](RELEASE-SECURITY.md).

## Browser push continuation (2026-09-09)

F27/B03 browser implementation now includes explicit opt-in/disable, bundled worker, owner-checked generic delivery/clicks, token renewal and login/logout cleanup. Backend web payloads are data-only; mobile payloads stay compatible. Keep RENIER_API_PUSH_V1=false until Firebase web/VAPID, real-device delivery and target-domain checks pass. This supersedes earlier statements that browser lifecycle code is absent. [Contracts, setup, evidence and limits](BROWSER-PUSH.md).

B01 SQL acceptance (2026-09-09): seven isolated PostgreSQL checks now pass for >200-record totals/search/filters/paging/unread and owner isolation. Fixed notification timestamp ties using descending ID so pages do not duplicate/skip tied rows. Combined B01/B02/token integration: 20 PASS. Shared API rollout and trusted ingress remain; keep query gate disabled. [Evidence and setup](CUSTOMER-QUERY-ACCEPTANCE.md).

## Account concurrency update (2026-09-09)

Password/email mutations now verify the current locked profile by ID; password hash and token-version changes are atomic. Admin reset uses the same transaction boundary. Notification preference reads use durable storage and PATCH awaits a serialized merge/save; delivery reads current channel settings. Routes and response bodies are unchanged. See [ACCOUNT-DURABILITY.md](ACCOUNT-DURABILITY.md) for SQL evidence, failure behavior and remaining delayed-cookie/live acceptance limits. These backend changes require deployment before the preview benefits from them.

## Address-book recovery

Saved address create/edit and post-booking save now reconcile uncertain responses through GET addresses. Creation captures prior IDs before dispatch and accepts only one new exact match; editing requires its own ID. Delete reconciliation requires target absence. These checks never replay writes. Failed preflight prevents creation. Routes and payloads are unchanged; see [ADDRESS-BOOK.md](ADDRESS-BOOK.md) for limits.
