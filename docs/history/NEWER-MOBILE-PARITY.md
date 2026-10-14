# Newer mobile/backend to member website parity

> Historical record (September 2026). The current plan and progress register is [PLAN.md](../PLAN.md); project rules are in [AGENTS.md](../../AGENTS.md).

Comparison date: 2026-09-09.

## Scope and repositories

`renier-express` and `renier-express-web` are separate repositories. The former is the mobile/backend monorepo and is the product-contract reference. The latter is the member-facing website.

This comparison uses:

- prior mobile/backend reference: `renier-express` commit `c2ff0d0659691f48a437be68ceb48abc97ab57c4` (2026-09-01);
- newly cloned mobile/backend source: commit `872fd0f4dbb3e1f2745b52511c935d6d797c4556` (2026-09-09);
- website baseline during the scout: `renier-express-web` commit `f00e7bf06c71bca27bb95d78d593c591023b1da8`.

The mobile/backend range contains 47 commits and changes 252 files, with 16,991 insertions and 2,794 deletions. This document separates member parity from phone-only, admin-only, rider-only and operational work.

## Member-facing changes in the newer source

| Area | Newer mobile/backend behavior | Website baseline | Reconciliation |
| --- | --- | --- | --- |
| Same-day booking | Pickup is today, while `preferredDeliveryDate` may be today or later. The endpoint defaults the field only for older clients. | The intraday DTO deliberately removed all schedule fields and could only represent same-day delivery. | Send and display a member-selected delivery date for same-day pickup. |
| Same-day eligibility | The daily cutoff applies. A rider must be available, assigned to a current route and have a GPS fix no older than 15 minutes within 15 km. Refusals distinguish no rider on route from no nearby rider. | The website showed generic acceptance copy and passed through server errors, but could not express the newer delivery-date choice. | Preserve the backend message, explain that availability is checked at submission, and avoid permanently disabling the choice after a refusal. |
| Same-day fallback | A declined or expired insertion moves pickup to tomorrow; a requested later delivery date is preserved unless it would be earlier than the new pickup. | Progress already reports returned pickup and delivery dates. | Keep the existing server-confirmed fallback display. |
| Rescheduling | Rescheduling changes delivery. An outstanding pickup stays on its existing date unless it is stranded in the past or after the new delivery date. A completed pickup never moves. Only changed stops are detached from batching. | Copy, response validation and browser fixtures required both pickup and delivery to become the selected date. | Relabel the field as delivery date, preview whether pickup stays or moves, accept the actual server-returned pickup date and reconcile uncertain writes by delivery date. |
| Pickup/delivery semantics | Stop-level contacts and addresses are now authoritative. Pickup identifies the sender; delivery identifies the recipient. | Website booking details already present separate Pickup and Delivery sections using sender/recipient data. | Retain the website layout; do not copy rider stop controls. |
| Payment display | The flat delivery fee is always due. COD adds the item amount. Mobile now displays flat fee, optional item amount and recipient total separately. | Website called the item amount “Cash on delivery” and the total “Total collection,” which could be unclear when COD is off but the fee remains. | Display COD as Yes/No and label the three monetary concepts explicitly. |
| Cancellation | Member cancellation has a confirmation and lower visual emphasis than reversible rescheduling. | Already implemented with a protected dialog, fresh eligibility read and uncertain-response recovery. | No parity change needed. |
| Status meaning | Cancelled/returned, failed-attempt, delivered and active states no longer share misleading colors; booking-history markers use the same meaning as the header. | Most order badges and all timeline markers used one primary color. | Add one shared status-to-tone mapping for tables, detail header and history. |
| Password recovery | A dedicated screen collects the email and accurately says the backend does not email a reset link; an admin verifies the request and sets the password. | A dedicated neutral flow already existed but its instructions were less explicit. | State the actual admin-assisted process without inventing contact details or promising an email link. |
| Account screens | Edit profile, change email and change password are reachable for member/admin/rider in mobile. | Member website already exposes these operations in Profile, including uncertain-result protection. | No new route needed for the member website. |
| Notification preferences | Mobile added actionable retry behavior for intermittent failures. | Website already shows API errors and offers explicit Refresh preferences. | No parity change needed. |
| Foreground push | Mobile mirrors foreground FCM into the operating-system notification tray and routes taps. | Website has a browser-specific service worker and foreground message handling behind a rollout flag. | Keep browser-native implementation; do not copy Flutter notification code. Backend compatibility remains listed below. |
| Greeting | Member home selects morning/afternoon/evening using Philippine time. | Website always said “Hello.” | Use Philippine time for the greeting. |
| Booking form validation | Mobile clears stale validation errors on interaction, labels the time window, removes a fake step counter and improves saved-address truncation. | Website has a real three-step flow, labelled time window, live controlled fields and full saved-address choices. | Preserve the website workflow; mobile placement fixes do not apply. |
| Address location | Mobile avoids autofocus over the map, reverse-geocodes the initial pin and prefers named Philippine results over plus codes. | Website picker did not autofocus and preserved a named initial selection, but reverse geocoding accepted Google's first result even if it was a Plus Code or raw coordinates. | Bias reverse geocoding to English/Philippines, prefer street/premise/route/place results, normalize known Philippine locality aliases and reject unnamed coordinates. Live Google acceptance remains separate. |
| Empty states and duplicate labels | Mobile corrected member Orders and Saved addresses empty/duplicate presentation. | Website had task-specific empty headings, but no first-booking action, and repeated a contact name when it matched the saved label. | Add a first-booking action and useful filtered-empty guidance; suppress the duplicate name while retaining the contact number. |

