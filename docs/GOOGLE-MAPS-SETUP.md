# Google Maps setup for the coworker with Cloud access

## What needs fixing

The website now sends the supplied key to Google. Google returned `ApiTargetBlockedMapError`: the key's allowed APIs do not permit the browser request. The key is present in the website's ignored local environment. There is no need to restart Docker or set up a map ID.

The Maps key's owning Google Cloud project must be used. Do not assume it is the Firebase project solely because both values appeared in the same environment file.

## Recommended setup: a separate website key

1. Open [Google Cloud Console](https://console.cloud.google.com/) and select the project that owns the existing Maps key. In **APIs & Services → Credentials**, confirm the existing key is listed. Do not paste its value into screenshots or documentation.
2. Open **Billing** for that project and confirm billing is active. If enabling billing requires business approval, obtain it before enabling paid usage.
3. Open **APIs & Services → Library**. Search for and enable each of **Maps JavaScript API**, **Places API (New)** and **Geocoding API**. If already enabled, leave it enabled. Do not disable existing mobile APIs.
4. Go to **APIs & Services → Credentials → Create credentials → API key**. Name it **Renier Express website**. A separate key allows website restrictions without changing Android/iOS/backend access on the existing key.
5. Open the new key. Under **Application restrictions**, select **Websites** (HTTP referrers). Add the local origins used here:

   ```text
   http://localhost:3001/*
   http://localhost:3002/*
   ```

   Port 3001 is the member preview. Port 3002 is the isolated browser acceptance server. If using 127.0.0.1 instead of localhost, add the corresponding 127.0.0.1 referrers too. Add the actual HTTPS production/preview host when known, including a separate www hostname only if used. Avoid an unrestricted wildcard for all websites. Remove local development referrers from a production-only key if separate environment keys are created.
6. Under **API restrictions**, select **Restrict key** and allow those same three APIs. Save. Keep the existing mobile key unchanged.
7. Give the new website key privately to the project owner/developer. In `renier-express-web/.env.local`, replace only `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` with it. Do not change `RENIER_API_BASE_URL`, copy a whole mobile environment, or commit `.env.local`. `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` may stay absent/blank.
8. Tell the developer **the website key is ready**, which project owns it, and which website referrers were allowed. Allow Google's restriction changes to propagate before one fresh verification attempt. A new key requires `npm run build` and a restart of the local website process; this is a Next.js website process, not Docker.

## If retaining the existing key temporarily

Open that key under **Credentials** and add the three browser APIs to its existing **API restrictions**, preserving all current allowed APIs. Verify **Application restrictions** also permit browser use. An Android/iOS/IP-restricted key should not be changed into a website key if mobile/backend still uses it; create the separate website key above instead. Do not remove restrictions as a shortcut.

## What the developer verifies afterward

1. Reload `/member/bookings/new` in a fresh page. Open **Choose location** and confirm the map loads without an authorization banner.
2. Search for a public address such as Ayala Triangle Gardens, select a suggestion and check its point/address.
3. Choose another map point and **Use center of map**; each must resolve an address before **Confirm location** enables. Check outside-service-area rejection against actual backend coverage.
4. Check browser location permission grant/denial and the ability to continue through address search. Repeat on a phone-sized browser and the actual HTTPS website when available.
5. Run the opt-in Google acceptance in [BOOKING-AND-MAPS.md](history/BOOKING-AND-MAPS.md). It uses fixture member/settings and public coordinates, with no real booking writes. Live shared member/rider booking execution remains a separate acceptance step.

If it still fails, report only the exact Google error code and the website origin, not the full key-bearing URL. `ApiTargetBlockedMapError` means check allowed APIs; `ApiNotActivatedMapError` means enable the API in the owning project; `RefererNotAllowedMapError` means check the website referrers; `BillingNotEnabledMapError` means check billing. The developer should stop repeated retries until that cause changes.

Official references: [Google Maps JavaScript setup](https://developers.google.com/maps/documentation/javascript/get-api-key), [API key restriction guidance](https://developers.google.com/maps/api-security-best-practices), [Google error codes](https://developers.google.com/maps/documentation/javascript/error-messages).
