# Booking and Maps acceptance

> Historical record (September 2026). The current plan and progress register is [PLAN.md](../PLAN.md); project rules are in [AGENTS.md](../../AGENTS.md).

Updated 2026-09-09. This document separates completed website behavior from live Google and shared-service acceptance.

## Implemented booking flow

- Pickup and recipient locations from saved addresses or Google address search, map clicks, dragged point, map center or browser geolocation. Recipient contacts populate from saved recipient addresses and remain editable.
- Coverage checks on both locations; changing a location invalidates its old selection until confirmation. Cancel restores it. Search, pin and geolocation responses cannot overwrite a newer selection.
- Parcel description, recipient mobile validation, pickup/delivery dates, Philippine cutoff, preferred time window, optional COD and centavo-safe collection totals.
- Review step with a fresh service fee, coverage, date and capacity check. Submission repeats those checks; changed terms require review and full dates cannot submit.
- One submission at a time, returned reference/fee/collection confirmation, order-detail navigation and optional address saving after confirmation. Lost/unreadable write outcomes block repeat submission and direct the member to Orders. This is an in-page guard, not durable backend idempotency across reloads/devices.
- Same-day request, rider acceptance/decline/expiry and next-day fallback are implemented behind `RENIER_API_INTRADAY_V1`. The local preview leaves it disabled until shared migration/API/mobile acceptance.

## Maps configuration and current blocker

Owner confirmed their coworker controls Google Cloud and will report when configured. Give the coworker [GOOGLE-MAPS-SETUP.md](../GOOGLE-MAPS-SETUP.md); do not keep requesting access or retrying Google before that update.

The owner supplied the existing Maps key on 2026-09-09 and authorized its use for the website. It is now set as `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` in ignored `.env.local`; its value must not be copied into documentation or source. `GOOGLE_MAPS_API_KEY` in a mobile/backend environment is not read automatically by Next browser code.

`NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` is now optional. With an ID the website uses advanced markers; without one it uses the standard Google map and a draggable circle as a location point. Rider tracking supports the same standard map option. The circle is a point indicator, not a GPS accuracy or service-radius claim. No deprecated Marker or demo map ID is used. Map center selection gives keyboard users an additional way to choose coordinates.

The real browser reached Google, which returned **ApiTargetBlockedMapError**. This confirms a Google key/API restriction blocker, not a Docker or website environment-loading failure. Live map, search and geocoding acceptance did **not** pass. Do not retry unchanged configuration repeatedly or describe Maps as live-ready.

In the key's Google Cloud project, enable Maps JavaScript API, Places API (New) and Geocoding API and allow them under the key's API restrictions. Preserve existing mobile API access. Public release should use a website-restricted key covering the real website referrers; do not change a shared mobile key's application restriction in a way that breaks mobile. A key change requires rebuilding/restarting the website; a Google-side restriction change requires a fresh page load after it propagates.

Provider references: [advanced markers and map IDs](https://developers.google.com/maps/documentation/javascript/advanced-markers/overview), [standard circle overlays](https://developers.google.com/maps/documentation/javascript/shapes#circles), [API target restriction error](https://developers.google.com/maps/documentation/javascript/error-messages#api-target-blocked-map-error), [key restrictions](https://developers.google.com/maps/api-security-best-practices).

## Verification

`tests/unit/location-picker.test.tsx` covers new address selection through a complete COD booking, stale search results, drag/geocode pending states, coverage, geolocation denial/retry, provider failures, authorization invalidation, cancel/focus/resource cleanup and the no-map-ID path. Rider-map tests cover both marker modes. Loader tests cover configuration, nonce, concurrent load sharing, failure recovery and timeouts.

`tests/browser/shipping.spec.ts` and `intraday.spec.ts` cover scheduled/same-day workflows with isolated API responses. Ordinary tracking tests abort Google requests deliberately so they remain independent of developer keys.

Optional live Google check (uses actual Google services with fixture member/settings, no customer writes):

```powershell
$env:PLAYWRIGHT_CHANNEL='chrome'
$env:TEST_LIVE_MAPS='true'
npx playwright test tests/browser/maps-live.spec.ts --workers=1
```

Keep live Maps opt-in. It uses public map coordinates, never requests the operator's physical location and disables traces to avoid recording credential-bearing Google requests. Final counts and current preview state are recorded in IMPLEMENTATION-STATUS.md and the master plan.

## Still required for completion

- Resolve the actual Google API restriction, then verify real desktop/phone Maps, Places, geocoding and permissions at preview and production origins.
- Deploy/verify same-day migration and backend contract before enabling the website gate. Complete designated member/admin/rider booking execution against the shared service; fixture checks are not this acceptance.
- Verify production HTTPS/referrers, real capacity/coverage/fees, signed proof and cross-client persistence. Do not create real bookings merely to test without designated records and operational scope.