## Backend and infrastructure changes relevant to integration

The newer source also adds or changes:

- strict UUID parsing for deep-linkable booking, notification, batch, rider and proof IDs, returning a controlled 400 instead of a PostgreSQL cast failure;
- PostgreSQL timestamp parsing and expanded PostgreSQL/CI coverage;
- global throttler registration;
- simulation fixtures, an isolated simulation schema, virtual clock/control panel, scenario runner and teardown tooling;
- migration `0005_close_orphan_pickup_stops.sql`, which repairs pickup stops left open when an order skipped directly to a post-pickup state;
- bundled AI training data/model bootstrap and a truthful unavailable/training state;
- an APK download gateway and mobile release/version/branding changes;
- removal of release-shipped demo credentials plus a safe seed-password rotation script;
- admin invite-code inventory, rider coverage-zone management and extensive admin/rider screen corrections.

These items are not member website pages. The website benefits from the corrected shared API behavior but must not expose simulation, admin, rider or APK-management controls.

## Critical divergence: newer main versus earlier website backend work

The newly cloned `renier-express` main does **not** contain several website-specific backend additions recorded in the website project’s earlier working copy:

| Website expectation | State in `renier-express` `872fd0f` | Safe website behavior |
| --- | --- | --- |
| `GET /bookings/summary` | Route absent. | Keep `RENIER_API_QUERY_V1=false` until the backend capability is deliberately ported and accepted. |
| `GET /notifications/unread-count` | Route absent. | Keep the query-v1 gate off; the inbox list still works. |
| Remove/unregister an owned web device token | Only `POST /notifications/device-token` exists; repository has no owned delete operation. | Keep `RENIER_API_PUSH_V1=false`; do not claim browser push lifecycle acceptance. |
| Durable notification preferences | Current `AccountService` reads/writes `AppStore`; it does not use the PostgreSQL preference repository. | UI remains usable, but do not claim restart/cross-instance durability against this backend. |
| Transactional password/email mutation protections | Current code verifies by the session email and performs verification/write/token-version operations separately. | Website uncertainty safeguards remain useful, but server concurrency guarantees need a separate backend reconciliation. |

Fixture-only website tests cannot prove these missing routes or persistence guarantees. They must remain visibly gated/documented until the newer backend receives and passes the corresponding integration work.

## Explicit exclusions from the member-first website pass

- Admin invite-code, order, batch, analytics, AI and rider-management pages.
- Rider route, proof capture, delivery execution, earnings and coverage controls.
- Mobile bottom navigation, root-tab app bars, Android permissions, launcher icons and Flutter tray implementation.
- Simulation control pages and APK distribution UI.
- Placeholder support contacts or unapproved legal content.

Admin website capability may be planned later as a separate authenticated role package. It must not be mixed into member routes or weaken the website’s existing member-only adapter allowlist.

## Acceptance for this parity pass

- Same-day requests carry the selected delivery date and present pickup/delivery dates distinctly.
- Rescheduling describes and validates the current delivery-only contract and trusts the server-confirmed pickup date.
- Payment and status presentation match the newer mobile semantics on desktop and phone widths.
- Recovery wording describes the real admin-assisted process.
- Existing member navigation, address, notification, profile, security and accessibility behavior does not regress.
- Lint, strict typecheck, production build, unit/component tests and relevant desktop/mobile Playwright suites pass.
- No backend/mobile/deployment/shared-account mutation is performed.

## Completed implementation and verification

Completed 2026-09-09 in the member website:

- intraday requests now validate, send, review and confirm a separate `preferredDeliveryDate`;
- pending same-day results display the requested delivery date and accurately describe decline/expiry fallback;
- rescheduling is labelled and verified as a delivery-date change, preserves the server-returned pickup date and reconciles uncertain outcomes by the delivery date;
- order detail separates COD participation, flat delivery fee, optional item amount and recipient total;
- one shared status-tone mapping is used by order tables, the detail header and history markers;
- member Home uses a Philippine-time morning/afternoon/evening greeting;
- password recovery explicitly describes the administrator-assisted flow and makes no reset-link promise;
- reverse geocoding now prefers named Philippine street/place results, normalizes known locale aliases, strips a usable locality from a leading Plus Code only as a fallback, and rejects raw coordinates;
- first-time Orders provides a direct booking action, filtered-empty results give corrective guidance, and saved-address cards avoid duplicate label/contact names;
- rescheduling previews the pickup date consequence after a member selects the new delivery date;
- public Help uses the same administrator-assisted, no-email-link recovery explanation as the recovery screen;
- README, API contracts, same-day and deployment documentation now warn about the conflicting `0004` migration histories and current backend-main omissions.

Evidence:

- `npm run lint`: PASS;
- `npm run typecheck`: PASS when run alone (a simultaneous build/typecheck attempt raced over Next's generated `.next/types`; the serial rerun passed);
- `npm run build`: PASS;
- `npm test`: 179/179 PASS;
- full `npm run test:e2e`: 190 PASS, two explicitly opt-in live Maps checks skipped;
- affected auth/intraday/order-action/order-evidence/navigation run: 58/58 PASS;
- second-pass auth/query/order-action/shipping run: 70/70 PASS after rebuilding the production bundle;
- default-off compatibility run: 46/46 PASS;
- final rebuilt intraday run: 14/14 PASS.

Desktop and phone screenshots for the changed reschedule and same-day result flows were inspected. Dialog containment, readable wrapping, navigation placement and page width were intact. Tests used fixtures only; no backend, mobile, deployment, live Maps or shared customer operation occurred.
