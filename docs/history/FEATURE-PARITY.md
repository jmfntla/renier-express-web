# Customer feature parity

> Historical record (September 2026). The current plan and progress register is [PLAN.md](../PLAN.md); project rules are in [AGENTS.md](../../AGENTS.md).

Updated 2026-09-08. Source baseline: sibling backend c2ff0d0659691f48a437be68ceb48abc97ab57c4 plus local B01 changes.

No feature is marked DONE on synthetic fixtures alone. All shared-API, cross-client and deployment acceptance below is pending. IP = IN PROGRESS; NS = NOT STARTED. B01 website consumers are default-off until the shared API contracts are deployed and verified.

| ID | State | Implemented | Remaining acceptance/work |
| --- | --- | --- | --- |
| F01 | IP | Direct sign-in entry and useful help | Approved legal/support release content; owner copy rule supersedes marketing introduction |
| F02 | IP | Login, validation, password visibility, role rejection | Returning-session convenience and real accounts |
| F03 | IP | Photo registration, JPEG conversion/removal/stale-decode handling, failed-upload recovery, duplicate-submit lock and uncertain-response sign-in recovery; private upload ticket | Live photo/approval, camera, approved legal consent |
| F04 | IP | Invite and legacy token prefill, case preservation, invalid-invite recovery and safe successful navigation | Shared invite/registration acceptance |
| F05 | IP | Neutral team-assisted recovery | Designated-account operational verification |
| F06 | IP | Pending profile/home and polling/manual check | Actual admin approval transition |
| F07 | IP | Rejected status/reason, suspended denial, logout | Live status transitions and support contacts |
| F08 | IP | Optional three-step guide with per-account completion, Skip and safe return; desktop/mobile tests | Real-device acceptance |
| F09 | IP | Website top navigation, bell/account dropdown, delivery overview/search and recent-order table with existing API; gated aggregate totals and active preview | Live API acceptance and B01 rollout remain; layout follows website conventions, not mobile placements |
| F10 | IP | Three-step scheduled booking, settings/capacity and COD | Live booking -> admin/rider acceptance |
| F11 | IP | Same-day mode, exact DTO, pending/outcome polling and uncertain-write protection; B02 SQL fixes tested | Migration 0004/shared API rollout, mobile/rider acceptance, capacity fallback policy; default-off intraday gate |
| F12 | IP | Places New/map/geolocation picker, coverage and stale-result handling | Restricted key/map ID and real SDK/device QA |
| F13 | IP | Saved pickup/recipient selection and independent post-booking saves | Live shared address round-trip |
| F14 | IP | Actual reference/totals, locked submission and uncertain-result handling | Live duplicate/error acceptance |
| F15 | IP | Paging/search; gated exact views, pickup search, URL state and page correction | PostgreSQL/deployed ownership, mutation-driven list changes |
| F16 | IP | Details, sender/contact, recipient/addresses/dates/item/payment and failed attempts | Live data and cross-client acceptance |
| F17 | IP | Actual history entries | Full repeat/return/reschedule history acceptance |
| F18 | IP | Cached estimate with source/calculation time, only out for delivery; no countdown claim | Actual model/standard estimates and stale-data acceptance |
| F19 | IP | Order-scoped tracking, rider identity/contact/photo/plate/rating, freshness/accuracy, deferred map/fullscreen/recenter and external location link | Live Google Maps and shared rider/device acceptance |
| F20 | IP | Confirmed cancellation, fresh status check, single submission and uncertain-result reconciliation | Backend atomic status race and cross-client acceptance |
| F21 | IP | Different nonpast date, fresh capacity/eligibility, explicit pickup+delivery effect, saved result and uncertain-write lock | Backend transactional capacity/stops race and live persistence |
| F22 | IP | Signed pickup/POD photos/signature, time/location/payment/remarks, keyboard viewer, expired-link refresh, lost-access removal | Real signed media/storage authorization and device acceptance |
| F23 | IP | canRate gating, 1-5 stars, optional 500-character comment, saved rating and write lock | Concurrent duplicate uniqueness and live persistence |
| F24 | IP | Shared address CRUD, search, category/default/notes handling and read-only uncertain create/edit/delete reconciliation | Real create/edit/delete and cross-client ownership |
| F25 | IP | Floating bell inbox with paging, confirmed read/delete/clear, keyboard dismissal and aligned controls; gated global unread refresh | Authenticated fixture coverage added; live ownership/persistence remains |
| F26 | IP | Eight controls, channel-only PATCH, rollback and refresh | Live durable/restart and cross-device persistence |
| F27 | IP | Browser opt-in, worker, owner validation, foreground refresh and cleanup implemented | Real Firebase/device/CSP acceptance; see BROWSER-PUSH.md |
| F28 | IP | Name/badge, signed avatar display/fallback/refresh, member-since date and B01-gated server statistics | Live signed storage/statistics and device acceptance |
| F29 | IP | Name/contact changes with uncertain-response lock and read-only saved-detail check; local avatar preview/resize, fixed-bucket upload and own-profile save with write locks | Live signed-storage/cross-client persistence and partial-upload cleanup |
| F30 | IP | Email/password forms, cookie rotation, two-tab replacement checks; uncertain email read-back and password sign-in recovery | Real cross-client revocation and delayed-response race acceptance |
| F31 | IP | Help and reachable unavailable content pages | Owner-approved terms/privacy/guidelines and verified contacts |
| F32 | IP | Confirmed local logout, cache clearing, cross-tab signals and authenticated two-tab/Back checks | Live/device acceptance and future push cleanup |
| F33 | IP | Global offline notice, read-only loaded detail, pre-send write rejection, reconnect without replay and denied-cache removal tested | Broader offline/privacy/accessibility checks |

