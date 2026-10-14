# B01 isolated PostgreSQL query acceptance

> Historical record (September 2026). The current plan and progress register is [PLAN.md](../PLAN.md); project rules are in [AGENTS.md](../../AGENTS.md).

Updated 2026-09-09. Source-level database acceptance complete; shared rollout/ingress acceptance remains.

## Findings and correction

Seven tests in sibling `backend/test/customer-queries-postgres.e2e-spec.ts` use actual PostgreSQL repositories and migrations. Each run creates a new `b01_<timestamp>` schema inside an explicitly allowed loopback test database, seeds synthetic records and removes only that schema. No shared customer database is used, and the suite never falls back to DATABASE_URL or reads .env.

The fixture creates 280 orders per member across all 14 order statuses, with tied timestamps, plus an empty account. Tests verify 280 total/220 active/20 delivered/20 cancelled/20 returned/20 failed-attempt aggregates, stable 17-item pages through every filter, owner isolation and out-of-range pages. Search covers reference/recipient/pickup/dropoff, case and whitespace, literal percent/underscore/backslash and an injection-shaped search string.

The 225-notification test exposed unstable sorting: PostgreSQL pagination returned only 221 unique IDs because records shared a timestamp. Notification ordering now uses `created_at DESC, id DESC`, matching the existing order-list convention. The memory test store uses the same ID tie-breaker for paged notifications. The test now sees every notification exactly once and verifies unread/read-all/delete-one/delete-all scope while another member's notification survives. No API response shape, status semantics, or mobile source changed. Offset pagination can still shift when new rows are inserted between requests; deterministic tie ordering does not claim snapshot isolation.

## Run

Reuse the isolated Postgres 16 test container documented in SAME-DAY-DELIVERY.md. From sibling backend:

```powershell
$env:B01_TEST_DATABASE_URL='postgresql://renier_test:isolated_fixture_only@127.0.0.1:55432/renier_b02'
npm run test:e2e -- --runInBand customer-queries-postgres.e2e-spec.ts
```

Only localhost/127.0.0.1 and exact database `/renier_b02` are accepted. This reuses the existing test database, not its previous schemas. Without the explicit variable the suite is skipped. Set B02_TEST_DATABASE_URL to the same isolated URL to run the B01/B02 suites together. Schema lifecycle uses generated names and restores original process environment after testing.

Combined verification: seven B01 SQL tests + 12 B02/token SQL tests + one token HTTP-controller test = 20 passing integration tests. The added memory pagination regression also passes. Final backend build/unit totals are in IMPLEMENTATION-STATUS.md.

## Remaining B01 release work

This supersedes earlier notes saying B01 SQL was only mocked. It does not replace deployment/mobile compatibility or trusted ingress throttling acceptance. Keep RENIER_API_QUERY_V1=false until the additive API is released and verified with designated shared accounts. Provider identity/proxy topology is still needed before safely separating adapter throttle buckets; no arbitrary forwarded IP is trusted and no throttling was disabled.

Final handoff (2026-09-09): backend build, all 127 unit tests and diff whitespace check PASS. Combined isolated B01/B02/token integration: 20 PASS. Website lint/typecheck/build, 160 unit and final 26 flags-off browser checks PASS; full 168 browser checks passed before the bounded final refinements. Preview restarted on port 3001 with query/intraday/push flags disabled; login HTTP 200. SQL schemas removed by tests and isolated container stopped. No shared deployment, customer mutation or live push.
