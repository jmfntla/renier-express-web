# Backend environment audit

> Historical record (September 2026). The current plan and progress register is [PLAN.md](../PLAN.md); project rules are in [AGENTS.md](../../AGENTS.md).

Inspected the owner-supplied sibling backend `.env` on 2026-09-08. Secret values are intentionally omitted.

## Changes and verified results

- Repaired Firebase private-key quoting so the backend's dotenv parser loads the entire PEM. Node crypto successfully parses the resulting private key.
- Added the missing Firebase project ID derived from the supplied service-account email. Follow-up credential authorization PASS: Google issued an access token (never displayed or persisted). No push message was sent; delivery remains unverified.
- Preserved all other parsed backend settings. The backend `.env` is Git-ignored.
- Authenticated, read-only S3 HeadBucket succeeded using the supplied endpoint/bucket/credentials. Upload, download and deletion permissions were not exercised.
- The website's configured shared API returned HTTP 200 for `/health` and HTTP 401 for unauthenticated `/me`.
- Website configuration remains server-only API origin plus local website origin. Backend secrets were not copied into it. B01 remains disabled by default.

## Outstanding setup

The owner replaced the Railway reference with a resolved external PostgreSQL URL. URL syntax and read-only connectivity PASS; `postgresql://` is required as the scheme (the driver also supports `postgres://`). The saved value has no stray backslash or whitespace. A READ ONLY transaction confirmed the relevant customer tables exist and all three repository migrations are recorded in schema_migrations, with none pending. Migration inventory does not establish full schema equivalence or business-flow acceptance.

The original connection was unencrypted. Verified-certificate TLS failed with SELF_SIGNED_CERT_IN_CHAIN. The backend's existing `PG_SSL=require` option successfully negotiated TLS, and that setting was saved to the local backend environment. Its current implementation uses rejectUnauthorized=false: traffic is encrypted, but certificate identity is not verified. A trusted CA and certificate-verifying configuration remain a hardening task. No schema/data writes were executed.

Do not start the backend solely as a connectivity check: its default startup runs migrations and may initialize shared configuration. This audit did not boot it, migrate, seed, or mutate customer data.

Local `.env` edits do not update deployed Railway variables. Apply the corrected Firebase settings to the deployed service through its normal deployment process when appropriate. Existing API_BASE_URL/APP_SCHEME values in the supplied backend file are not referenced by current backend source.

2026-09-09 update: the owner explicitly supplied a Maps key, now configured in the website's ignored local environment. Actual Google browser loading returned `ApiTargetBlockedMapError`; API authorization needs correction. Map ID is optional after the standard-map implementation. Do not reuse backend credentials automatically. Browser push lifecycle is implemented but real Firebase configuration/device delivery remains pending. See BOOKING-AND-MAPS.md and BROWSER-PUSH.md.
