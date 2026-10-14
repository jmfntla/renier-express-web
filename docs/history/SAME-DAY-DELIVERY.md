# Same-day requests: B02 / P07 handoff

> Historical record (September 2026). The current plan and progress register is [PLAN.md](../PLAN.md); project rules are in [AGENTS.md](../../AGENTS.md).

Implemented 2026-09-08. Deployment and shared mobile/rider acceptance are still required. The website uses the existing backend only.

> Current-source note (2026-09-09): this document records an earlier website-specific B02 backend branch. The newly cloned `renier-express` main at `872fd0f` has a different migration `0004` (simulation isolation) and does not contain the invitation-ownership migration described below. Its current intraday DTO does add `preferredDeliveryDate`, daily-cutoff enforcement, recent-rider-location checks and specific availability errors. Keep the website flag off until the deployed backend is identified and accepted. See [NEWER-MOBILE-PARITY.md](NEWER-MOBILE-PARITY.md).

## Member flow

The existing Book a delivery wizard offers Schedule a delivery and Request same-day pickup when RENIER_API_INTRADAY_V1=true. Switching modes retains the scheduled draft and never submits. Same-day hides the pickup date and time window but accepts a delivery date of today or later, uses a separate allowlisted DTO, checks current fee/coverage again before writing, and sends one POST /bookings/intraday. The adapter drops assignedRider, sender IDs and any invitation target; it exposes the order reference, deadline and collection amounts. COD-off missing amount normalizes to zero.

A successful response means request sent, not pickup confirmed. The result and order detail read the same owned booking, polling every 15 seconds while pending in the foreground. Acceptance and decline/expiry use actual server history and dates. A local deadline never invents an outcome or creates a replacement booking. No-rider 409 keeps the draft for an explicit scheduled choice. Lost/5xx/unreadable responses lock resubmission and direct the member to Orders. The lock is not durable idempotency across reloads.

## Shared backend changes

- Intraday uses SettingsService fee/coverage and the same ReferenceCodeRepository sequence as scheduled creation. Migration 0004 catches the counter up to existing reference suffixes without lowering it.
- Migration 0004 adds orders.intraday_rider_id referencing rider_profiles. Only the invited rider can accept/decline; the supplied batch must belong to that rider. Acceptance requires a current-day batch. Legacy pending orders with no invitation target cannot be claimed; expiry safely queues them.
- Creation, acceptance, decline, expiry, cancellation and rescheduling use UnitOfWork. Order transitions share booking-order locks; capacity checks share booking-capacity locks with scheduled creation. A failed stop/history write rolls back its transaction. Notifications and route optimization follow commit.
- Fallback creates exactly one unassigned pickup and delivery stop for tomorrow, with sender pickup contact and recipient delivery contact. Repeated expiry/decline cannot duplicate them. Updated responses return committed order state.
- Cancel detaches stops even for an accepted intraday order still marked confirmed. Batch generation excludes cancelled/terminal/completed stops so cancellation cannot resurrect a booking.
- PostgreSQL DATE values stay calendar strings (OID 1082), avoiding a local-midnight/UTC previous-day shift found in real SQL tests.

The existing operational next-day fallback policy is preserved even if tomorrow is full. Its capacity lock serializes against new bookings but does not reject an already-created fallback. Capacity priority/overflow handling needs owner/operations acceptance. General admin batch/status writers do not all share these new locks; broader operational races remain a release check. Notification delivery and route optimization are not an atomic outbox.

## Isolated PostgreSQL tests

The opt-in test test/intraday-postgres.e2e-spec.ts accepts only B02_TEST_DATABASE_URL pointing to localhost/127.0.0.1 and database renier_b02. It never falls back to DATABASE_URL. It creates a timestamped schema, applies all four migrations there, tests real PostgreSQL repositories/transactions/advisory locks and removes only that schema. Notifications, route optimization, AI capacity and clustering are test doubles; batch discovery/planning/persistence is real. No shared staging data is touched.

Example PowerShell from backend:

```powershell
$env:B02_TEST_DATABASE_URL='postgresql://renier_test:isolated_fixture_only@127.0.0.1:55432/renier_b02'
npm run test:e2e -- --runInBand intraday-postgres.e2e-spec.ts
```

Eleven SQL checks cover interleaved/concurrent references, capacity reservation, different-rider ownership, accept/decline and expiry races, fallback batching, transaction rollback without notifications, cancellation races and non-resurrection, expired acceptance/legacy invitation handling, migration catch-up and concurrent rescheduling. The local test container is renier-b02-pg-20260908 (Postgres 16, loopback port 55432); no product service points to it.

## Verification results

Website lint/typecheck/build and 123 unit tests PASS; full 134 browser checks PASS plus 12 B01/intraday-off compatibility checks. Backend build, 125 unit tests, 42 application E2E tests and 11 isolated PostgreSQL checks PASS. Existing application tests log missing Prophet/XGBoost dependencies; model training is not verified. Desktop/mobile pending screenshots inspected. No live migration or deployment performed.

## Rollout and remaining acceptance

1. Review and release the sibling backend change set with migration 0004 through the normal deployment process. Do not enable the website against the old intraday API. A read-only migration audit from earlier work covered only 0001-0003; 0004 has not been applied to shared staging.
2. Verify designated member/rider accounts in the mobile app: request notification, invited rider acceptance, route update, rejection of another rider, decline/expiry and next-day batching. Check live settings, capacity policy, real routing, notification delivery and storage/Maps independently.
3. Enable RENIER_API_INTRADAY_V1=true and restart the website only after that acceptance. It is independent of B01; keep RENIER_API_QUERY_V1=false until B01 acceptance. Disabling the intraday flag hides creation and rejects adapter POST while existing owned order details remain readable.
4. Broader release work remains browser push/B03, onboarding, offline/accessibility/CI, shared-account verification and approved legal/support content. This feature implementation does not certify full member parity or production readiness.
