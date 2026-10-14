# Owner setup for live and release QA

The automated fixture suite works without accounts. Real-backend and cross-client acceptance need designated staging accounts, existing order data, coordinated rider/admin actions and human device evidence. No designated QA accounts were available when this checklist was prepared. None of the live or manual cases below is recorded as PASS.

The website must continue using the existing backend endpoints. Create accounts and seed orders in `renier-express` under that repository's workflow; this website suite does not create accounts, promote members, simulate riders or modify the backend.

## What to provide

| Item | Required state or detail | Used for |
| --- | --- | --- |
| Member A | Active member, approved registration, email confirmed. Dedicated QA mailbox and phone. | Main read-only and approved write checks. |
| Member B | Different active, approved member with an existing order and saved address; dedicated QA mailbox. | Two-way ownership isolation. |
| Member C | Active member, pending registration, email unconfirmed. | Pending page, Profile access, email reminder and guarded APIs. |
| Member D | Rejected registration with a known rejection reason. | Reason display and route guards. |
| Member E | Suspended (`isActive=false`) member. | Refusal at sign-in, no session cookie. |
| Rider | Active test rider using the rider app; owner holds credentials. | Website role refusal; real same-day acceptance, tracking and proof. |
| Admin | Active test admin using the admin app; owner holds credentials. | Website role refusal; confirmation, batching, assignment and status changes. |
| Existing orders | Member A orders in the states below, Member B foreign order ID. | Detail, evidence, tracking, action eligibility and ownership checks. |
| Approved write inputs | Real covered pickup/dropoff coordinates, address text, recipient name/phone, future dates and a small positive COD amount. | Dedicated run-labelled bookings/addresses. |
| Mailbox access | Owner can receive six-digit codes for QA addresses. New QA mailbox for email changes and a replacement QA password. | Confirmation, change email, password reset/change. |
| Devices/operators | macOS Safari with VoiceOver, iPhone Safari, Android Chrome, desktop Chrome/Edge/Firefox, rider and admin operators. | Manual accessibility, device and cross-client acceptance. |
| Support contacts | Working support and privacy email addresses, telephone numbers, availability and expected response time. | Contact/legal release readiness. Current real contacts are unavailable. |
| Google Maps key | Browser key configured for the required Maps/Places APIs and restricted to the exact QA/deployed origins. | Live map search, click, location and coverage. |

Provide passwords through a local ignored environment file or a CI secret manager. Do not paste them in chat, issues, PR descriptions, run records or committed files. The suite disables traces, screenshots and video to keep login payloads and session tokens out of artifacts. Owner-captured evidence must also omit passwords, codes, cookies, signed media query strings and tokens.

## Local account configuration

Use Node 24 and build the website before the live run. Save the following variable names in `.env.qa-live.local` at the website repository root (the repository ignores `.env*`). Fill the values privately; Member A is required for execution; absent optional accounts produce SKIP rather than PASS. With no Member A, the runner refuses execution before starting the server. Member A and B must be different users.

```dotenv
QA_MEMBER_A_EMAIL=
QA_MEMBER_A_PASSWORD=
QA_MEMBER_B_EMAIL=
QA_MEMBER_B_PASSWORD=
QA_MEMBER_C_EMAIL=
QA_MEMBER_C_PASSWORD=
QA_MEMBER_D_EMAIL=
QA_MEMBER_D_PASSWORD=
QA_MEMBER_E_EMAIL=
QA_MEMBER_E_PASSWORD=
QA_RIDER_EMAIL=
QA_RIDER_PASSWORD=
QA_ADMIN_EMAIL=
QA_ADMIN_PASSWORD=
QA_ORDER_DATA_FILE=test-results/live-input/orders.json
QA_WRITE_DATA_FILE=test-results/live-input/writes.json
LIVE_ALLOW_WRITES=false
LIVE_RUN_ID=owner-read-20261014-01
LIVE_PORT=3004
LIVE_ARTIFACT_DIR=test-results/live
```

