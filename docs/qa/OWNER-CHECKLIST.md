# Owner checklist: finishing the website

The code side is finished. The website matches the current `renier-express` main (`e160a3b`; no newer upstream commits as of 2026-10-15), and everything that can be tested without your accounts passes. What remains needs your GitHub billing, your staging accounts, your devices, or your decisions.

Steps 1 and 2 can start straight away. Steps 3 to 7 need the test accounts from step 2, and step 10 needs their results. Details for steps 2 to 7 are in [OWNER-SETUP.md](OWNER-SETUP.md).

## 1. Get CI green and add the visual references

The QA work is merged into `main`, and the code now lives in [jmfntla/renier-express-web](https://github.com/jmfntla/renier-express-web), where CI runs. Its first run found test failures on Chromium and Linux WebKit and missed the page-speed budget (details in [PLAN.md](../PLAN.md), Phase 8). These are developer fixes, not owner tasks.

1. Once those fixes are merged and CI is green, open the **Actions** tab → **Website checks** → **Run workflow**. Pick branch `main`, tick **update_visual_baselines**, and run it.
2. Download the screenshot artifact it produces and look through the images. If they look right, commit them in a small pull request into `main`.
3. Re-run **Website checks** on `main` and confirm every job is green.
4. If the website is deployed (for example on Railway) from the old repository, reconnect the service to the new one and copy its environment settings.

## 2. Create the test accounts on staging

Do this in `renier-express` (the backend and apps), not in the website.

1. Create **Member A**: approved, with email confirmed. This is the main test account.
2. Create **Member B**: another approved member, with one order and one saved address.
3. Create **Member C**: pending approval, with email not confirmed.
4. Create **Member D**: rejected, with a reason.
5. Create **Member E**: suspended.
6. Create **one rider** and **one admin** for the apps.
7. Give Member A orders in several statuses: in progress, out for delivery, delivered with proof, and so on. The backend's seeder can do this: `cd ../renier-express/qa && npm run seed`.
8. Set up a mailbox you can read for the 6-digit codes.
9. Put the emails and passwords in a file called `.env.qa-live.local` in the website folder. Never paste them in chat, issues or commits.

The exact file format is in [OWNER-SETUP.md](OWNER-SETUP.md).

## 3. Run the read-only staging check (about 15 minutes)

```bash
npm run test:live:safety
```

```bash
npm run build
```

```bash
node --env-file=.env.qa-live.local scripts/run-live.mjs
```

This only reads from staging; it changes nothing. It checks sign-in, every account state, and that Member B can't see Member A's orders.

## 4. Compare the website with the mobile app (Phase 7)

Sign in as Member A on both, side by side, and check they show the same:

- Home and Orders, with the same references, statuses and dates.
- An order's detail page.
- Saved addresses.
- The notification inbox.
- The order counts on the Profile page.

Then, with your go-ahead for each, since these create or change staging data:

1. Confirm an email with its code, change an email, and reset a password.
2. Book a delivery with parcel details and cash on delivery. Check it in the member app and the admin app, then cancel it.
3. Reschedule and rate an order.
4. Add, edit and delete a saved address, and check the app sees each change.

Record each result in [cross-client-acceptance.md](cross-client-acceptance.md).

## 5. Test same-day pickup, then switch it on (Phase 5)

You need a rider signed in on the rider app, on a route today, close to the pickup, and the test must run before the daily cutoff.

1. With no rider nearby, request a same-day pickup. The website should refuse it and keep your draft.
2. With a rider nearby, request again and have the rider accept it.
3. Request once more and let the rider decline it or let it expire. The pickup should move to tomorrow.
4. If all three pass, set `RENIER_API_INTRADAY_V1=true` in the deployment.

## 6. Provide what the website is missing

- **A Google Maps browser key**, restricted to your website's addresses. Without it, members can't pick locations on a map.
- **Real support contacts**: an email address and phone number that work. The app's current ones don't, so the website doesn't show any.

## 7. Check it yourself on real devices

The automated tests can't do these:

- **VoiceOver** on a Mac (Safari) and on an iPhone: sign in, book, track an order, cancel, use the inbox.
- **Real phones**: iPhone Safari and Android Chrome.
- **Desktop browsers**: Safari, Chrome, Edge and Firefox.
- **The deployed HTTPS site**: the session cookie should be secure, and no login details should be stored in the browser.

## 8. Pass these findings to the `renier-express` team

The website is right in each case; the mobile app isn't:

- The app shows "out for delivery" and "failed attempt" orders under Recent instead of Ongoing.
- The app's support email and phone numbers don't work.
- The app's Help text has the wrong same-day timing (30 minutes; the backend gives 10) and says password reset sends a reset email (it sends a 6-digit code).
- The app hard-codes the ₱100 fee and the 8 PM cutoff, which are admin settings.
- The app only ever loads the newest 50 orders.
- The app accepts names with periods (like "Jose P. Rizal"), which the backend rejects.

The full list is in [PLAN.md](../PLAN.md) under "Findings to report to the owner".

## 9. Two small decisions

- **Logo red:** it's a hair under the contrast guideline on public pages (4.48:1 against 4.5:1). Logos are exempt, so you can keep it or darken it slightly.
- **Development-tool warning:** five high warnings come from a linting tool with no fix available. The live website itself is clean. Accept this, or revisit it later.

## 10. Sign off the release

Fill in [runs/TEMPLATE.md](runs/TEMPLATE.md) with the results from steps 3 to 7, then add your name and the date. The release is ready when:

- every important (P1) case passes;
- no serious (S1 or S2) bug is open;
- you've signed it.
