# Account durability and concurrency

> Historical record (September 2026). The current plan and progress register is [PLAN.md](../PLAN.md); project rules are in [AGENTS.md](../../AGENTS.md).

2026-09-09. These compatible backend changes keep the existing member web/mobile routes, DTOs and response shapes. No migration or website layout change is required. Shared deployment and real cross-client acceptance remain pending.

## Passwords and email

Credential mutations lock the profile row by immutable profile ID inside UnitOfWork. Password verification checks the current stored identity, active status and token version after acquiring the lock. A previously authenticated request cannot proceed with a stale token version after another password change or reset commits. Looking up the hash by ID also prevents a stale email snapshot from selecting another account after an email reassignment.

Password hash changes, token-version revocation and replacement-token creation are one transaction. If revocation or signing fails, the hash change rolls back. Admin password resets use the same locked transaction and dispatch their notification after commit. Competing password changes using the same old session yield one success and one unauthorized response. Competing email claims preserve database uniqueness and return the existing controlled 400 email-in-use message.

Seven new isolated SQL tests cover concurrent password changes, failed revocation rollback, admin-reset rollback and stale-session rejection, stale-email identity binding, competing email claims, concurrent preference patches and failed preference saves. This does not guarantee that delayed HTTP responses cannot replace a browser cookie after a later logout; that cross-request browser/session acceptance remains separate. No general serialization of all profile edits is claimed.

## Notification preferences

GET /me/notification-preferences reads the requesting profile's durable row and merges defined defaults. PATCH holds a per-profile transaction lock, reads the latest durable row, merges only supplied category/channel values and awaits persistence before reporting success. Concurrent partial updates preserve each other's fields. Failed writes reject the request without reporting a successful save or changing committed settings.

Category-aware notification dispatch reads the repository before deciding in-app/push delivery, so settings changed through another API instance take effect without restarting this instance. A preference-read failure logs a failed dispatch and sends neither channel; it does not silently bypass opt-out settings. Untagged notification calls retain their prior all-channel behavior. This change does not add retries or an atomic notification outbox; events may still be lost during a storage outage, and notifications already in flight are not recalled.

The legacy AppStore hydration/delegate remains available for legacy internal callers. Account HTTP mutations no longer use its fire-and-forget persistence path. Memory fixtures read their own store and do not contact external services.

## Verification

Backend build and 129 unit checks PASS, including two notification-dispatch regressions. Isolated SQL tests run only with explicit loopback B01/B02 URLs; test configuration ignores .env and live Directions remains opt-in. Final full suite: 72 E2E/integration checks PASS, five live Directions skipped. SQL schemas removed and isolated container stopped. Missing local Prophet/XGBoost modules use existing test fallbacks; model training is not verified.