Empty account pairs are allowed; a partially filled email/password pair is a configuration error. Use a new `LIVE_RUN_ID` for each invocation. A repeated ID must not overwrite the cleanup manifest of a previous write run. The runner starts its own website server on `127.0.0.1:3004` and never reuses another server. Ports 3001–3003 are reserved for development/fixtures. The runner pins `RENIER_API_BASE_URL` to `https://renier-api-staging.up.railway.app`; any conflicting backend URL is refused. It does not read or copy the backend/mobile `.env` files.

Run the safety checks and inspect the test inventory without contacting staging:

```sh
npm run test:live:safety
node --env-file=.env.qa-live.local scripts/run-live.mjs --list
```

After the owner approves a read-only staging run:

```sh
npm run build
node --env-file=.env.qa-live.local scripts/run-live.mjs
```

`npm run test:live` also works when the variables are already exported in the process environment. Browser tests use WebKit desktop and iPhone projects, one worker and zero retries. The read-only run signs in to obtain sessions and makes GET requests; it does not create accounts, complete onboarding, request emails, change preferences, mark notifications read, upload photos or change baseline data. The browser guard blocks unexpected mutations and external requests except HTTPS images from storage origins observed in trusted API media fields. Direct browser calls to the backend are refused.

The read-only suite checks exact signed-out return paths; security headers; approved sessions and HttpOnly/SameSite cookies; local/session storage; order pagination/search; settings/capacity/address/inbox/preferences contracts; main page rendering; manifest order detail/proof/tracking/rating eligibility; Member A/B read isolation; pending/rejected/suspended states and admin/rider refusal. The HTTP preview cannot demonstrate Secure-cookie behavior on a deployed HTTPS origin. Existing proof files, expiry refresh, profile count accuracy and all action/UI parity still need the acceptance steps below.

## Existing order manifest

Save `orders.json` under the ignored path above. Use actual staging IDs; these are selectors for existing records, not permission to mutate them. The suite validates the owner of every Member A order and reads both members' order lists. Use a stable test-data window so admin/rider actions do not change the expected status during this run.

```json
{
  "memberAOrders": [
    {
      "id": "OWNER_PROVIDED_ID",
      "expectedStatus": "out_for_delivery",
      "tracking": true,
      "pickupProof": true,
      "deliveryProof": false,
      "canRate": false
    },
    {
      "id": "OWNER_PROVIDED_DELIVERED_ID",
      "expectedStatus": "delivered",
      "tracking": false,
      "deliveryProof": true,
      "canRate": true
    }
  ],
  "memberBOrderId": "OWNER_PROVIDED_FOREIGN_ID"
}
```

Add distinct orders for `order_placed`, `confirmed`, `batched`, `assigned`, `picked_up`, `in_transit`, `arrived_at_hub`, `out_for_delivery`, `failed_attempt`, `delivered`, `cancelled` and `returned_to_sender`, where the staging seed supports them. For relevant cases include parcel dimensions/weight/handling flags, COD and non-COD totals, ETA with `etaComputedAt`, pickup photo, delivery photo/signature and an already-rated delivered order. Include an older saved address that no longer satisfies current validation to check edit access manually. The upstream QA seeder and its teardown manifest are maintained by `renier-express`; owner-created or seeded data is not cleaned by this website runner.

Omitting proof/tracking/rating expectations means those expectations are not tested. No orders is not acceptance evidence. Two-way foreign order checks need at least one existing order for both members. An address-list isolation pass alone does not establish address mutation isolation; the write suite verifies that using its own new records.

## Approved write run

First agree on the run ID, covered coordinates, test dates, small COD amount, accounts, maximum created records and the cleanup owner. Save `writes.json` privately under the ignored input directory. It must have `address` and `booking` objects matching `src/lib/api/shipping.ts` (`addressInput` and `scheduledBookingInput`). Provide all booking fields, including a positive `codAmount` for the COD variant; declare parcel dimensions together and optional handling fields when those need acceptance. Set `address.isDefault` to `false` to preserve existing defaults. Do not invent map coordinates or use a real customer's details.