| Backend package | State | Implemented / remaining |
| --- | --- | --- |
| B01 | IP | Owned queries/summary/unread counts pass seven actual isolated PostgreSQL tests with >200 records. Notification timestamp ties fixed. Deployed/mobile acceptance and trusted ingress throttling remain. |
| B02 | IP | Shared settings/reference, invitation migration, owned outcomes, locking and fallback stops implemented with isolated PostgreSQL evidence. Shared/mobile rollout and operational acceptance remain; see SAME-DAY-DELIVERY.md. |
| B03 | IP | Owned unregister and transactional web-token rebinding pass HTTP/isolated PostgreSQL tests. Browser lifecycle implemented; live supported-device delivery/configuration acceptance remains. |

## Deliberate compatibility decisions

- Completed is exactly delivered. Failed attempts and rescheduled orders are active; returned orders are terminal and remain visible in All. This corrects inconsistent mobile list/count presentation without changing mobile source or status transitions.
- New booking queries preserve the existing page envelope and default All behavior; notifications preserve their array response. Search now includes pickup address and treats percent/underscore as literal text.
- Booking sender overrides, delivery instructions and parcel image upload are not implemented features. The mobile form does not transmit sender/remarks as a working end-to-end contract. P06 must omit those dead controls and show account-derived sender identity.
- Registration currently confirms information accuracy. It does not claim consent to unavailable legal terms. Support contacts remain unavailable by owner confirmation.
- A backend allowlist or a starter route alone does not establish parity.

Verification details: IMPLEMENTATION-STATUS.md and DESIGN-QA.md. Keep this register synchronized with the master plan when features change.

## Browser push continuation (2026-09-09)

F27/B03 browser implementation now includes explicit opt-in/disable, bundled worker, owner-checked generic delivery/clicks, token renewal and login/logout cleanup. Backend web payloads are data-only; mobile payloads stay compatible. Keep RENIER_API_PUSH_V1=false until Firebase web/VAPID, real-device delivery and target-domain checks pass. This supersedes earlier statements that browser lifecycle code is absent. [Contracts, setup, evidence and limits](BROWSER-PUSH.md).

2026-09-09 backend acceptance update: F30 credential changes now have atomic hash/revocation and concurrent SQL evidence, including admin reset; delayed browser responses and live cross-client acceptance remain. Notification preference saves await durable transactions and dispatch reads saved settings across instances. Build/129 unit/72 E2E checks PASS with five live Directions skipped. These are source/local acceptance results; deployed behavior awaits rollout. See ACCOUNT-DURABILITY.md.
