# Rating transaction acceptance

> Historical record (September 2026). The current plan and progress register is [PLAN.md](../PLAN.md); project rules are in [AGENTS.md](../../AGENTS.md).

2026-09-09. The existing POST /bookings/:id/rating contract is unchanged for web and mobile.

RatingService now executes its ownership, delivery status, existing-rating and delivering-rider checks and insert inside UnitOfWork, holding the shared booking-order advisory lock. Concurrent requests from two devices serialize: one saves and the second receives the existing HTTP 400 duplicate-rating message instead of a database uniqueness error. Reads still hide other members' bookings with HTTP 404. No migration or website gate is needed for this compatible backend change.

Three added checks in backend/test/intraday-postgres.e2e-spec.ts use actual PostgreSQL repositories and transactions to verify concurrent submissions and the rider aggregate, foreign-member reads/writes before and after rating, and delivered/POD eligibility. Combined B01/B02/device-token/rating integration: 23 PASS. Backend build and 127 unit checks PASS.

This verifies service/database behavior locally. Shared backend deployment and real web/mobile rating acceptance remain pending. The lock coordinates writers that use booking-order; it does not claim to serialize every administrative/status writer. Existing frontend uncertain-response reconciliation and confirmation placement remain unchanged.