The automated write suite creates, edits and deletes sender/recipient addresses owned by Member B; verifies Member A cannot PATCH/DELETE them; and creates one COD and one non-COD scheduled booking per browser project, verifies saved fields/server totals, then cancels each. A complete default run creates four addresses and four bookings across desktop/phone, all labelled `QA <run-id> ...`. Booking cleanup is cancellation, because there is no website booking-delete endpoint. It may leave legitimate booking history/inbox notifications; do not bulk-delete baseline notifications.

Enable writes only after approval for that specific run:

```dotenv
LIVE_ALLOW_WRITES=true
LIVE_RUN_ID=owner-write-20261014-01
```

```sh
node --env-file=.env.qa-live.local scripts/run-live.mjs writes.spec.ts
```

Each attempted creation has a private manifest persisted before sending it. If the response is lost, the suite finds a single record carrying the exact run label and attempts cleanup; it never resends creation. Only records created by this run can be edited/cancelled/deleted. Before any cleanup write, the suite verifies the current session against the persisted owner ID and rereads the exact QA label; a wrong creation receipt cannot authorize deleting/cancelling a baseline record. Cleanup runs even after an assertion failure. A failed or ambiguous cleanup marks `cleanup-required` and fails the run. Stop before another write run; the owner must reconcile those manifest entries on staging. Do not delete manifests or reuse their run IDs until cleanup is verified. Avoid concurrent rider/admin progression of automated bookings: a booking that has progressed beyond cancellable states requires owner cleanup.

Password/email/onboarding/avatar/preferences/notification destructive operations, reschedule, rating, same-day dispatch and baseline record edits are excluded from this automated mutation policy. Execute them in the coordinated manual acceptance run below, with explicit scoped approval and documented restoration/cleanup. The suite's current write pass alone cannot mark every Phase 5/7 case DONE.

## Coordinated account and cross-client acceptance

Use [cross-client-acceptance.md](cross-client-acceptance.md) to record each actual result, IDs/run labels and evidence. Before account changes, confirm the mailbox, recovery path and replacement password privately. Keep an untouched approved ownership account for comparisons.

1. Sign in as Member A on the website and member app. Compare Home groups, all order pages/filters/search, exact reference/status/dates, Profile total count and recent-status counts, saved addresses, inbox and preferences. Record known upstream discrepancies separately.
2. With Member C, verify pending navigation/Profile access and the unconfirmed reminder. Admin approval is a write to this designated account; check that the website's Check status sees approval and onboarding appears. Completing onboarding should be remembered in the app. Prepare a replacement pending account if this baseline is needed again.
3. Receive and submit an email confirmation code. Request email change to the dedicated new QA mailbox; test wrong code and cancellation, then optionally confirmation. Confirm Profile shows the actual email and sign-in works with the final address. Restore/cancel pending changes and record the final login address privately.
4. Perform password reset with the emailed code and sign in with the replacement password. Perform password change, then verify other app/browser sessions end. Do not change the credentials of accounts used by an active automated run.
5. Preview/cancel/save a QA profile photo and verify it in the app; refresh expired photo/proof links. Remove or restore the QA photo as agreed.
6. Book a run-labelled scheduled delivery with parcel dimensions/weight/handling and COD. Compare reference, sender/recipient, dates and server totals in member/admin apps. Confirm/batch/assign from admin, then reschedule from website only while permitted; compare server-confirmed delivery and pickup dates across clients.
7. Rider starts pickup, sends location and completes with payment/proof/signature. Verify website tracking and recent recorded time, status/inbox updates within one minute, closed tracking hiding, delivered proof and rating eligibility. Rate once on the website and verify saved rating in the app.
8. Add/edit/delete run-labelled addresses in each client and compare both directions. Toggle one notification channel and compare the app, then restore the initial setting. Use only run-generated notifications for read/delete cases; never clear the entire pre-existing inbox without separate explicit approval.
9. Cancel a separate run-labelled cancellable order and verify all clients agree. Do not attempt to restore a cancelled baseline order.
10. Reconcile/cancel/delete all run-created records; confirm account email/password/preferences/photo final state privately and record remaining history/notification artifacts. Human result rows remain SKIP until observed.

## Same-day pickup and live Maps

Keep deployment `RENIER_API_INTRADAY_V1=false` until Phase 5 acceptance passes. The automated W3 suite keeps same-day disabled; it never dispatches a rider. Use a separate coordinated website preview with `RENIER_API_INTRADAY_V1=true` and the staging API after scoped owner approval. Rebuild with the intended feature configuration if required.

The owner must provide a rider who is available, online in the rider app, inside the backend's required proximity to the approved pickup coordinates, with recent GPS permission/location updates, working push/inbox access and no conflicting job. Schedule the test before the configured daily cutoff. Compare actual settings/capacity rather than assuming a hard-coded cutoff/fee.

Observe a no-nearby-rider refusal with the draft retained and scheduled fallback. Then create a labelled same-day request and observe waiting/deadline; rider accepts inside the backend's 10-minute acceptance window, then progresses it to completion. Use a separate labelled request for decline/expiry; verify tomorrow's pickup and delivery dates from the server across clients. Record actual local time, settings, rider position age, acceptance/expiry time and cleanup. This needs the rider/admin operators; a fixture or automated API response is not live dispatch evidence.

Set the existing `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` privately for a build that must exercise Maps. Restrict the browser key to exact authorized development/fixture/live-preview/deployed referrers, including their ports (fixture `http://localhost:3002`, live preview `http://127.0.0.1:3004`, and the owner's HTTPS deployment). Restrict the APIs to those used by the existing location picker. Test search suggestions, choosing a result, map click, current location permission allowed/denied, out-of-coverage refusal and phone keyboard/scroll. Do not publish an unrestricted key. The existing fixture-suite Maps opt-in is separate; use `TEST_LIVE_MAPS=true PLAYWRIGHT_BROWSER=webkit npm run test:e2e -- maps-live.spec.ts` after configuring the key and building. See `tests/browser/maps-live.spec.ts` for the scenarios.

## Human device/accessibility/security evidence and release sign-off

Use actual browser versions and devices, not only emulation:

| Check | Owner/operator must record |
| --- | --- |
| VoiceOver macOS Safari and iPhone | Sign in, booking/map, tracking, cancellation and inbox: spoken labels/order/status/errors, focus restoration and result. |
| Actual 200% browser zoom and 320 px viewport | No missing content or unwanted sideways scroll in each core flow/dialog. |
| Desktop latest Safari/Chrome/Edge/Firefox | P1 happy paths, browser/version, date and defects. |
| iPhone Safari and Android Chrome | Sign in, map booking, track, inbox on real hardware; permission behavior. |
| HTTPS deployed security | Secure + HttpOnly + SameSite session cookie, no credentials in web storage, session isolation, server-only settings absent from served browser assets. |
| Slow connection | Loading/retry states, draft retention, no duplicate mutation, no replay after reconnect. |
| Support contacts | Owner confirms each published address/number works and provides permission to publish it. |

Use `docs/qa/runs/TEMPLATE.md` for the release record. Link private redacted artifacts, list every PASS/FAIL/SKIP/ERR and defect severity, record exact website/upstream commits and environment, and leave all unobserved manual cases SKIP. Sign-off needs owner name/date, accepted S3/S4 defects with reasons, every required P1 PASS, no open S1/S2 and completed cleanup. An automated agent cannot supply the owner's sign-off or invent human/device evidence.
