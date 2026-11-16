# Plan and progress register

Source of truth: [`jmfntla/renier-express`](https://github.com/jmfntla/renier-express) (see AGENTS.md).

| | Commit | Date |
| --- | --- | --- |
| Website currently matches | `d610de9` in features; API contracts refreshed to `be24679` (Phase 12, P0) | 2026-11-15 |
| Target (current `renier-express` main) | `be24679` (mobile 1.0.22) | 2026-11-15 |
| Synced commit (check upstream from here) | `be24679` | 2026-11-15 |

Phase 12 (mobile parity and visual refresh, 2026-11-15): **IN REVIEW on `feature/mobile-parity-refresh`**. P0-P3 are done apart from the staging check and the Linux visual references; see [Phase 12](#phase-12-mobile-parity-and-visual-refresh-2026-11-15).

Phase 10 (required parcel size and weight, 2026-10-26): **DONE in code, merged in PR #7; live write check not run (owner)**, see [Phase 10](#phase-10-required-parcel-size-and-weight).

Phase 11 (QA defect fixes, 2026-10-29): **DONE in code on `fix/qa-defects` (not pushed); live staging checks and the backend email PR are open**, see [Phase 11](#phase-11-qa-defect-fixes-2026-10-29).

Overall state: **BLOCKED on the owner** (2026-10-22). Everything that needs no staging account is DONE; what is left needs the owner (see [Owner checklist for blocked items](#owner-checklist-for-blocked-items)). The UI overhaul (Phase 9) is on [PR #6](https://github.com/jmfntla/renier-express-web/pull/6), not merged. Phases 0 to 4 and 6 are DONE and merged into `main` through PR #1 (`217137c`). Phases 5 and 7 are BLOCKED on staging checks that need the owner to sign in. Phase 8 (QA) is merged into `main` ([PR #2](https://github.com/WatIsGameDev/RenierExpressWeb/pull/2), `297c883`). On 2026-10-15 the repository moved to [`jmfntla/renier-express-web`](https://github.com/jmfntla/renier-express-web), where CI runs; its first run found failures to fix (see Phase 8), and the live checks still need staging test accounts. Everything that can be done without an account is done.

## Goal

A member can do everything in the browser that the mobile app lets them do, against the same backend. The website matches the app's features, rules and statuses, and uses a website layout.

## Owner decisions (2026-10-13)

1. A new AGENTS.md makes `renier-express` the source of truth. This file is the progress register, replacing the missing `PLANFORAGENTS.md`.
2. The website uses only endpoints that exist on `renier-express` main. Features built on website-only endpoints are rebuilt the way the app does them, or removed.
3. Help, delivery guidelines, terms, privacy and contact support pages show the same content as the app.
4. The simulation harness is not active, so the website does not need simulated-clock support.

## Owner decisions (2026-10-17, UI overhaul)

1. Contact support stays as a placeholder page until real channels exist. It must not invent contact details, and it must not be a dead end.
2. Profile photo upload stays, but its UX is redesigned: no separate "Refresh profile photo" control. (It was first recorded as website-only; the mobile app has it too, in `profile_avatar.dart`.)
3. Saved-address "Default" follows the mobile app, which never shows or sets it (`backend_repository.dart:1628` sends `isDefault: false`). The website removes the Default checkbox and badge.
4. Audit screenshots are not committed (`docs/ui-audit/screenshots/` is ignored).
5. Rejected page: a screen that explains the registration was rejected and shows the admin's reason. Requiring a reason is a backend and admin-app change: [jmfntla/renier-express#122](https://github.com/jmfntla/renier-express/pull/122) (open).
6. Same-day uses the same delivery fee as scheduled bookings.
7. Support page: placeholder text (lorem ipsum) for now.
8. Figma prototype before code, in the owner's Starter team. A branding kit comes first for owner review; then the core journeys at 1440px and 390px. Use the mobile app icon and the wordmark. Keep concurrent agents few.
9. Brand direction (2026-10-18): proposal C, map-first, with Figtree for all type, a refined floating-pill navbar on desktop and the search-first navbar on phones. Order search moves into the navbar on every page; Home's own search box is removed. AGENTS.md and WEBSITE-DESIGN-REQUIREMENTS.md are updated to match.
10. Defect inventory (2026-10-19): fix rows 1, 2, 3, 6, 8, 11 and 12 in the prototype; registration becomes a four-step flow with a live password checklist (the app keeps one form); the Default address stays removed (row 9). Results in `docs/ui-audit/defect-inventory-check.md`.

## Owner decisions (2026-10-29, QA defect fixes)

Sources: the QA report of 2026-10-26 (`DEF-001` to `DEF-005`) and `Defect-Inventory.xlsx` sheet "Defect Report" (rows 2 to 17; sheet "Sheet1" is the 2026-10-19 inventory, already closed in Phase 9).

1. Support (DEF-001): Contact channels shows only two Facebook links, with the person's name as the link text: Renier Alvarez (`https://www.facebook.com/renier.alvarez.1`) and Nette Flores (`https://www.facebook.com/borjnethe`). Nothing else for now. This replaces decision 7 of 2026-10-17 (lorem ipsum).
2. Cancellation (DEF-004): the website follows the published Terms. Members can cancel only `order_placed` and `confirmed`. For `batched` and `assigned` there is no Cancel button, only a muted note ("This booking can no longer be cancelled because it is assigned to a batch.") with a link to Contact support. This is stricter than the backend and the app, which allow cancelling through `assigned`; the backend fix is listed under findings.
3. Registration name (inventory row 15): separate First name and Last name fields, side by side on desktop and stacked on phones, each checked with the backend name rule, sent joined as `fullName` ("First Last"). Middle names go in First name. Profile keeps one name field; the app is unchanged.
4. Leaving a form (inventory row 16): every form with unsaved changes is guarded (booking, registration, forgot password, profile edits, change email and password, add and edit saved address). In-app navigation asks "Discard your changes?" ("Leave registration?" on registration) with "What you entered on this page will be lost.", "Keep editing" (focused) and "Discard" (danger). Refresh and close use the browser prompt. No prompt after a successful save or submit.
5. Notification email (inventory row 17): fix the website preferences section, and add an opt-in Email channel per category (default off) in `renier-express` through its own PR, sending through the existing Brevo mail service. The website shows the Email switch only after that PR is on `renier-express` main.
6. Navbar (inventory row 3): a blur and fade band behind the floating navbar (about 12 px blur, page colour about 90% at the top fading to transparent), on member and public pages, desktop and phone, light and dark.
7. Copy (inventory rows 2, 4, 5, 11, 13, 14 and DEF-005), as approved: registration buttons "Continue" on steps 1 to 3 and "Create account" on step 4; booking summary has separate Pickup and Delivery rows; pickup hint "Bookings after 8:00 PM are picked up a day later."; parcel errors name the field and the entered value ("Length is 130 cm. The maximum is 100 cm."); booking fields validate on leaving a field that has a value, and live after the first failed submit; invite code errors separate length ("Invite codes have 10 characters. You entered 9.") from format ("Invite codes use only letters and numbers, with at least one uppercase letter, one lowercase letter and one number."), and a well-formed code the backend refuses shows the backend message.
8. Help link on help-family pages (2026-10-19 inventory row 14) stays as it is.
9. GitHub Actions minutes ran out: the "Website checks" workflow is disabled (2026-10-29). Every check runs locally before each commit (AGENTS.md checks, WebKit browser suites).
10. Amendments on 2026-10-29, same session:
    - Navbar (decision 6): the blur band applies only where the navbar floats and is sticky (960 px and up). The phone navbar keeps scrolling away with the page, and the signed-out header bar is unchanged.
    - Invite code hint (decision 7): "Contact Renier Express on Facebook to receive an invite code: Renier Alvarez or Nette Flores." with the two Facebook links.
    - Leaving a form (decision 4): the guard also covers Rate delivery, the Reschedule dialog and the email confirmation code. Sign in is not guarded.
    - Email channel (decision 5): emails go only to a confirmed address; the backend reads the website address from the optional `MEMBER_WEB_BASE_URL` env var for the "View order" link (no link when unset).

## Owner decisions (2026-11-15, mobile parity and visual refresh)

1. The website takes the mobile app's current look: the refreshed palette (cool greys, brand red, navy in place of teal), status colours, rounded Material icons, the pin logo and the component shapes. This is a visual refresh of the website, not a copy of the app's screens.
2. Type changes from Figtree to **Geist**, the app's font. This replaces decision 9 of 2026-10-17 and the Figtree note in AGENTS.md and WEBSITE-DESIGN-REQUIREMENTS.md.
3. The website keeps its own layout: the top navbar with order search, the bell's floating inbox, the account menu and browser-width pages.
4. The website gets every member feature on `renier-express` main at `be24679`.
5. Live checks may write to staging with the shared QA member account only. Never approve a deletion request for it, because approval anonymizes the account.
6. The work is done in this repository only. `renier-express` is read for reference and never changed; a gap found there goes under Findings.

## How the website differs from the app today

### Things the backend changed that the website hasn't caught up with

| Area | `renier-express` main now | Website now |
| --- | --- | --- |
| Forgot password | Emails a 6-digit code. `POST /auth/reset-password {email, code, newPassword}` sets a strong password. Admin help is only the fallback when email fails. | Tells members "our team will contact you". No code step. **Wrong.** |
| Change email | Emails a code to the new address. `POST /me/change-email/confirm {code}` finishes the change, and `DELETE /me/change-email` cancels it. | Says the email changed immediately. **Wrong.** |
| Email confirmation | Code sent at registration. `POST /me/verify-email`, `POST /me/resend-verification`. A reminder banner shows until confirmed. Login is not blocked. | Missing |
| Onboarding | Saved on the account (`POST /me/onboarding/complete`, `onboardingCompletedAt`). Shown once after approval until finished or skipped. | Saved in browser `localStorage`. Optional prompt. |
| Booking input rules | Phone `09XXXXXXXXX` only. Name pattern. Address 5 to 250 characters, description 3 to 500, COD at most 1,000,000. Pickup and drop-off must differ. | Looser. The backend rejects some bookings the website lets through. |
| Parcel details | Since #124 (2026-10-26): length, width, height and weight required on every new booking, each side at most 100 cm, weight at most 2 kg; fragile, keep upright, perishable and handling notes optional | Done in Phase 10 (perishable is not offered, as on mobile) |
| Status colours | Separate status palette (green done, blue confirmed, ochre moving, orange retry, red failed, grey cancelled), not the brand red | Older mapping |
| Delivery estimate | Saved on the order when it goes out for delivery: minutes counted from `etaComputedAt` | Shown, but needs checking against the new meaning |

### Website-only additions that main doesn't support

| Website feature | Problem | Fix (decision 2) |
| --- | --- | --- |
| Home totals (`GET /bookings/summary`) | Endpoint doesn't exist | Do what the app does: show active and recent orders from the normal orders list. |
| Unread badge (`GET /notifications/unread-count`) | Endpoint doesn't exist | Do what the app does: check the first page of notifications for unread items. |
| Orders filters via `view=` query | Backend only supports `limit`, `offset` and `search` | Do what the app does: filter the loaded orders in the page. |
| Browser push notifications | The backend can register a web token but cannot remove one at sign-out. On a shared computer, the next person could see the previous member's alerts. | Leave turned off. Members get notifications in the bell inbox (and by email for account codes). Revisit if the backend adds token removal. |
| Feature flags `RENIER_API_QUERY_V1`, `RENIER_API_INTRADAY_V1`, `RENIER_API_PUSH_V1` | Gated the items above | Remove the query flag and its code. Turn same-day on once it passes a staging check. Push stays off. |

### Member feature checklist (app is the reference)

| Feature | App | Website | Work |
| --- | --- | --- | --- |
| Sign in | Yes | Yes | Read `/me` after login to get the email and onboarding state (login response omits them). |
| Register (ID photo or invite) | Yes | Yes | Match backend name and password rules. Show the email-confirmation step afterwards. |
| Forgot password | Code reset | Admin wording | Rebuild |
| Confirm email | Banner and code screen | Missing | Add |
| Pending / rejected / suspended | Yes | Yes | Add the email banner to Pending |
| Onboarding | Account-saved, once | localStorage | Rebuild on the account flag |
| Home | Active and recent orders, unread dot | Gated totals | Rebuild without summary endpoint |
| Orders | List, search, filter | Yes (filter gated) | Filter in the page |
| New booking | One form, same-day toggle, parcel details, COD, time window, save addresses before submitting | 3 steps, no parcel details, same-day off | Add parcel details and rules, enable same-day, ask about saving addresses before submit |
| Same-day result | Sent to a nearby rider, or moved to tomorrow, with the reason shown | Built, but off | Check against main, then enable |
| Order detail | Live refresh, tracking, proof, cancel, reschedule (delivery date), rate | Yes | Show parcel details, check estimate, new status colours |
| Saved addresses | Yes | Yes | Same validation rules |
| Notifications and preferences | Yes | Yes (floating inbox) | Unread from the list |
| Profile, avatar, change password | Yes | Yes | No change |
| Change email | Code | Instant (wrong) | Rebuild |
| Help, guidelines, terms, privacy, contact | Yes | Help only; the rest show "unavailable" | Copy from the app, with website wording |
| Offline notice | Yes | Yes | No change |

## Phases

Each phase ends with lint, typecheck, build, unit tests and the affected desktop/phone browser tests. Fixtures change together with the contracts they copy.

### Phase 0: groundwork

State: DONE (2026-10-13, commit `2d51579`)

- Kept the uncommitted `README.md` and `playwright.config.ts` edits. They add an optional WebKit browser mode (`PLAYWRIGHT_BROWSER=webkit`), which is how browser tests run on this Mac.
- The full check suite runs on macOS with Node 24 (`/opt/homebrew/opt/node@24/bin`). Lint, typecheck, build, 179 unit tests and runtime-config checks passed before any changes. Browser tests run on WebKit (see [WebKit test baseline](#webkit-test-baseline)). CI keeps Chromium.
- Fixed a date-dependent test: the reschedule fixture used a pickup on 2026-10-01, which is now in the past, so the page correctly said the pickup would move. The fixture now uses 2099 dates.
- README rewritten as a short macOS run/check guide. September docs are marked as history and point here. No doc still tells readers to update `PLANFORAGENTS.md`.

### Phase 1: clean up the code so syncing is easy

State: DONE (2026-10-13, commits `04b27e9`, `d4054c9`, `ddd19bc`, `c4b193e`)

- **Formatting** (`04b27e9`): Prettier (print width 100) with `npm run format` / `format:check`, and a CI formatting step. Lines over 120 characters in `src` fell from 159 to 13 (long strings). No behaviour change.
- **Route table** (`d4054c9`): every proxied backend endpoint is declared once in `src/lib/server/customer-routes.ts`, grouped by area. `customer-policy.ts` now only matches routes (literal paths before `:params`) and validates query strings. Order and notification schemas moved to `src/lib/api/bookings.ts` and `src/lib/api/notifications.ts`, so client components no longer import from `src/lib/server`. `tests/unit/customer-routes.test.ts` pins the exact list of 26 reachable routes and checks refused paths.
- **Shared input rules** (`ddd19bc`): `src/lib/api/input-rules.ts` copies the backend's booking rules, the registration DTO and mobile's validators. Booking, same-day, saved address, profile, registration and change-password schemas all use it:
  - Mobile numbers must be `09XXXXXXXXX`. `+63…`, spaces and dashes are converted first.
  - Names use the backend name pattern. Registration keeps the backend's stricter letters-only rule.
  - Address is 5 to 250 characters, item description 3 to 500, notes up to 300, and COD at most 1,000,000.
  - New passwords must be strong (as on mobile; the backend's change-password minimum is 6).
  - The booking and address forms now say which field to fix.
  - Older saved addresses that break today's rules still open in the edit form.
  - Parcel limits will be added with the parcel details feature (Phase 4).
- **Profile fields** (`ddd19bc`): `emailVerifiedAt`, `pendingEmail` and `onboardingCompletedAt` are kept from `GET /me`.
- **Contract check** (`c4b193e`): `npm run contracts:update` saves the staging Swagger document to `tests/contracts/renier-api.openapi.json` and prints added or removed endpoints and changed DTO fields. `tests/unit/contracts.test.ts` checks every backend call the website makes (26 routes plus 9 direct server calls), and that the 13 request bodies send only fields the backend accepts, including all required ones. Three website-only calls are listed for Phase 3: `GET /bookings/summary`, `GET /notifications/unread-count` and `DELETE /notifications/device-token`. The snapshot was taken 2026-10-13 from staging, which already serves the new reset-password, email-code and onboarding endpoints.

Evidence: lint, format check, typecheck, build, runtime-config (10) and **277 unit tests** PASS. Full WebKit browser run: 167 passed, 2 skipped (live Maps), 23 failed. 19 of those are the known WebKit baseline. The other 4 are load timeouts in `intraday.spec.ts` and `shipping.spec.ts`, and those tests pass when re-run on their own (3 repeats). Not run on Chromium locally, by owner choice.

### Phase 2: fix what is wrong today

State: DONE (2026-10-13, commit `394174d`)

- **Password reset** follows the mobile app's two steps, against `POST /auth/forgot-password` and `POST /auth/reset-password`:
  - The member enters their email, then the 6-digit code and a strong new password (with confirmation).
  - The final step says "Password updated" and that other devices were signed out, with a link back to sign in.
  - The website shows the backend's own messages, including the acknowledgement and the wrong or expired code message. Neither step sets a session cookie.
  - "Request a new code" returns to the email step with the email kept. The backend enforces the 60-second resend cooldown, as on mobile.
  - Help now describes the code (10-minute expiry).
- **Change email** follows the mobile app:
  - "Send code" (new email and current password) calls `POST /me/change-email`. The card then switches to "Confirm your new email".
  - The code goes to `POST /me/change-email/confirm`. "Use a different email" cancels with `DELETE /me/change-email`.
  - A change that is still waiting shows when the page loads (`pendingEmail` from `GET /me`).
  - If a response is lost, the existing "Check saved details" step now compares against the pending address after a request, and the confirmed email after confirming.
  - Like mobile, there is no separate resend: cancel and send again.
  - The new email card is `src/features/profile/change-email-card.tsx`.
- **Same-address check:** `src/lib/api/distinct-addresses.ts` copies the backend rule (same text after normalising, or under 40 m apart). The booking form stops at the first step with the backend's message, for scheduled and same-day bookings. Booking fixtures that used the same coordinates for pickup and recipient now use separate places.
- **Onboarding** is saved on the account with `POST /me/onboarding/complete` instead of `localStorage`.
  - Home sends an approved member whose `onboardingCompletedAt` is null to the guide, as the app does once after approval. Links straight to other pages, like an order, still open.
  - If saving fails, the member can "Continue without saving" (`/member?onboarding=later`). Home then offers the guide link until it is saved.
  - Pending members are not affected.
- Also fixed: the change-password hint still said "At least 6 characters". It now states the strong-password rule.

Evidence:
- Lint, format check, typecheck and build PASS. **293 unit tests** PASS, including new adapter tests for the reset action, same-address cases and the 3 new routes in the route and contract lists.
- Full WebKit browser run: 178 passed, 2 skipped (live Maps), 22 failed.
  - 19 failures are the WebKit baseline.
  - The other 3 are load timeouts (`intraday` "lost response", `shipping` "quote changes"). They passed 12/12 when repeated on their own.
- New browser tests cover:
  - the full reset flow, including weak password and wrong code;
  - email request, confirm (wrong code first) and cancel, and the pending state on load;
  - the same-place booking stop;
  - onboarding saved once, and continuing after a failed save.
- Desktop and phone screenshots of the reset and email-confirm steps were checked.

Not done here: the backend's 503 "could not send the code" message is replaced by the website's generic "service is unavailable" text (true of every 5xx today). Revisit with Phase 4's rate-limit messages.

### Phase 3: remove website-only dependencies

State: DONE (2026-10-13, commit `361217a`)

The website now uses only list endpoints that `renier-express` main provides, and groups the results on the page as the mobile app does.

- **Shared logic** (`src/lib/api/bookings.ts`, `src/features/bookings/recent-orders.ts`):
  - Closed orders are delivered, cancelled and returned to sender. This is mobile's `closedOrderStatuses`, which matches the backend's terminal states.
  - Views are All, Ongoing (not closed), Delivered and Cancelled.
  - `useRecentOrders()` reads `GET /bookings?limit=200&offset=0` (the backend's maximum page), narrowed by `search` when there is one.
- **Home:** "Ongoing orders (N)" and "Recent orders" (finished), the first 5 of each, as mobile shows them. The count shows `N+` when the member has more than 200 orders. A member with no orders sees one "No orders yet" panel.
- **Orders:**
  - All keeps backend paging and search (20 per page).
  - Ongoing, Delivered and Cancelled filter the recent orders and page through them 20 at a time on the page.
  - When the account has more than 200 orders, the page says the filter covers the 200 most recent and suggests searching by reference.
  - The `view` URL parameter is kept for links but never sent to the backend.
- **Profile:** Total orders is the backend's exact `total`. Ongoing, delivered and cancelled are counted from the recent orders, with a note when they do not cover every order.
- **Bell:** a dot (no number, like mobile) when any of the latest 20 notifications is unread, read from `GET /notifications?limit=20&offset=0`. Inbox actions, bookings and push refresh it.
- **Removed:**
  - routes `GET /bookings/summary` and `GET /notifications/unread-count`, and the `view` query parameter;
  - `RENIER_API_QUERY_V1` (env check, `.env.example`, CI, Playwright server);
  - the summary and unread schemas, the `queryV1` props, and the old tests;
  - 21 dead mocks in browser tests.
  - `.env.local` on this machine still sets the removed variable; it is now ignored.
- **Browser push stays off** (`RENIER_API_PUSH_V1=false`). The backend can register a browser's push token, but has no way to remove it at sign-out. On a shared computer, the next person could see the previous member's alerts. The code stays in place but disabled, and its `DELETE /notifications/device-token` call is the only website-only call left in the contract test. Members still get every notification in the bell inbox. Turning push on needs a token-removal endpoint in `renier-express`.
- `API-CONTRACTS.md` and `DEPLOYMENT.md` now say their B01 sections are out of date. The README points to `customer-routes.ts` as the list of backend calls.

Evidence:
- Lint, format check, typecheck, build and runtime-config (10) PASS. **296 unit tests** PASS, including new order-grouping tests and adapter tests showing the removed endpoint and `view` are refused before any backend call.
- Full WebKit browser run: **183 passed**, 2 skipped (live Maps), 19 failed. All 19 are the WebKit baseline; there were no timeouts in this run.
- New or rewritten browser tests cover:
  - Home grouping and its single `limit=200` request, with no summary, unread-count or `view` requests;
  - filtered paging with the 200-order note;
  - All paging through backend pages;
  - profile counts;
  - the unread dot clearing after "Mark all as read".
- Desktop and phone screenshots of Home and Orders were checked.

### Phase 4: add the missing app features

State: DONE (2026-10-13, commit `9426621`)

- **Email confirmation** (`src/features/profile/email-confirmation.tsx`, page `/member/confirm-email`):
  - A "Confirm your email" reminder appears on Home, Pending approval and Profile only when `GET /me` returns `emailVerifiedAt: null`. If the field is missing, nothing shows.
  - The confirm page sends the code to `POST /me/verify-email` and has "Send another code" (`POST /me/resend-verification`). Both are open to pending members.
  - The backend's messages are shown, including the resend cooldown. The reminder disappears once the session refresh reports the email as confirmed.
  - Nothing is blocked, as in the backend.
  - Unlike the app's banner, the website does not claim that an unconfirmed email blocks password reset (see findings).
- **Parcel details** on scheduled and same-day bookings, as in the app's form:
  - Optional length, width, height (all three or none), weight, Fragile, Keep upright and handling notes.
  - Limits come from the backend's `item-handling.dto.ts`, now in `input-rules.ts`: sides 0.1 to 300 cm, weight 0.01 to 100 kg, notes up to 300 characters.
  - Blank fields and unticked flags are not sent.
  - The details show on the review step and in the order page's Package section (including Perishable if the backend has it), with one shared formatter.
  - The item description box is now capped at 500 characters.
- **Status colours**: tokens copied from mobile `AppStatusColors`, with the grouping from `status_palette.dart`:
  - success: delivered;
  - confirmed: confirmed;
  - pending: order placed;
  - in progress: batched through out for delivery;
  - warning: failed attempt, rescheduled;
  - error: returned to sender;
  - neutral: cancelled.
  - Badges and timeline markers use them, and brand red is no longer used for status. The website has no dark theme, so there are no dark variants.
- **Delivery estimate** shows "Expected around HH:MM (Philippine time)", counted from `etaComputedAt` (the backend's meaning), only while the order is out for delivery. It says when that time has passed, and falls back to "About N minutes from when it was calculated" if the calculation time is missing.
- **Error messages:**
  - A 429 now reads "Too many attempts. Wait a minute and try again." instead of the backend's throttler text.
  - Code-sending routes (`resend-verification`, `change-email`) say "We could not send the code right now. Try again in a few minutes." on a backend 5xx. The backend replaces its own 5xx messages with generic text, so the website cannot pass the real one through. This closes the note from Phase 2.
- **Not changed:** the app asks to save new addresses before submitting a booking. The website already offers both saves from the booking confirmation, and the owner asked for the same capabilities, not the same placement, so this stays as it is.

Evidence:
- Lint, format check, typecheck, build and runtime-config (10) PASS. **324 unit tests** PASS, including:
  - parcel rules, payload and formatting;
  - the arrival time in Philippine time;
  - the verify-email route for pending members;
  - the "could not send" and rate-limit messages.
- Full WebKit browser run: 187 passed, 2 skipped, 21 failed.
  - 19 are the WebKit baseline.
  - 1 is the intraday load timeout.
  - 1 was a navigation race in the new pending-email test. It is fixed, and the test passed 24/24 when repeated with the intraday test.
- New browser tests cover:
  - the email reminder, confirm (wrong code first), resend and cooldown;
  - parcel validation, review and the request body;
  - the arrival time and parcel display on the order page;
  - the confirmed status colour.
- Desktop and phone screenshots of the review step and the confirm page were checked.

### Phase 5: same-day booking

State: BLOCKED. The code check is DONE (2026-10-13, commit `6529c7b`). The live staging check is waiting on the owner. `RENIER_API_INTRADAY_V1` stays `false` until then.

How `renier-express` main handles same-day (`intraday.service.ts`), and what the website does:

| Backend behaviour | Website |
| --- | --- |
| `POST /bookings/intraday` with the same fields as the website sends (checked by the contract test). Pickup is today; `preferredDeliveryDate` may be today or later. | Sends the member's delivery date and shows pickup as today. |
| The request is refused with 400 after the daily cutoff. | **New:** the same-day option is disabled once settings report `isPastCutoff`, with "Same-day pickup closes at the daily HH:MM cutoff". |
| The request is refused with 409 unless an available rider on a route today has a location fix from the last 15 minutes within 15 km of the pickup. There are two messages: no rider out today, or none close enough. | Shows the backend message. The draft is kept, and the member can choose a scheduled pickup themselves. Mobile switches automatically; that is a placement difference, not a capability one. |
| Otherwise it creates `order_placed` with `intradayExpiresAt` 10 minutes ahead, and returns the order plus the rider's ID and distance. | Shows "Waiting for rider response" with the deadline and polls the order every 15 seconds. The rider's ID and distance are dropped by the response schema. |
| Accept: `confirmed`, with the history remark "Intra-day insertion accepted by rider". | "Your same-day pickup was accepted." |
| Decline, or no answer: `confirmed`, pickup moved to tomorrow, delivery set to the later of tomorrow and the requested date. Remark "declined: …" or "timed out …". Expiry runs in a sweep every 60 seconds, so it can show up to about a minute after the deadline. | "Pickup rescheduled" with the new pickup and delivery dates. While waiting, the page says to wait for the updated booking if the deadline passes. |
| `intraday_expires_at` and status history (with remarks) are part of the order on main (baseline schema). | The website reads both from `GET /bookings/:id`. |

Code changes in this phase:
- The same-day option is disabled after the cutoff, as above.
- Two leftover refreshes of the removed `order-summary` query were deleted.
- Tests now use the backend's real "none close enough" message, and a new test covers the cutoff.

Evidence:
- Lint, typecheck, build and 324 unit tests PASS.
- WebKit, same-day on: `intraday` and `order-actions` 28 passed. The only failures are the 2 known focus ones.
- WebKit, same-day off (as CI's default-off run): 66 passed, 14 same-day tests skipped as intended. The only failures are the 2 known focus ones.

**Live check (needs the owner):** run on Railway staging with `RENIER_API_INTRADAY_V1=true` on a local preview.
1. Refusal path: sign in as a designated test member and request a same-day pickup when no rider is near. Expect the backend's 409 message. No order is created.
2. Full path: with a rider signed in on the app, on a route today, sending GPS within 15 km of the pickup, request same-day, then have the rider accept (and, separately, decline or let it expire). Check the website's status updates, and the order in the mobile app. This creates real staging orders.

Signing in must be done by the owner in the browser, because the website forwards credentials to the staging API. Once both paths pass, set `RENIER_API_INTRADAY_V1=true` in the deployment environment and change the default in `.env.example`.

### Phase 6: content pages

State: DONE (2026-10-14, commit `6d3cab8`)

- **Help, Delivery guidelines, Privacy Policy and Terms of Service** now show the mobile app's text (`support_screens.dart`, `terms_of_service_screen.dart`). The content lives in `src/lib/content/support-pages.ts` and is rendered by `src/components/content/support-content.tsx`. FAQ pages use disclosures; Terms uses numbered sections. Each page links to the others, and the public footer links to all of them.
- **Changes from the app's text** (documented at the top of the content file):
  - Website wording ("Orders page", "Profile", "notification").
  - The delivery fee and daily cutoff are admin settings that need sign-in to read, so the pages say the booking form shows the current values. The app hard-codes "PHP 100" and "8:00 PM".
  - Password reset is described as an emailed code. Same-day pickup is described as a nearby rider accepting within 10 minutes; the app says "a rider will be assigned within 30 minutes".
- **Contact support** says contact details are not available yet and lists what to include. The app's `support@renierexpress.com`, `privacy@renierexpress.com`, `+63 2 8700 0000` and `+63 917 000 0000` are not published: `renierexpress.com` has no DNS records (no NS, A or MX on 2026-10-14), and the numbers are placeholders. Places in the text that told members to email support link to the Contact page instead.
- **Registration** asks members to agree to the Terms of Service and Privacy Policy, with links, as the app does. The backend does not record this consent.
- **Copy audit:**
  - Removed the decorative eyebrow and intro line from the delivery guide.
  - Deleted an unused `StarterPage` component whose text told members to use the mobile app.
  - Other short lines under headings are real instructions and stay.
- **Docs:**
  - The September notes moved to `docs/history/`.
  - The new short `docs/DEPLOYMENT.md` covers build, environment, health checks, release checklist and rollback. The old one is `docs/history/DEPLOYMENT-2026-09.md`.
  - The README points to the current docs.
- **Start-up check:** `npm start` now runs the existing configuration check and refuses a missing or insecure `RENIER_API_BASE_URL`/`WEB_ORIGIN` or an invalid flag. Messages name the variable, never the value. Before this, the check was only exercised by its own test.

Evidence:
- Lint, format check, typecheck, build, runtime-config (10) and 324 unit tests PASS.
- Full WebKit run: 189 passed, 2 skipped, 21 failed. 19 are the baseline, and the other 2 are the known load timeouts, which passed 18/18 on repeat.
- The browser test now checks every content page's heading and text, the "More information" links, and that none of the app's non-working contacts appear.
- `npm start` was checked to refuse missing and insecure configuration.
- The desktop Terms and phone Contact pages were checked in the browser pane, with no horizontal scroll.

### Phase 7: check against the real backend

State: BLOCKED on the owner signing in. The checks that need no account are DONE (2026-10-14).

Done without an account:
- `renier-express` has no new commits after `e160a3b`.
- `npm run contracts:update` against staging found no added or removed endpoints and no DTO field changes. All 324 unit tests, including the contract test, pass against the refreshed snapshot.
- On a local preview pointed at `https://renier-api-staging.up.railway.app`:
  - `/api/live` 200;
  - `/api/health` 200 (`api: reachable`);
  - `/member` redirects to `/login?returnTo=%2Fmember`;
  - `/api/auth/session` returns 401 "Please sign in to continue."

Needs the owner. Signing in sends the password to the staging API, so the owner types it in the browser pane. Steps marked **(write)** create or change staging data and need the owner's go-ahead.

1. Sign in with a designated approved member. Check that Home, Orders (All and each filter), an order's detail, saved addresses, the bell inbox and Profile counts match the same account in the mobile app.
2. Email confirmation reminder: if the account is unconfirmed, the reminder shows. **(write)** Confirm it with the emailed code.
3. **(write)** Change email: request a code to a new address, then cancel. Optionally confirm.
4. **(write)** Password reset from the sign-in page with the emailed code, then sign in with the new password.
5. **(write)** A scheduled booking with parcel details and COD. Check it in the mobile app and as admin, then cancel it.
6. **(write)** Reschedule and rate an order, if a delivered test order is available.
7. **(write)** Add, edit and delete a saved address. Check it in the app.
8. Phase 5 same-day checks (refusal path, then full path with a rider), with `RENIER_API_INTRADAY_V1=true`.
9. A pending test account sees Pending approval, the email reminder and Profile only.

After both phases pass: set `RENIER_API_INTRADAY_V1=true` for deployment, mark Phases 5 and 7 DONE, and update the synced commit if `renier-express` has moved.

### Phase 8: QA testing

State: BLOCKED on the owner for W3 execution; W8 IN PROGRESS (report-only, see its row). All work items are implemented and merged into `main` ([PR #2](https://github.com/WatIsGameDev/RenierExpressWeb/pull/2), merge `297c883`, 2026-10-14). On 2026-10-15 the repository moved from `WatIsGameDev/RenierExpressWeb` to [`jmfntla/renier-express-web`](https://github.com/jmfntla/renier-express-web) with its full history; the old repository is kept as the `old` remote and its PR and run links below are history. The CI fixes from `dev` are merged into `main` (`0bed4b9`). On `main`, every CI job passes except the page-speed budget (W8), which is report-only so Railway can deploy: static checks, Chromium and Linux WebKit browser suites and the visual comparison ([run 38681059809](https://github.com/jmfntla/renier-express-web/actions/runs/38681059809)). The live and manual acceptance cases still need staging test accounts. No staging calls have been made.

| Item | State | Notes |
| --- | --- | --- |
| FE1 shared support | DONE | `tests/browser/support/`: schema-checked `factories`, `mockApi` (every `/api` call answered or reported), `signInAs` with account kinds, `tab()` (Option+Tab in WebKit), `pressEnterOn`, `expectRequests`, `expectNoHorizontalScroll`, automatic `guards`. Fixture backend (`tests/fixtures/upstream.cjs`) gained pending, rejected, suspended and rider accounts, test-only sign-in, password token rotation and a local control port (3003). Self-tests in `support.spec.ts`. |
| FE2 move specs (W1, W2) | DONE | All specs use the support layer. WebKit baseline empty; load timeouts gone. |
| FE7 gaps (W5 fixture part) | DONE | `account-status.spec.ts`, `content-pages.spec.ts`, `untrusted-text.spec.ts`, Terms checkbox in `registration-recovery.spec.ts`. |
| FE3 inventory | DONE | `inventory/states.ts` (53 states), `inventory.spec.ts`, snapshots in `tests/browser/inventory/{desktop,mobile}/`, `coverage.json`, `npm run test:inventory-coverage` (822/822 controls, P1 625/625). `controls.spec.ts` covers the controls the inventory found untested. |
| FE4 axe and keyboard (W4) | DONE | `18ad9ce`. `inventory.spec.ts` scans all 53 states with axe (combined with the inventory pass since 2026-10-15; previously `accessibility.spec.ts`). `keyboard-journeys.spec.ts` adds sign-in, scheduled/same-day booking (arrow-key radios, native dates and select typeahead), cancel, reschedule, inbox read/delete/Escape, address edit/delete and profile edit. After the first navigation, interactions use keys only; bounded Tab search never focuses controls programmatically. Address creation/map selection is covered by `location-picker.test.tsx`. |
| FE6 component tests | DONE | `6079fc3`, with SDK shadow-input refinement `25586d4`. user-event `14.6.7` (released 2026-09-02) pinned exactly. New component suites cover Field, PasswordField, FormMessage, ChangeEmailCard, OrderTable, ParcelLines, DeliveryEstimate, RecoveryForm, ConfirmEmailForm and EmailConfirmationNotice. Location picker uses user-event for DOM interactions; provider events remain SDK simulations. DeliveryEstimate extracted unchanged into `src/components/orders/` for direct testing. 337 unit/component tests pass. |
| FE8 coverage | DONE | `7eb436e`. `@vitest/coverage-v8` `4.1.11`, `npm run test:coverage`, 90% branch gates for `src/lib/**` and feature non-JSX `.ts` helpers, 100% for booking drafts. JSX is explicitly excluded from logic coverage. New boundary tests cover draft validation, API errors/offline behavior, browser session locking, server page guards, recent-order queries and push worker lifecycle. 374 tests PASS; library branches **346/381 (90.81%)**, feature helpers **91/91 (100%)**, booking drafts **76/76 (100%)**. Thresholds still pass at `0c0bece` (see current evidence below). Generated coverage reports are ignored by lint and formatting. |
| FE5 visual | DONE | 2026-10-22: references regenerated for the redesign on PR #6 (56 states, 112 screenshots) and reviewed against the Figma prototype; text read from today's clock is masked. `visual.spec.ts` covers the inventory states at 390/1440 px with times, dates, avatars and the greeting masked. Reviewed Linux (Chromium) references committed in `dbd0ce1` from the CI baseline run; the comparison passes on `dev`. Fixed on the way: the reference path used a `{browserName}` placeholder Playwright does not have, and a frozen browser clock broke Home's hydration. |
| FE9 CI (W6) | DONE | Chromium and WebKit, desktop and phone, two shards each, two workers per job; the checks job builds once and the other jobs reuse that build; browsers are cached; the default-off flags check runs once on Chromium. A full run takes about 11 minutes (was 14). All browser jobs pass on `dev`. Fixed for Linux/Chromium: macOS-only Option+Tab, engine-specific date typing (Linux WebKit date fields ignore typing, so the journey sets the date directly with a note), menu-closing keyboard walk, platform date formats in snapshots, and tests acting before React attached (navigation now waits for it). |
| W7 run-record template | DONE | `95c63c4`, `docs/qa/runs/TEMPLATE.md`: commits, environment/browser versions, case verdicts and defect links, totals/severities, interaction and branch coverage, external report/artifact links and owner sign-off. |
| W3 live staging suite | DONE (implementation); execution BLOCKED | 26 WebKit desktop/phone live cases, staging-only/read-only default, persisted run-labelled records and no uncertain write retries. 8 safety checks PASS; missing Member A refuses execution before server start. Owner has no QA accounts yet. Setup and exact commands: `docs/qa/OWNER-SETUP.md`; manual/cross-client acceptance worksheet remains SKIP. |
| W8 Lighthouse budgets | IN PROGRESS | Report-only in CI (owner decision 2026-10-17, `continue-on-error`); make it blocking when every budget passes. Lighthouse runs only on Linux CI (it needs Chromium, which is not used on the owner's Mac). PR #6 run [39647354119](https://github.com/jmfntla/renier-express-web/actions/runs/39647354119), mobile simulated, 3 runs each: Home LCP 2.09 / 2.02 / 2.15 s, CLS 0.011; Orders 2.00 / 2.00 / 2.16 s, CLS 0; sign-in 2.68 / 2.30 / 2.33 s, CLS 0; Book 2.31 / 2.38 / 2.91 s, CLS 0.037. Misses: one sign-in run and one Book run over 2.5 s, and one sign-in typing sample (keydown 664 ms against 200 ms). Final PR #6 run [39653170348](https://github.com/jmfntla/renier-express-web/actions/runs/39653170348) (`763c63c`): Home 2.09 / 2.00 / 2.00 s, Orders 2.01 / 2.09 / 2.00 s (both pass), sign-in 1.89 / 2.57 / 1.18 s, Book 2.91 / 3.01 / 2.90 s, interaction samples pass. Book is the clear remaining miss. Before the 2026-10-22 changes Home was 2.20 to 2.87 s with CLS 0.071. Fixed on 2026-10-22: Zod no longer loads on Home and Orders (order helpers moved to `order-rules.ts`, the email reminder loads only for unconfirmed members): first-load JS gzip Home 265 → 221 KB, Orders 249 → 217 KB; Home's summary line keeps its space while orders load (CLS 0.071 → 0.011); the script measured the old Home heading and never reached Orders and Book. Observed LCP equals first paint (0.2 to 0.3 s unthrottled); the simulated LCP adds async scripts that start before that paint, which is why runs on the same build vary by 0.5 s. Next, if the owner wants the step blocking: trim Book's first-load scripts first (the largest miss), then sign-in's (both validate forms with Zod, about 32 KB gzip), and check the sign-in typing delay during hydration. |

Website defects found and fixed by this work (each its own commit): on 2026-10-15, long select options no longer widen the page at 320 px on Linux WebKit either (paint containment); and earlier: profile photo initials when a server-rendered photo link has expired (`8b21d84`); signed-out visitors return to the page they opened (`4255b91`); every button has an explicit type (`cf822ff`); text links in button rows are 24 px targets (`2fab86f`); map canvas ARIA role (`2f40e5c`); long select options no longer widen the page at 320 px (`0f1d896`); password changes no longer start a redundant server refresh that races the session broadcast reload or a queued sign-out (`3989ca7`); booking step focus no longer interrupts fast parcel entry (`12aa9d1`).

Current evidence, re-checked on 2026-10-14 at `0c0bece` (Node 24, WebKit only, fixtures only):

- `npm run lint`, `npm run format:check`, `npm run typecheck` and `npm run build` PASS.
- `npm test`: **384/384** unit and component tests PASS. `npm run test:coverage`: all thresholds PASS; combined statements 93.83%, branches 92.58%, functions 94.36%, lines 94.83%.
- `npm run test:inventory-coverage`: **822/822** controls overall, **625/625** P1.
- Full browser run `PLAYWRIGHT_BROWSER=webkit npm run test:e2e -- --workers=4`: **529 passed, 215 skipped, 0 failed**. The skips are the **212 visual cases** reserved for Linux CI and **3 functional skips** (two opt-in live Maps cases and the iPhone Notification API case). This includes axe in all 53 states with no serious or critical finding; the logotype exclusion stays in place.
- `npm audit --omit=dev`: **0 vulnerabilities** (fixed in `fdb62fd`). The development-only audit findings are listed under findings.
- Earlier timing confidence (reported by the continuation session): keyboard journeys 48/48, session/profile suites 78/78, parcel-entry and keyboard-booking cases 24/24, each over three repeats on desktop and phone.
- First CI run in the new repository ([38609757808](https://github.com/jmfntla/renier-express-web/actions/runs/38609757808), `main` at `297c883`, Linux):
  - Static, unit, coverage and inventory-coverage job: PASS.
  - Chromium browsers: **518 passed, 12 failed, 2 skipped**. The 12 are 6 tests on both projects, all test portability defects, not website defects: the keyboard journeys type dates in WebKit's segment order (Chromium advances segments itself), and the inventory's tab walk moves focus to its start marker, which closes the account menu and inbox in Chromium because the click focused their trigger.
  - WebKit browsers (Linux): 19 distinct tests failed and the job was cancelled at its 20-minute limit. Most are keyboard-reach checks: `tab()` presses Option+Tab for every WebKit, but that is a macOS rule and Linux WebKit uses Tab. Also failing there: the two `support.spec.ts` guard self-checks, two profile tests, and the 320 px reflow check on Book step 1 and the location picker. To investigate on CI.
  - Performance: every audited page missed the LCP budget (2.6 to 3.5 s against 2.5 s, simulated mobile). First real measurement; needs analysis before deciding on fixes or budgets.
  - Visual: failed as expected; Linux references have not been generated yet.

Two intermittent failures surfaced during repeated full runs and were fixed in separate commits; neither became a baseline exception:

- `3989ca7`: a redundant profile RSC refresh after password rotation raced the session broadcast reload or a queued sibling sign-out, producing an uncaught WebKit `Load failed` (the failing run had 520 pass, 1 fail, 215 skip). Password changes now use the existing session refresh, HttpOnly cookie rotation and tab broadcasts without that extra server refresh. The cookie regression asserts both tab reloads and no redundant non-prefetch RSC request. Session/profile suites then passed 78/78.
- `12aa9d1`: deferred booking-heading focus interrupted fast parcel description entry (the failing run had 519 pass, 2 fail, 215 skip). The persistent heading is now focused synchronously before the next field can receive input. The affected cases then passed 24/24, and the final full suite passed as above.


The QA plan is [QA-PLAN.md](QA-PLAN.md). It defines quality for this website, six test layers (static, unit and contract, fixture browser, live staging, cross-client, and accessibility, security, performance and devices), test accounts and data, 82 test cases with their current coverage, an 8-step cross-client script, verdicts and severities, the release gate, and the work needed to run it (W1 to W8).

The automated frontend test plan is [FRONTEND-TEST-PLAN.md](FRONTEND-TEST-PLAN.md). It lists every page state and its interactive elements (53 inventory states across public pages, the member shell, member pages and overlays), with the covering specs and remaining manual acceptance gaps. It also defines:

- what a complete test of each control type checks;
- an interaction inventory of aria snapshots, which fails when a control changes until reviewed, with a measured interaction-coverage number;
- axe accessibility scans, visual regression, component tests and coverage targets;
- work items FE1 to FE9.

FE1 and FE2 also deliver QA work items W1 and W2. FE7 delivers the fixture part of W5, FE4 delivers W4, and FE9 implements W6. W7 is DONE. W3 is implemented and waits for the owner's staging test accounts; W6 and W8 are implemented and wait for CI to run.

### Phase 9: UI and UX overhaul

State: BLOCKED on the owner (2026-10-22): everything else is DONE on [PR #6](https://github.com/jmfntla/renier-express-web/pull/6); left are the live staging checks and the usability test with members (owner checklist). Started 2026-10-17, branch `docs/ui-audit`. The owner judged the current UI poorly organised, with controls that serve no member task. The overhaul works from evidence and stops for owner approval between stages.

| Stage | State | Notes |
| --- | --- | --- |
| 9.0 Audit: screenshots of every state, control inventory, heuristic evaluation, task flows, axe baseline → `docs/ui-audit.md` | DONE (owner decisions 2026-10-17) | [docs/ui-audit.md](ui-audit.md) and five reports in `docs/ui-audit/`. 106/106 WebKit captures (53 states × desktop and phone); inventory/axe suite 106 passed. Axe: one exempted wordmark-contrast rule. Baseline: 885 interactive elements on desktop, 1,325px mean phone page height, booking 17 steps (app about 13). Four owner decisions listed in the audit. Fixture data only; no staging calls; screenshots kept out of git. |
| 9.1 Structure: member jobs, route map, per-status Home and order detail, layout principles | DONE (approved; built in 9.3) | [docs/ui-structure.md](ui-structure.md) reconciles three specs in `docs/ui-structure/`: 12 principles, route map (no route removed, no endpoint added), every screen's blocks, controls, states and wireframes, target numbers. The three owner questions were answered in owner decisions 5 to 7 (2026-10-17). |
| 9.2 Design system and wireframes | DONE (prototype approved; built in 9.3) | Figma file [Renier Express — Member website](https://www.figma.com/design/yj6GRCIvNkQQ1MbTfXXNyG). Direction C (map-first, Figtree, floating-pill desktop navbar, search-first phone navbar). Clickable prototype on pages `Prototype: Desktop` (1440) and `Prototype: Phone` (390), 17 screens each: sign in; Home (live map, empty, error); Orders (list, empty); order detail (out for delivery on the map, failed attempt, rescheduled, just booked); reschedule dialog; booking on one page; address picker; inbox; Profile; saved addresses; add address. Flows `Member journeys` and `Empty and error states`; 114 desktop and 126 phone links. Scans clean, Figtree only. All data is sample data. Next: owner review and a usability test with 3 to 5 members, then Phase 9.3 build. |
| 9.3 Build on `feature/ui-overhaul` | DONE (2026-10-21) | Upstream `e160a3b..0b85796` reviewed: the only member-facing change is #122 (admins must give a rejection reason; older rejections may have none, so the rejected page keeps a fallback). `npm run contracts:update`: no endpoint changes, only the admin `RejectMemberDto` gained `rejectionReason`; no website contract drift. See "Phase 9.3 build steps" below. |
| 9.4 Verify: checks, axe, before/after numbers, parity, visual baselines, usability script | BLOCKED on the owner for the live checks and the usability sessions; the rest DONE (2026-10-22) | DONE: before/after numbers (below); Linux visual references regenerated and reviewed against the prototype (see progress log 2026-10-22); usability script [qa/usability-test.md](qa/usability-test.md); page-speed numbers (W8 row); full checks on PR #6. BLOCKED: live read-only staging checks (W3 suite) and running the usability test with 3 to 5 members, both in the owner checklist. |

### Phase 9.3 build steps

| Step | State | Done | Remaining |
| --- | --- | --- | --- |
| 1 Foundations | DONE | Tokens (`--border-field`, `--focus-ring`, `--danger`, `--link`, map colours, overlay shadow, radii, spacing to 64); Figtree only (`@fontsource-variable/figtree` 5.3.0; Plus Jakarta Sans and Be Vietnam Pro removed); the 10 Renier icons from Figma (`src/components/ui/icon.tsx`, paths unchanged, fill follows text); app icon from Figma; Button (primary, secondary, text, danger, danger outline), StatusChip, Field family with required `*`, "(optional)", hint and error both in the description, Show/Hide toggle whose name switches, live password checklist, Notice, Dialog, OrderCard, OrderTable; one status label map (`src/lib/api/order-status.ts`), order facts (`order-facts.ts`) and date/money convention (`src/lib/format.ts`). Old CSS moved to `src/styles/legacy.css`, shrinking as screens are rebuilt. | None (`legacy.css` was deleted in step 7). |
| 2 Shell | DONE | Desktop floating-pill navbar and phone search-first navbar; navbar order search on every member page (submits to `/member/orders?search=`, `/` focuses it, Escape clears it); a link to the current page is shown as current, not as a link; account menu (email, Profile, Help, Sign out with confirmation); inbox (row is one link that marks read and opens the order, recipient name first from the loaded orders, "Today, 10:12 AM · REF-1042", Notification settings link, Mark all as read only when something is unread, delete without a dialog with focus to the next row, Clear all with a danger confirmation, Load more focuses the first new row, no Refresh); one footer (Delivery guidelines, Terms of Service, Privacy Policy, Support); offline bar under the navbar; Help and document pages and the missing page keep the member navbar for signed-in members; `member/[...missing]`, `member/error.tsx`, rewritten `error.tsx` and `not-found.tsx`; `/` redirects in one hop; Sign in, Register and Reset password send a signed-in member to their page. Pending members keep the bell (notification routes and preferences marked `pending: true`; the backend's AuthGuard has no approval check). | Public pages' content (step 7). |
| 3 Home and Orders | DONE | Home: heading with a real summary line, the order out for delivery on a live map panel (tracking every 10 s; brand map style; rider and destination markers), Also needs your attention (failed attempt with Reschedule, same-day waiting, out for pickup), Ongoing (5, "View ongoing orders (n)"), Recent (3, View all orders), empty state with one Book a delivery, load error with the backend message and Try again; compact email reminder with the code field in place. Orders: filters (All, Ongoing, Delivered, Cancelled), desktop table (Recipient, Status, Delivery, Reference, Address; the recipient link is the row's one link, a click anywhere on the row opens it), phone cards with the status visible, "Page 1 of 3" paging (`?page=`), search result line with Clear search, 200-order note on filtered views, empty and error states. | BLOCKED (owner): live staging check of the list fields (ETA, failed-attempt count, coordinates), in the W3 read-only run. |
| 4 Order detail | DONE | New `src/features/order-detail/`: status block for every status (status as h1, explanation, arrival metric, rider row with Call rider, same-day waiting box with deadline and progress), map layout for out for delivery (live map, live pill, solid panel), cancel dialog (danger, Keep booking focused), reschedule dialog (prefilled next valid day, capacity on every change, pickup line, "Move delivery to Oct 6"), inline rating, proof (delivery first, viewer with Close photo, one silent re-read for expired links), history newest first with batched/assigned phase, details column; "Booking created" notice for `?booked=1`; `?action=reschedule|rate`; lost access clears cached data; unknown write results are read back, never resent. Unit tests in `order-story.test.ts`, `live-map.test.tsx`. Rewritten browser suites: order-actions, order-evidence, order-tracking (38/38 WebKit pass). Prototype has no "← Orders" back link, so it was removed (browser Back keeps the filter). | None in this website. The same-day outcome is read from history remark text because the backend has no field for it (finding for `renier-express`). |
| 5 Booking | DONE | One page in `src/features/booking/` (Figma 11 and 12): Service choice cards (same-day closes at the cutoff), one address combobox per leg (saved addresses first, then Places suggestions, then "Use my current location" for pickup and "Choose on the map"); choosing commits, "Adjust on map" and "Change" on a chosen address; the saved pickup is preselected by mobile's rule (label with "home" or "default", else the oldest; the Default flag is not used); a saved recipient fills the name and mobile. Shared map dialog `src/components/address/location-picker-dialog.tsx` (fixed centre pin, reverse geocode on idle, search, coverage check, "The map couldn't load." with Try again and no blank canvas). Parcel details in one disclosure, item payment switch, dates prefilled from settings (pickup up to 90 days ahead, as mobile), capacity shown at the delivery date, sticky Summary with Delivery fee, Item amount and "Recipient pays" (the backend total includes the item amount collected from the recipient, so the prototype's "You pay" would be wrong). Problems show at their fields and focus the first one; a fee, cutoff or area change stops with what changed; a full date blocks at the field; an unknown result is never resent and points to the Orders page; a same-day refusal (400 or 409) keeps the form and switches to scheduled. Same-day keeps the chosen delivery date, as mobile does. An unsaved address can be saved with the booking (label, notes for a recipient); a failed save is offered again on the new order. Success opens the order with "Booking created". Old step forms, `intraday-progress`, `save-booked-address` and `parcel-lines` deleted; 74 unused legacy CSS rules removed. | BLOCKED (owner): live Places check, the opt-in `TEST_LIVE_MAPS` run, needs a restricted Maps key. |
| 6 Profile and saved addresses | DONE | Profile on one page (Figma 14, 40, 41): Your details with the photo uploading on select (lost upload: Check photo, never resent), Full name and Mobile number; three plain order counts (Ongoing, Delivered, Cancelled) from the 200 most recent orders, approved members only; Sign-in and security with one form open at a time (discard prompt when switching with typed input): change email in two steps (Step 2 of 2 with the 6-digit code, "expires in 10 minutes" from `auth-code.service.ts`, Use a different email, Cancel email change), change password with the live checklist and "Update password"; Notifications as one table of switches saving per row (only that row waits; failure puts it back with the backend message; no Refresh). Browser alerts row only when push can be turned on here. `/member/notification-preferences` and `/member/confirm-email` redirect to the Profile anchors. Saved addresses (Figma 15, 17, 26): link tabs `?type=pickup|recipients` with counts, cards without Default, delete without confirmation (a status line names what was removed and takes focus; lost delete: Check if it was deleted), `/new?type=` and `/[id]/edit` routes, Label (40, duplicate check per list), shared address combobox (moved to `src/components/address/address-picker.tsx`), Contact name and Contact mobile required (mobile parity), Notes for the rider, map preview, discard prompt on Cancel, mobile-made 0,0 addresses asked for a map point, unknown id page. `isDefault` always false. Old `profile-settings`, `profile-overview`, `avatar-upload`, `change-email-card`, `notification-preferences`, `saved-addresses`, `location-picker` and their tests deleted; 27 more legacy CSS rules removed. | BLOCKED (owner): live check of photo upload and email change against staging (writes). |
| 7 Public and account states | DONE | Sign in (Figma 01: email carried to Reset password in memory only; a suspended account opens its page via a `SUSPENDED` code from `/api/auth/login`), registration in four steps (Figma 21 to 24: progress, Back keeps entries, live checklist, photo or invite code as on mobile with the code used when both are given, invite checked before review, review with Edit, uncertain result replaces the form), reset password in three steps (Figma 35 to 37: Send a new code, Use a different email, done with Sign in), pending approval (Figma 25: timeline from Help, polling every 15 s, Check now only after a failed read; no approval email is claimed because the backend sends codes only), rejected (Figma 38: reason with the fallback "Your DCPH membership could not be verified.", direct Sign out), suspended (Figma 39 without the prototype's reason box and Sign out: the backend gives no suspension reason and sign-in creates no session), Help, guidelines, Terms and Privacy on one document layout with "On this page" and answers visible, Support routing rows (sign-in aware) with the owner's placeholder channels, delivery guide restyled with Try again after a failed save. `legacy.css` deleted. | None (the delivery guide rewrite is step 8). |
| 8 Delivery guide copy | DONE | `/member/onboarding` rewritten to `account-and-addresses.md` §5: H1 "You're verified, {first name}." with the confirmation line; Book a delivery (primary) and Go to Home at the top, or "Continue to Orders / Saved addresses / Profile / booking / the order" for a known `returnTo` (an unknown one falls back to Home); both record `POST /me/onboarding/complete` and only the pressed button reads "Saving…"; Booking in 3 steps (`.numbered-steps`) and Good to know as plain text rows with bold lead-ins, two columns on desktop; the Same-day pickup row only when `RENIER_API_INTRADAY_V1` is on; failure alert with Try again and Continue without saving unchanged. | None. |

### Phase 9.4 measurements (2026-10-21, fixtures, WebKit)

Same capture method as the audit: steps are member actions from Home, decisions are choices the member makes; control counts come from the reviewed inventory aria snapshots.

| Measure | Audit baseline | Target | Now | Evidence |
| --- | --- | --- | --- | --- |
| Book a delivery, saved addresses | 9 steps / 5 decisions | 5 / 2 | 5 / 2: Book a delivery, open Delivery address, choose the saved recipient, type what is sent, Book delivery. Pickup, dates and time are prefilled (mobile rules) | booking.spec "booking without an item amount", performance-network "Book loads saved addresses" |
| Book a delivery, no saved addresses | 17 / 7 | 9 / 5 | 9 / 5: Book, search and choose pickup (2), search and choose delivery (2), recipient name, mobile, item, Book delivery | address search in booking-form.test; booking.spec "without saved addresses" |
| Track an order | 2 clicks, long scroll, "Show rider map" | 1 click from Home, map open, status block first | 0 to 1: Home shows the order out for delivery on a live map; one click opens its page with the map and status block first | inventory FE-MEM-01, FE-MEM-12 states; order-tracking.spec |
| Read a notification | 2 to 3 clicks, stays unread | 2 clicks, marked read | 2: bell, then the row (one link that marks it read and opens the order) | notification-panel.spec |
| Profile controls (profile, preferences, confirm email) | 35 across three pages | 14 on one page | 14 (Change photo, Full name, Mobile number, Save changes, Change email, Change password, 8 switches) | inventory FE-MEM-16 |
| Paged inbox interactive elements | 62 | about 40 | 45 (20 row links, 20 delete buttons, Mark all as read, Notification settings, Close, Load more, Clear all) | inventory FE-SHELL-04-paged |
| Status visible on phone order lists | No | Yes | Yes, on every card | inventory mobile FE-MEM-05 |
| Axe serious or critical | 1 exempted wordmark rule | 0 without exemption | 0 in all inventory states, no exemptions in the suite | inventory.spec |

Test evidence (2026-10-20, fixtures only, no staging calls): lint, format, typecheck and build PASS; unit 404/404; WebKit desktop and phone 431 passed, 215 skipped (same-day and visual opt-ins), 0 failed; inventory 106/106 with no axe serious or critical findings and the wordmark exemption removed; interaction coverage 921/921 (100%). Inventory snapshots were reviewed: only the header, footer, Home, Orders, shell overlays and error pages changed; order-detail snapshots kept their hand-written timestamp patterns.

Correction to the 2026-10-18 finding: order list items do carry the pickup and drop-off coordinates (`booking.service.ts` `listBookingsPage` spreads the order row; `order.repository.postgres.ts` maps `pickupLatitude` to `dropoffLongitude`). The website's schema stripped them. They are now read as optional fields. Home still shows a map only for an order out for delivery, as designed.

### Phase 10: required parcel size and weight

State: DONE in code, PR open; live write check not run (owner). Branch `fix/parcel-rule` from `main` (`57bb147`).

Why: jmfntla/renier-express#124 (merged 2026-10-26, deployed to staging) made Length, Width, Height and Weight required on `POST /bookings` and `POST /bookings/intraday`, with each side 0.1 to 100 cm and weight 0.01 to 2 kg, two decimals at most (`item-handling.dto.ts`, `normalizeItemHandling` in `booking.service.ts`). The website still sent them as optional with the old 300 cm / 100 kg limits, so most website bookings were refused with a 400. Mobile follows the rule since `mobile-v1.0.12`.

Upstream review `0b85796..d610de9` (member-facing):

| Change | Website |
| --- | --- |
| Required parcel measurements and new limits (#124, `4d5c2ee`) | Done in this phase |
| Mobile booking in four stages (Addresses, Parcel, Schedule, Review) | Not copied: AGENTS.md matches behaviour, not screen placement. Owner decision below |
| "Booking confirmed" notification data gains `status: "confirmed"` (`97302ae`) | No change needed: the inbox picks icons from the order, and extra data fields are ignored |
| Mobile notification, Home, Profile counter and order page fixes (DEF-01 to DEF-08); registration in four steps; map-picked saved addresses; status labels in sentence case | The website already behaves this way (several fixes align the app with the website). No change |
| Mobile help copy no longer hard-codes the fee or cutoff | The website never did |
| Admin Create Order staged, simulation seeder, release workflow | Out of scope (admin, simulation) |

Done:

- `src/lib/api/input-rules.ts`: `LIMITS.dimensionCm.max` 100, `LIMITS.weightKg.max` 2; `itemHandling` makes the four measurements required with the backend's messages, checked in the backend's order (required, number with two decimals, minimum, maximum). `allDimensionsOrNone` and `DIMENSIONS_MESSAGE` removed.
- `src/lib/api/shipping.ts`: both booking input schemas drop the all-or-none refinement and use the required fields, so the Next server refuses a bad booking before it reaches the backend. The route table (`customer-routes.ts`) already points both routes at these schemas.
- `src/features/booking/booking-rules.ts`: one error per field (`lengthCm`, `widthCm`, `heightCm`, `weightKg`, plus `handlingNotes`) instead of the shared `parcel` error; focus moves to the first wrong field.
- `src/features/booking/booking-sections.tsx`, `booking-form.tsx`: Length, Width, Height and Weight always visible, marked required, `inputMode="decimal"`, units in the labels, hint "Max 100 x 100 x 100 cm, up to 2 kg." Fragile, Keep upright and Handling notes stay in "Add handling instructions (optional)", which starts open only when one of them is set.
- `src/features/bookings/booking-draft.ts`: `parcelPayload` always includes the four measurements (blank as undefined, text as NaN, both refused by the schema with the backend's message) and only the ticked flags. Field-level messages name the field once ("Length is required.", "Length: Each side can be at most 100 cm.").
- `src/lib/api/bookings.ts` and `order-rules.ts` unchanged: order display keeps the measurements nullable with no limits, so older orders without them, or with larger values, still render (`order-evidence.spec.ts` shows a 2.5 kg order).
- Help copy (`support-pages.ts`, Size and weight limits): "Parcels can weigh up to 2 kg." and "Each side can be at most 100 cm (up to 100 cm × 100 cm × 100 cm)."
- Contract snapshot refreshed (`npm run contracts:update`, one read-only GET of staging Swagger): no endpoint changes; `CreateBookingDto` and `CreateIntradayDto` measurements now have `maximum` 100 / 2. A new contract test checks those limits against `LIMITS`.
- Test doubles: `tests/browser/support/parcel.ts` (`backendBooking`, `parcelRefusal`, `fillParcel`) refuses a missing or out-of-limit parcel with the backend's 400 message; `tests/fixtures/upstream.cjs` now answers `POST /bookings` and `POST /bookings/intraday` the same way, so a browser test can go through the real proxy.
- Tests: unit tests for the schema boundaries (0.1/100 cm, 0.01/2 kg, blanks, three decimals, text), per-field draft errors and `parcelPayload`; browser tests for the required fields, the limits (101 cm, 2.01 kg, three decimals refused; 100 cm and 2 kg accepted), the server-side refusal through the proxy, and the same-day path. Every booking spec now fills the measurements. Inventory snapshots FE-MEM-06 to 11 and FE-PUB-10-guidelines regenerated and reviewed (moved fields, renamed disclosure, per-field errors, new help copy only); coverage map updated.

Test evidence (2026-10-26, Node 24, fixtures only): lint, format check, typecheck and build PASS; unit **482/482** (34 files); interaction coverage 983/983 (100%); full WebKit run, desktop and phone, **465 passed, 227 skipped** (same-day, visual, live and other opt-in suites), **0 failed**, which matches the empty [WebKit baseline](#webkit-test-baseline). Affected suites (booking, intraday, controls, untrusted-text, keyboard-journeys, performance-network, inventory) all pass on both projects. The only network call was the read-only Swagger download; no staging data read or changed.

Remaining and open items:

- **Owner decision: staged booking on the website?** Mobile now books in four stages; the website keeps one page (AGENTS.md: behaviour, not placement). Decide whether the website should follow.
- **Mobile copy difference (deliberate):** the app's Delivery Guidelines (`mobile/lib/screens/common/support_screens.dart`, around lines 227 and 231) still say 30 kg and 60 cm × 60 cm × 60 cm. The website follows the backend rule (2 kg, 100 cm). The owner is fixing the app copy separately.
- **Backend Swagger gap:** the four measurements are not in the `required` list of `CreateBookingDto` / `CreateIntradayDto` in Swagger, because the DTO declares them with `?`. Validation does require them. Worth fixing in `renier-express` so the contract snapshot can check it.
- Live check not run: no booking was created on staging (shared data). A live write check with a test account is still owed (owner checklist, W3 write cases).

### Phase 11: QA defect fixes (2026-10-29)

State: DONE in code on `fix/qa-defects` (branched from `main` at `33887d2`, not pushed, no PR yet). Decisions: [Owner decisions (2026-10-29)](#owner-decisions-2026-10-29-qa-defect-fixes). Upstream: `renier-express` main is still `d610de9`.

Sources: the QA report of 2026-10-26 (live run, DEF-001 to DEF-005) and `Defect-Inventory.xlsx` sheet "Defect Report" (rows 2 to 17). Both runs were before PRs #6 and #7 reached the live site, so several items were already fixed on `main`; those got regression tests.

| Item | Source | State | Commit(s) |
| --- | --- | --- | --- |
| DEF-001 support contacts placeholder | QA report | DONE | `db53d9c`, `005632a` |
| DEF-002 parcel limits disagree with guidelines | QA report | DONE on main (Phase 10); regression tests added | `d382c51` |
| DEF-003 weight error focuses Length, `aria-invalid=false` | QA report | DONE on main for desktop; phone fixed here (see below); regression tests | `d382c51` |
| DEF-004 Cancel offered on batched and assigned | QA report | DONE (website follows the Terms; backend still allows it, see findings) | `219ad8d` |
| DEF-005 invite code error repeats the length rule | QA report | DONE | `f0d3d8c` |
| Row 2 registration buttons repeat the step | Inventory | DONE | `057d9d2` |
| Row 3 content shows around the floating navbar | Inventory | DONE (desktop band) | `4c92aa3` |
| Row 4 cramped When row in the summary | Inventory | DONE | `742584a` |
| Row 5 long pickup hint | Inventory | DONE | `b12eefc` |
| Rows 6, 8, 9 run-on error banner, errors hidden in a closed section | Inventory | DONE on main; regression tests | `d382c51` |
| Row 7 optional vs required parcel fields | Inventory | DONE on main; regression test | `d382c51` |
| Row 10 limits only shown in errors | Inventory | DONE on main; regression test | `d382c51` |
| Rows 11 and 14 same unnamed message, no entered value | Inventory | DONE | `bcca9ca` |
| Row 12 invalid fields look valid | Inventory | DONE on main; regression test | `d382c51` |
| Row 13 no validation on leaving a field | Inventory | DONE | `d382c51` |
| Row 15 one Full name field | Inventory | DONE (website only; app and profile keep one field) | `afb376d` |
| Row 16 no warning before leaving a form | Inventory | DONE | `23d1cb4`, `adbbd49`, `4df3c5b`, `f64846a`, `f21754f`, `c324a3f` |
| Row 17 notification preferences show nothing; email wanted | Inventory | Website: robustness fix only, the empty table was not reproducible from code (needs a signed-in staging check). Email: backend branch ready, website switch waits for it | `f438af0`; backend `23c36a4`, `d06bdd5` |

What came up while fixing:

- Validate-on-leave first broke booking on phones: pressing Book delivery blurred the focused field, its new inline error pushed the button down, and the tap never submitted. A press on the submit button now defers blur validation until release (`d382c51`). The same commit makes failed-submit focus reliable on phone WebKit (DEF-003 on phones).
- The first leave-guard version blocked the Sign in link after an uncertain registration and could delay the session reload after a password change; fixed in `c324a3f`.
- Codex agents cannot run Playwright WebKit (the macOS sandbox aborts it at launch) or write git metadata, so WebKit suites ran outside the sandbox (QA agents) and commits were made by the orchestrator as the owner.

Test evidence (Node 24, branch head after `c324a3f`): `npm run lint`, `format:check`, `typecheck`, `npm test` (601 passed), `npm run build`, `test:inventory-coverage` (988/988) and `test:client-boundary` pass. Full WebKit suite, desktop and phone: 562 passed, 232 skipped, 0 failed (560 in the full run plus the reschedule guard test re-run 24/24 after its locator fix); guard, booking and intraday specs also passed with `--repeat-each=3`. Not run: `visual.spec.ts` (Linux references, `VISUAL=1`), live staging checks.

Remaining:

- Owner: push `fix/qa-defects`, open the PR into `main`, and deploy; retest DEF-001 to DEF-005 and the inventory rows on the live site.
- Owner: signed-in staging check of Profile notification preferences (row 17 "nothing displayed").
- `renier-express` branch `feature/email-notification-channel` (`23c36a4`, `d06bdd5`, not pushed): owner review, PR, merge, and set `MEMBER_WEB_BASE_URL` on Railway. Then the website adds the Email switch to the preferences table (and refreshes the contract snapshot), and the mobile app gets the same switch.

### Phase 12: mobile parity and visual refresh (2026-11-15)

State: **IN PROGRESS** on `feature/mobile-parity-refresh` (from `main` at `6857cd4`). Decisions: [Owner decisions (2026-11-15)](#owner-decisions-2026-11-15-mobile-parity-and-visual-refresh). Upstream: `d610de9..be24679`, mobile 1.0.12 to 1.0.22.

Work runs in stages. One orchestrator assigns work, merges it, runs the checks and verifies it against this section. Implementation agents work in their own git worktrees and never edit outside their own area. Shared files (`src/lib/api/*`, `src/lib/server/customer-routes.ts`, `tests/contracts/*`) change only in P0, or through the orchestrator.

#### Upstream member changes since `d610de9`

| Change | `renier-express` | Website area |
| --- | --- | --- |
| Reskin: refreshed palette, navy accent, Geist, rounded Material icons, title bars, buttons, cards | `499b773`..`2e6ff01` | P1, then every area |
| Pin logo on login, homes and account screens | `2d1551c` | P1 (asset), A, D |
| Reschedule each leg (pickup and/or delivery) and edit pickup/delivery contacts; each leg locks on its own (`closed`, `completed`, `batched`) | `40835ad`, `0533752` | C |
| Readable reference codes; batch codes in notifications; weight entered in g or kg (3 decimals) | `e11e8a1` | B, C, D |
| Account deletion request: request with password and reason, see status, cancel | `5bfbc9b` | D |
| Download my data (`GET /me/export`) | `ec8d1e6` | D |
| Terms re-acceptance: `termsAcceptanceRequired` sends the member to a terms update page before anything else; registration sends `acceptedTermsVersion`; updated legal text | `ec8d1e6` | A |
| Password reset refused for suspended accounts | `3effa90` | A |
| Help and support copy corrected after the owner interview; contact support content | `b957a43`, `c47823e`, `27a689a` | A |
| Opted-in notification emails (`email` channel in preferences) | `d06bdd5` | D |
| Full-screen add/edit address form, notes sent on every update | `eb21fbd`, `0fc7b63` | D (behaviour only; the web keeps its own layout) |
| Same-day bookings charge the configured delivery fee; cancel limited to placed and confirmed | `4a8e19c`, `6ffcb31` | B, C (check that it is already right) |

#### Stages

| Stage | Owner | Scope | State |
| --- | --- | --- | --- |
| P0 sync | orchestrator | Upstream list (above). `npm run contracts:update`. New contracts: `account-lifecycle.ts` (deletion request, accept terms, data export), per-leg `rescheduleInput`, `contactsInput`, `orderDetail.editability` and stop contacts, profile terms fields, `acceptedTermsVersion` on registration, `email` channel, weight to 3 decimals. Six routes added to `customer-routes.ts`. Unit tests. | DONE |
| P1 foundation | agent | Design tokens as CSS variables from `mobile/lib/config/design_tokens.dart` and `app_theme.dart`. Geist replaces Figtree. Rounded Material icon set. Pin logo. Base components: buttons, fields, cards, status pills, page headers, empty states, dialogs. Shell reskin: navbar, search, inbox, account menu, footer. AGENTS.md and WEBSITE-DESIGN-REQUIREMENTS.md updated for decision 2. | DONE ([evidence](#p1-evidence-2026-11-15)) |
| P2-A public and auth | agent | Login, 4-step registration (terms version on the review step), forgot/reset (suspended refusal message), verify email, pending/rejected/suspended, onboarding, help/guidelines/terms/privacy/support pages with the new text, **terms update gate** (server-side redirect while `termsAcceptanceRequired`; only the terms update and privacy pages are reachable). | DONE (merged; P3 checks open) |
| P2-B home, orders, booking | agent | Home, Orders list and search, scheduled and same-day booking: g/kg weight input, readable reference codes, staged booking form as the app has it. | DONE (merged; P3 checks open) |
| P2-C order detail | agent | Status, arrival time, rider, tracking map, proof, cancel, rating; **reschedule per leg** and **edit contacts**, each disabled with the reason when its leg is locked. | DONE (merged; P3 checks open) |
| P2-D account | agent | Profile and avatar, change email/password, saved addresses, notifications inbox and preferences (email channel), **download my data**, **account deletion request** (request, status, cancel). | DONE (merged; P3 checks open) |
| P3 verification | orchestrator + a read-only audit agent | Full checks; parity audit against `mobile/lib/screens/{member,auth,common}` and `backend_repository.dart`; visual review at 1440 and 390 beside the app; inventory snapshots and visual references rebaselined with a reviewed diff; live checks on staging with the QA member account. | DONE except: staging check (needs the QA credentials, owner runs it) and Linux `@visual` references (CI run on the PR branch) |
| P4 ship | orchestrator | Update this register, PR into `main`. The owner merges. | IN PROGRESS (PR open) |

#### P2 evidence (2026-11-15)

- Merged into `feature/mobile-parity-refresh`: P2-A `4393450`, P2-C `d4c9f65`, P2-B (merge after `d4c9f65`), P2-D `9999f0e`. Only conflict: `tests/browser/inventory/coverage.json` (both new lines kept).
- On the merged branch: lint, format:check, typecheck, build pass; `npm test` 50 files, 665 tests pass; WebKit browser suite 642 passed, 246 skipped, 0 failed. The 10 extra skips are 8 new `@visual` Delete account states (references come in P3), 1 renamed phone-only booking test, and 1 screenshot helper gated by `P2D_SHOTS_DIR` (to remove).
- P2-B and P2-D were stopped by a usage limit after committing all their work; their final verification is the merged-branch run above. P2-B's booking form screenshots were not taken (P3 visual review).
- Agents from P3 on are Codex (owner, 2026-11-15).

#### P3 evidence (2026-11-16)

- Parity audit by Codex, in a read-only sandbox, against `renier-express` `origin/main` (read with `git show` only). It found no missing member endpoint: every member call in `backend_repository.dart` is in the route table or the direct-call list. Fourteen differences were found; the orchestrator checked F1-F5, F8 and F10 against both codebases before fixing.
- Fixed by two Codex jobs in separate worktrees, reviewed and committed by the orchestrator:
  - F1: a rejected member with `termsAcceptanceRequired` was sent to the terms page, but the proxy refused `POST /me/accept-terms`.
  - F2: rejected members could not use the account pages the app allows them (`sharedAuthenticatedRoutes`). The route table now has a `rejected` flag on the account endpoints only. Profile, Delete account and the terms update page are open to rejected members. Orders, booking and addresses stay refused.
  - F10: the inbox kept only `orderId`. It now links deletion-request (Delete account), batch (Orders) and profile (Home) notifications, as the app does.
  - F3: a same-day 400 disabled same-day until the page reloaded. The app keeps the option open.
  - F4: pickup and delivery dates are both capped at Manila today + 90 days, as in the app. Delivery had no cap before.
  - F5: onboarding described a 3-step booking. It now describes the four steps, with the required parcel size and weight.
  - F8: the arrival line shows "~N min" when there is no calculation time, instead of "Today".
- Merged-branch checks after the fixes: lint, format:check and typecheck pass; `npm test` 700 tests pass.
- The first WebKit run after the fixes had 48 failures. 47 came from F4: the fixtures booked fixed 2030 dates, now past today + 90. Codex rewrote the booking fixtures to count from Manila today (`tests/browser/support/dates.ts`); shifting only the browser clock was tried and dropped because the server renders with real time (hydration errors). The other was `FE-MEM-13-rating`: axe measured the Submit button mid-fade (background fades 120ms, text turns white at once). The inventory scan now waits for finite transitions; 10/10 repeats pass. `FE-MEM-11` hard-coded "Today, Sun" from the day it was recorded; now any weekday.
- Final merged-branch run: lint, format:check, typecheck, build pass; `npm test` 700 pass; WebKit 642 passed, 244 skipped, 0 failed. The P2-D screenshot helper is removed (2 fewer skips).
- Visual review (WebKit fixtures, 1440 and 390): all four booking steps and Profile use the P1 tokens, Geist and the app's card and button styles. The navbar drawn mid-page in full-page shots is the sticky navbar in a scrolled capture; viewport shots are correct.
- Not done here: the live staging check with the QA member account (`QA_MEMBER_A_EMAIL`/`_PASSWORD` are not in this environment) and the Linux `@visual` references, which only the `checks` workflow with `update_visual_baselines` can generate.

#### Acceptance (each needs test evidence before DONE)

- Every member flow in the app at `be24679` has a working website equivalent, listed in the feature checklist with its test.
- No colour, type or icon outside the P1 tokens and components. Status colours never use the brand red.
- Every check passes: lint, format, typecheck, build, unit tests and the WebKit browser suites (desktop and phone), with no new axe violations.
- Locked legs: the website never offers an action the backend would refuse, and shows why it is locked.
- Terms gate: a member with `termsAcceptanceRequired` reaches nothing but the terms update and privacy pages until they accept. A 409 `terms_version_outdated` reloads the current terms.
- Deletion request: requires the password, shows pending/rejected (with the admin's note)/cancelled, and can be cancelled while pending.

#### P0 evidence (2026-11-15)

- `npm run contracts:update`: 17 endpoints added upstream; the 6 member endpoints are now in the route table: `GET /me/export`, `GET`/`POST`/`DELETE /me/deletion-request`, `POST /me/accept-terms`, `PATCH /bookings/:id/contacts`.
- lint, format:check, typecheck, build: pass. `npm test`: 47 files, 641 tests pass (`booking-edit-contracts.test.ts` is new).
- WebKit browser baseline (`PLAYWRIGHT_BROWSER=webkit npm run test:e2e`, desktop and phone): 572 passed, 236 skipped (the `@visual` shots, which use Linux references, and project-gated tests), 0 failed. The four `support.spec.ts` guard tests marked as failing are expected failures.

#### P1 evidence (2026-11-15)

- Commits: `01c9dda` (tokens, Geist, rounded icons, pin logo, base components and shell), `288da3c` (AGENTS.md and WEBSITE-DESIGN-REQUIREMENTS.md).
- Tokens: `src/styles/tokens.css` mirrors `design_tokens.dart` and `app_theme.dart` (mobile 1.0.22). Website additions, kept for accessibility: `--border-field` (#868a93, 3.46:1, the app's #e0e3e6 field outline is 1.3:1), `--link` (pressed red, #d33f49 is 4.3:1 on the canvas), a navy focus ring, and pills at 12px instead of 11.5px. Danger and field errors use the status error colour; the app uses its pressed brand red there.
- Geist 5.3.0 self-hosted (`@fontsource-variable/geist`); Figtree removed. Icons: 65 Material Icons (rounded; `inventory_2`, `home`, `delivery_dining`, `download`, `info`, `lock` outlined) generated by `scripts/build-icons.mjs` from `@material-design-icons/svg` 0.14.15 (dev dependency) into `src/components/ui/icon-paths.ts`. Pin logo `src/components/brand/logo-pin.png` (the app's 3x bitmap); favicon from the new app icon.
- Checks: lint, format:check, typecheck, build pass. `npm test`: 47 files, 641 tests pass. WebKit (`PLAYWRIGHT_BROWSER=webkit npm run test:e2e`): 572 passed, 236 skipped, 0 failed (same as the P0 baseline; no aria snapshot changes). `@visual` references not rebaselined (P3).
- Page CSS (`booking.css`, `order-detail.css`, `orders.css`, `account.css`, `public.css`) is left to the area agents, apart from the combobox styles moving to `components.css` and two warm scrims replaced by tokens.

## Owner checklist for blocked items

These items stay BLOCKED until the owner acts. No agent signs in to staging, calls the staging or production API, or changes shared data. Full details: [qa/OWNER-SETUP.md](qa/OWNER-SETUP.md).

**1. Provide accounts** (staging, created in `renier-express`, passwords never in chat or git):

| Account | State |
| --- | --- |
| Member A | Approved, email confirmed, with orders out for delivery, failed attempt, delivered (ratable) and cancelled, and one saved address |
| Member B | A second approved member with one order and one saved address (ownership checks) |
| Member C | Pending, email unconfirmed |
| Member D | Rejected, with a reason |
| Member E | Suspended |
| Rider and admin | Test accounts in the apps, used by the owner for same-day and status changes |

**2. Configure** `.env.qa-live.local` at the repository root (ignored by git) with `QA_MEMBER_A_EMAIL` / `QA_MEMBER_A_PASSWORD` to `QA_ADMIN_*`, `QA_ORDER_DATA_FILE=test-results/live-input/orders.json` (the existing order IDs, format in OWNER-SETUP.md), `LIVE_ALLOW_WRITES=false` and a new `LIVE_RUN_ID`. For live Maps, a restricted browser key in `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`.

**3. Run, and what marks each item DONE:**

| Item | Command or step (Node 24) | DONE when |
| --- | --- | --- |
| W3 live suite, read-only (also the 9.4 live read-only checks and 9.3 step 3 list fields) | `npm run test:live:safety`, `npm run build`, then `node --env-file=.env.qa-live.local scripts/run-live.mjs` | All 26 cases PASS or are SKIP only for an account not provided; the run record is saved under `docs/qa/runs/` from `TEMPLATE.md` |
| W3 write cases (Phase 7 steps 5 to 7) | After agreeing the run ID and data: `LIVE_ALLOW_WRITES=true`, new `LIVE_RUN_ID`, `QA_WRITE_DATA_FILE` set, then `node --env-file=.env.qa-live.local scripts/run-live.mjs writes.spec.ts` | All write cases PASS and every created record is cancelled or deleted (the cleanup manifest is empty) |
| Phase 7 signed-in checks 1 to 4 and 9 | The owner signs in on a local preview: `npm run build`, then `RENIER_API_BASE_URL=https://renier-api-staging.up.railway.app WEB_ORIGIN=http://localhost:3001 npm start`, and opens `http://localhost:3001` and follows Phase 7's list, comparing with the mobile app | Each step's result is written in the run record |
| Phase 5 same-day | Same preview with `RENIER_API_INTRADAY_V1=true`; refusal path, then accept, then decline or expiry with the rider | Both paths behave as in the Phase 5 table and match the mobile app |
| Turn on same-day | After Phase 5: set `RENIER_API_INTRADAY_V1=true` on the website service in Railway and in `.env.example` | Deployed booking page offers Same-day before the cutoff |
| 9.3 step 6 photo and email change | On the preview: upload a profile photo; request an email change and cancel it | Both show in the mobile app the same way |
| Live Maps (9.3 step 5) | `npm run build` with the key, then `TEST_LIVE_MAPS=true PLAYWRIGHT_BROWSER=webkit npm run test:e2e -- maps-live.spec.ts` | The test passes on desktop and phone |
| Sign-in on `renierexpress.jmtf.dev` | Set `WEB_ORIGIN=https://renierexpress.jmtf.dev` on Railway, redeploy, run the check in DEPLOYMENT.md | Sign-in works on that domain |
| Usability test | Run [qa/usability-test.md](qa/usability-test.md) with 3 to 5 members | Results added to Phase 9.4 as that script says |
| Release sign-off | Fill the owner sign-off in the run record | Signed |

After these pass: mark Phases 5 and 7 and W3 DONE, and update the synced commit if `renier-express` has moved.

## WebKit test baseline

Browser tests run locally on WebKit (`PLAYWRIGHT_BROWSER=webkit npm run test:e2e`). There are no known WebKit failures: any failure is real. The 19 failures listed here before 2026-10-14 were fixed in Phase 8 (FE2, W1):

- Keyboard steps use `tab()` from `tests/browser/support`, which presses Option+Tab in WebKit (macOS Tab skips links and buttons).
- Tests that check where focus returns open the dialog or menu from the keyboard, because WebKit, like Safari, does not focus a button clicked with the mouse.
- The password-change cookie test goes through the website server and the fixture backend's real token rotation instead of a mocked `Set-Cookie` (which WebKit ignores).
- The denied-notification-permission test is skipped where the browser has no Notification API (iPhone WebKit), with that reason.
- The orders-table scroll test checks that the focused area overflows on iPhone WebKit, where arrow keys never scroll.

The occasional load timeouts in `intraday.spec.ts` and `shipping.spec.ts` are gone (W2): unanswered API calls no longer reach the test server, because `mockApi` answers every `/api` request in the browser.

## Findings to report to the owner

- **Phase 12 parity audit (2026-11-16), not fixed, needs a decision or an upstream change:**
  - F14, offline order detail: the app saves booking details on the device and shows them offline. The website keeps only what is already loaded, because AGENTS.md forbids account data in browser storage. Owner decision: keep the website as it is, or allow an offline copy.
  - F13, same-day coverage: the website checks `/settings.coverageAreas`, but the same-day backend uses a fixed `isWithinRenierExpressCoverage` check (`intraday.service.ts`), while scheduled booking uses the settings. If the two disagree, the website offers a same-day pickup that the backend refuses. Fix belongs in `renier-express`.
  - F9: the app's booking form has editable sender name and number and a Remarks field, but never sends them (`CreateBookingInput` omits them). The website uses the profile's details and has no remarks field. Fix belongs in the app.
  - F11: a member suspended while signed in sees "session expired" and the sign-in page on the website. The app shows its suspended page. A fresh sign-in on the website does show the suspended page.
  - F6: the website caps the full registration name at 100 characters; the app has no cap.
  - F7: error messages differ in wording from the app in about a dozen places (names, mobile numbers, email, password strength, item amount, "must differ from current"). The rules are the same. The website keeps its plain-language wording unless the owner wants the app's exact text.

- **Member cancellation rule (2026-10-29, QA DEF-004).** The backend (`booking.service.ts` `cancellableStatuses`) and the app allow members to cancel `batched` and `assigned` orders, and because `arrived_at_hub` returns to `batched` for the delivery leg, even parcels already at the hub. The Terms, Help and BUSINESS-RULES say cancellation stops once a booking is batched. The website now follows the Terms; the backend and the app should be changed to match (a `renier-express` PR).
- **Backend lint and e2e baseline (2026-10-29).** On `renier-express` `d610de9`, `npx eslint "{src,test}/**/*.ts"` reports 367 errors and 3 warnings, and `npm run test:e2e` has 3 failures (fleet allocation expects 6 batches and gets 7; two OSRM tests receive HTML from the external service).
- **GitHub Actions artifact storage is full (2026-10-26).** About 2.1 GB of unexpired artifacts (1.8 GB in this repository, 0.3 GB in `renier-express`) hit the account quota, so every artifact upload failed and with it the `checks` job. CI no longer depends on uploads: they are `continue-on-error`, and the browser, visual and performance jobs build the site themselves when `site-build` cannot be downloaded (slower). Owner action, optional: delete old artifacts or wait for them to expire to get the shared build and failure reports back.
- **Sign-in fails on `https://renierexpress.jmtf.dev` (2026-10-17).** Every write on that domain returns `403` `{"message":"Reload this page and try again.","code":"ORIGIN"}`, because Railway's `WEB_ORIGIN` names another HTTPS origin. Owner action: set `WEB_ORIGIN=https://renierexpress.jmtf.dev` on the website service, redeploy, and run the check in [DEPLOYMENT.md](DEPLOYMENT.md#adding-or-changing-a-domain). Also add the domain to the Maps key's referrers. The website assumes this is the only public domain; sign-in on the `*.up.railway.app` address is not supported, and supporting both would need a separate security change.
- Typing into a server-rendered form before the page's scripts load (possible on a slow phone) loses that input: react-hook-form resets the fields when it attaches. Tests now wait for the page to become interactive; the website itself is unchanged.
- Next.js 16 (Turbopack build) lists the Latin brand fonts for preloading but emits no preload tags, so a slow first visit is more likely to use the fallback font.

- Production dependency advisories are resolved in the owner-requested completion work: Next and ESLint config **16.3.8**, compatible sharp/source-map-js refreshes, and scoped Firestore `@grpc/grpc-js` override **1.13.6**. Firebase remains **12.18.0**. `npm audit --omit=dev` now reports **0 vulnerabilities** (WEB-SEC-08 PASS), compared with the initial 6 high/1 critical. The grpc override is within major 1 but exceeds Firebase's tilde pin; the website imports only public Firebase app/messaging, not Firestore. Remove it once Firebase updates its dependency. [grpc maintainer advisory](https://github.com/grpc/grpc-node/security/advisories/GHSA-m9gg-hp2v-232j).
- Full development dependency audit still reports **5 high findings**, all through `braces → micromatch → fast-glob → Next ESLint`. The [braces advisory](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm) has no patched release; npm's proposed ESLint-config downgrade was rejected. This remains a documented development-tool risk; production audit is clean.

- The wordmark's red (#d33f49) on the public pages' background measures 4.48:1, just under the 4.5:1 AA ratio for its size. Logotypes are exempt (WCAG 1.4.3), so the axe scan excludes it; consider a slightly darker red if the brand allows.

- Mobile app status grouping is inconsistent with the backend's terminal states:
  - Home treats any status containing "deliver" or "fail" as finished, so `out_for_delivery` and `failed_attempt` orders show under Recent instead of Ongoing.
  - The Orders "Ongoing" filter hides `failed_attempt` and includes `returned_to_sender`.
  - Profile "Completed" counts `out_for_delivery`.
  - The app's own `closedOrderStatuses` (delivered, cancelled, returned_to_sender) is correct; the website uses it.
- The mobile email-confirmation banner says an unconfirmed email blocks self-service password reset. It does not: `forgotPassword` sends a code to any registered address, and a successful reset marks the email confirmed.
- The mobile delivery estimate shows "~N min" without counting from `etaComputedAt`. The backend measures the minutes from the calculation time, so the app's figure goes stale while the order is out for delivery.
- The app's support contacts do not work: `renierexpress.com` has no DNS records, so `support@` and `privacy@` cannot receive mail, and `+63 2 8700 0000` and `+63 917 000 0000` look like placeholders. They appear in the app's Contact support, Privacy Policy and Terms of Service. The website leaves them out until real contacts are provided.
- The app's Help says same-day pickup gets "a rider assigned within 30 minutes" and that password reset sends "a reset email". The backend gives a nearby rider 10 minutes to accept, and sends a 6-digit code.
- The app's Help and Terms hard-code a PHP 100 fee and an 8:00 PM cutoff. Both are admin settings in the backend and can change.
- The mobile app only ever loads the newest 50 orders for Home, Orders and Profile. The website reads up to 200 and pages through all orders under All.

- Registration names: the mobile form accepts names like "Jose P. Rizal" (periods, digits), but the backend's `RegisterDto` accepts letters, spaces, apostrophes and hyphens only. Such names fail on the app at submit. The website follows the backend.
- Change password: mobile requires a strong password, but the backend only checks 6 characters. The website follows mobile.
- Cancel rules (found 2026-10-17, Phase 9.0): BUSINESS-RULES §12.1 and §21.6 say members cannot cancel `batched` or `assigned` orders, but `booking.service.ts:739-747` allows it. The app and the website follow the code. One of them is wrong.
- Mobile booking detail shows Cancel on `out_for_pickup` (`booking_detail_screen.dart:710-717`), which the backend refuses.
- Mobile Home puts `out_for_delivery` and `failed_attempt` orders under "Recent" instead of "Ongoing", because of substring matching (`member_home_screen.dart:310`).
- Same-day bookings charge a hard-coded PHP 100, while the quote uses the settings fee, so the quoted fee can differ from the charge.
- A parcel goes back to `batched` after it reaches the hub, and members can cancel `batched` orders, so a member can cancel a parcel already at the hub (found in Phase 9.1).
- The mobile saved-address form has no map picker and saves new addresses at coordinates 0,0.
- Saved-address labels have no backend length limit; mobile caps them at 40.
- Rejected members cannot register again with the same email (`auth.service.ts:137`), although the rejected screens tell them to.
- The same-day outcome (accepted, declined, timed out) has no field on the order; the website reads it from the status-history remark text ("Intra-day insertion accepted by rider", "declined: …", "timed out …"). A wording change in `intraday.service.ts` would break it; an outcome field on the order would be safer.

## Progress log

- 2026-11-04: Android app page. `/download` is now a page on this site, in the site shell, with its version and size read from the API's `/download/android/latest.json`; only `/download/android` is still forwarded to the API. Linked from the footer on every page, the account menu, and the signed-out header on wide screens. Screenshots sit closed on their steps and ship with this site. Inventory state FE-PUB-09-download added; the other snapshots gained only the new link. Open: on-device install check after deploy.

- 2026-11-04: App download link. `/download` and `/download/*` on this site now serve the API's download page through a rewrite in `src/proxy.ts`, so the link can be `https://renierexpress.jmtf.dev/download`. The session cookie is removed before forwarding. Checked on a production build: real staging API (read-only GETs) returned the page, icon, `latest.json` and the APK redirect; a local echo server confirmed the cookie does not reach the upstream. Open: on-device install check after deploy.

- 2026-10-29: Phase 11 (QA defect fixes). Two QA reports triaged against `main`; owner decisions recorded; 18 commits on `fix/qa-defects` cover DEF-001 to DEF-005 and inventory rows 2 to 17 (details and commits in Phase 11). Backend email channel prepared on `renier-express` `feature/email-notification-channel`. GitHub Actions "Website checks" disabled (minutes exhausted); all checks run locally. Unit 601/601; WebKit desktop and phone 562 passed, 232 skipped, 0 failed; coverage 988/988. Open: push and PR, live retest, staging preferences check, backend email PR, backend cancellation rule.

- 2026-10-26: Phase 10 (required parcel size and weight, following jmfntla/renier-express#124). Upstream synced to `d610de9`. Length, width, height and weight are now required on scheduled and same-day bookings (100 cm a side, 2 kg), checked in the browser and on the Next server with the backend's messages; help copy says 2 kg and 100 cm; contract snapshot refreshed. Unit 482/482; WebKit desktop and phone 465 passed, 227 skipped, 0 failed; coverage 983/983. CI's `npm audit --omit=dev` then failed on advisories published since `main` (Next 16.3.8 critical, Zod 4.5.4 high, fast-uri moderate): upgraded to Next and `eslint-config-next` 16.4.3, Zod 4.6.7 and fast-uri via `npm audit fix`; production audit 0 vulnerabilities, and all checks and the full WebKit run (465 passed, 227 skipped, 0 failed) pass again. Open: staged-booking owner decision, stale mobile guideline copy, Swagger `required` gap, live write check.

- 2026-10-22: PR #6 completion work finished; what is left is in the owner checklist.
  - Upstream: `renier-express` has no commits after `0b85796`; contracts unchanged.
  - CI fixes: branch coverage gates (`aad910c`); flaky tests made deterministic: pending-status poll (`c8bbf24`), Fast 3G route for cancelled requests (`3f16283`) and its clean-up hang (`80e0b7c`); the same-day snapshot that pinned the weekday (`997d1c3`); the coverage map after a test rename (`413ec41`).
  - Page speed (W8): Zod off Home and Orders and Home's layout shift fixed (`89a6a73`); Home and Orders now pass every budget. Still report-only: Book misses 2.5 s (2.90 to 3.01 s in the final run) and sign-in misses in about one run of three. Numbers in the W8 row.
  - Visual references: regenerated by `update_visual_baselines` run 39650328607 and committed (`325d0dd`, 112 screenshots). Reviewed against the Figma prototype (Home, order out for delivery, Book, Orders, Profile at 1440; Home at 390; registration, inbox, reschedule and rejected states). The review found and fixed: the email reminder claimed an unconfirmed email blocks password reset (`29aa902`, wrong per the backend); Book marked Orders as the current page (`44852d2`); live-clock text in three places was not masked (`3cd04bc`). Maps do not show in CI because there is no Maps key; the pages use their designed fallbacks.
  - Also: impossible dates show as unavailable (`989e5b5`); usability script `docs/qa/usability-test.md` (`9c968d9`); owner checklist (`227854f`).
  - Evidence (Node 24, fixtures only, no staging or production calls): lint, format, typecheck, build PASS; unit 464/464 with coverage gates (src/lib 92.9%, src/features 95.7% branches); interaction coverage 963/963; live safety 8/8; runtime config 10/10; performance budget checker PASS; client boundary PASS (39 assets); `npm audit --omit=dev` 0 vulnerabilities; full WebKit desktop and phone 461 passed, 227 skipped (visual and opt-in suites), 0 failed. The WebKit baseline has no known failures, so nothing to compare against.

- 2026-10-21 (paused by the owner mid-way): finishing the remaining PLAN items on PR #6.
  - Done: upstream `0b85796..origin/main` has no new commits, so no contract refresh was needed. PR #6's only CI failure was the coverage gate (src/lib 87.1%, src/features 77.0% branches against 90%); new unit tests (`aad910c`) bring them to 92.9% and 95.7%, and that run's checks, Chromium and WebKit shard 2 jobs pass. `989e5b5` shows an impossible calendar day (2026-02-30) as unavailable instead of rolling it over. `docs/qa/usability-test.md` is written (`9c968d9`). `a1cf0fd` fixes the page-speed script, which still waited for Home's old "Delivery overview" heading, so Orders and Book were never measured.
  - W8 numbers from CI run 39564669792 (before the fixes above): sign-in LCP 2.93 / 1.95 / 2.92 s, Home 2.87 / 2.32 / 2.20 s, CLS 0 on sign-in and 0.071 on Home. Observed LCP equals first paint (0.19 to 0.33 s); Lighthouse's simulated LCP adds the async scripts that started before it. Lighthouse cannot run on this Mac (Chromium only), so CI is the measurement.
  - Not pushed, local commit only (needs the full WebKit run first): Zod moved out of Home and Orders (`src/lib/api/order-rules.ts` holds the order helpers without schemas; `src/features/profile/email-reminder.tsx` loads the email reminder only for unconfirmed members) and Home's summary line keeps its space while orders load (the layout shift). First-load JS: Orders 249 → 217 KB gzip, Zod gone; Home 265 → 256 KB, Zod still present through another import still to trace.
  - Next: trace Home's remaining Zod import; run lint, typecheck, `npm test`, the full WebKit e2e and the inventory snapshots for Home; push and read the CI Lighthouse numbers; then the visual references (`gh workflow run "Website checks" --ref feature/ui-overhaul -f update_visual_baselines=true`), the owner checklist for blocked items, phase states and the PR description.

- 2026-10-21: Inventory snapshots no longer depend on the time of day. Two patterns read the live clock: "Updated hh:mm" (when the order page last read the order, 14 order-detail states) and "Expected around hh:mm" (an arrival estimate counted from now, 2 snapshots). They matched AM only, so they failed after noon in Manila; they now accept AM or PM. Times taken from fixed fixture dates (for example "Sep 1, 8:mm AM") stay exact. Evidence: inventory, order-actions, order-evidence and order-tracking on WebKit desktop and phone, 150 passed, 0 failed, run at 3:37 PM Manila time; interaction coverage unchanged.

- 2026-10-21: Phase 9.3 step 8 (delivery guide copy, spec §5) DONE. lint, format, typecheck, build PASS; unit 422/422; interaction coverage 963/963 (controls unchanged, map needs no edit); FE-MEM-04 and FE-MEM-04-failed snapshots reviewed on desktop and phone; onboarding-offline and controls guide tests pass. Full WebKit run at 15:3x: 447 passed, 227 skipped, 14 failed, all inventory FE-MEM-12 to 14 states on both projects, caused by `/Updated \d+:\d+ AM/` in their snapshots, which fails after noon; with `[AP]M` (tried, not committed) all 14 pass. Fixture tests only; no staging calls.
- 2026-10-21: Phase 9.3 step 7 (public and account states) DONE and Phase 9.4 measurements recorded. lint, format, typecheck, build PASS; unit 422/422; WebKit desktop and phone 461 passed, 227 skipped (opt-in suites), 0 failed, including every inventory state with no serious or critical axe findings; interaction coverage 963/963. `WEBSITE-DESIGN-REQUIREMENTS.md` updated (Figtree in the cliché rules, notification-panel alignment rules replaced by the inbox spec). Fixture tests only; no staging calls. Remaining for 9.4: Linux visual references, live read-only checks, usability script.

- 2026-10-21: Phase 9.3 step 6 (Profile and saved addresses) DONE. lint, format, typecheck, build PASS; unit 422/422; WebKit desktop and phone 453 passed, 215 skipped, 0 failed (inventory states FE-MEM-15 to 18 rewritten and reviewed, no serious or critical axe findings); interaction coverage 964/964. Fixture tests only; no staging calls. Next: step 7 (public and account states).

- 2026-10-21: Phase 9.3 step 5 (booking on one page) DONE. lint, format, typecheck, build PASS; unit 433/433; WebKit desktop and phone 439 passed, 215 skipped, 0 failed (inventory states FE-MEM-06 to 11 rewritten for the one-page form and reviewed; no serious or critical axe findings after darkening secondary text on the selected service card); interaction coverage 954/954. Also fixed: the rating summary keeps focus after a rating on WebKit. Fixture tests only; no staging calls. Next: step 6 (Profile and saved addresses).

- 2026-10-21: Phase 9.3 step 4 (order detail) DONE. lint, format, typecheck, build PASS; unit 421/421; WebKit desktop and phone 433 passed, 215 skipped, 0 failed (inventory 106/106, no serious or critical axe findings); interaction coverage 909/909. Reschedule-dialog snapshots use date patterns so they hold on other days. Fixture tests only; no staging calls.

- 2026-10-20: Phase 9.3 steps 1 to 3 (foundations, shell, Home and Orders) on `feature/ui-overhaul`. Evidence in "Phase 9.3 build steps". Fixture tests only; the only network calls were the read-only Swagger download (`contracts:update`) and Figma reads.

- 2026-10-19: Defect inventory fixes in the prototype (desktop and phone): inbox rows lead with the recipient and use one date pattern, inbox actions have distinct styles, required-field markers on booking and address forms, duplicate-label check state (26), four-step registration with a live password checklist and Show/Hide (21 to 24), pending approval (25). New flow `Create an account`. Scans clean, Figtree only. Rows 13 and 14 (Help and legal pages) are still not prototyped.

- 2026-10-19: Built the clickable C prototype in Figma at 1440 and 390 (17 screens each, wired into two flows). Fixed on the way: re-highlighting the default Home link turned it black (skipped), booking screens highlight no nav link, invented details removed (attempt count out of 3, member-since, password date). Not covered by the prototype: registration, password reset, pending, rejected and suspended pages, Help and legal pages, change email and password steps, same-day progress.

- 2026-10-18: Applied the owner's choices to C: Figtree in all C text styles, refined floating-pill navbar (desktop) and search-first navbar (phone) as components, swapped into the C order and Home screens, Navigation section added to Brand kit C. Docs updated for the font and search decisions.

- 2026-10-18: Owner prefers proposal C and asked for a different navbar, more visible search and more font choices. Figma page `C refinements`: four navbar options at 1440 and 390 (search-first bar, two rows, floating pill, dark bar), all with search in the navbar on every page (submits to the Orders page; `/` focuses it; Home's own search box is removed so search has one entry point), and seven font pairings on identical content (Red Hat, Overpass, Mona Sans, Figtree, Wix Madefor, Hanken Grotesk + Atkinson Hyperlegible, Plus Jakarta Sans + Be Vietnam Pro). Scan clean. Waiting for the owner's picks.

- 2026-10-18: Proposal C (map-first, Red Hat fonts) built as a kit, order detail and Home; Home also built in A and B for comparison. Finding: order list items have no coordinates, so a map on Home can only show an order that is out for delivery (tracking endpoint). Scans clean. Waiting for the owner to choose.

- 2026-10-18: Proposal B (bold and graphic, Barlow Condensed and Barlow, same colours) built as a full kit plus the order detail screen; proposal A's order detail built for comparison. Scans clean. Waiting for the owner to choose.

- 2026-10-18: Brand kit finished for owner review: white-glyph lockup on red, Button and Status badge components, 9 custom solid icons, interface samples, icon and voice sections. Cliché scan clean. No screens built.

- 2026-10-18: Owner cliché list recorded in `WEBSITE-DESIGN-REQUIREMENTS.md`. Brand kit scanned: no gradients, glass, blur, noise, left-border accents or emojis; en dashes in the spacing intro replaced. Specs fixed: 34 em dashes removed from `shell-and-public.md`, order card puts the name before the status chip, delivery guide list without icons, Support placeholder and rejected-page notice per owner decisions 5 and 7, custom icon direction. The Figma file name still contains an em dash; renaming a file is not possible from the plugin API.

- 2026-10-17: Phase 9.2 paused by the owner mid-way through the Figma brand kit (state above). Rejection-reason backend task is [jmfntla/renier-express#122](https://github.com/jmfntla/renier-express/pull/122), open. Nothing committed on `docs/ui-audit`, by owner instruction.

- 2026-10-17: Phase 9.1 structure: three Opus subagents (shell and public, orders and booking, account and addresses), reconciled in `docs/ui-structure.md`. No source changes.
- 2026-10-17: Phase 9.0 UI/UX audit on `docs/ui-audit`. Six Opus subagents: screenshot and axe capture, backend/mobile ground truth, and four area reviews. Synthesised in `docs/ui-audit.md`. No source changes, no staging calls.

- 2026-10-13: Studied `renier-express` main `e160a3b` (backend API, mobile member screens, business rules). Wrote this plan and the new AGENTS.md. No code changed.
- 2026-10-13: Phase 0 and Phase 1 DONE on `feature/backend-sync-foundation` (5 commits). The only staging access was a read-only GET of the public Swagger document. No backend data was read or changed.
- 2026-10-13: Phase 2 DONE (commit `394174d`). Fixture tests only. No staging calls.
- 2026-10-13: Phase 3 DONE (commit `361217a`). Fixture tests only. No staging calls.
- 2026-10-13: Phase 4 DONE (commit `9426621`). Fixture tests only. No staging calls.
- 2026-10-13: Phase 5 code check DONE (commit `6529c7b`). Live staging check BLOCKED on owner. No staging calls.
- 2026-10-14: Phase 6 DONE (commit `6d3cab8`). Phase 7 account-free checks DONE: read-only Swagger download, `/api/health`, and signed-out guards against staging. Signed-in checks BLOCKED on owner. No staging data read or changed.
- 2026-10-14: Phase 8 started on `feature/qa-automation`; FE1, FE2, FE7, FE3 done and FE4 part 1 committed (up to `b12ada0`). Fixture tests only; no staging calls.

- 2026-10-14: Phase 8 continuation: FE4 (`18ad9ce`), FE6 (`6079fc3`) and FE8 (`7eb436e`) committed. FE5/FE9 code and W7 template implemented; Linux visual references and CI execution pending. Fixture-only; no staging calls; no push.

- 2026-10-14: QA follow-up fixes: `25586d4` types into the mocked Maps SDK shadow input; `3989ca7` removes the password-change refresh race (78/78 repeated session/profile checks). `9c4a91b` commits visual comparisons and CI jobs; Linux reference review and CI execution remain pending.

- 2026-10-14: Final Phase 8 local QA checkpoint: W7 `95c63c4`; 374 unit/component tests, coverage thresholds, 822/822 controls and full WebKit 521 pass / 215 skip / 0 fail. FE4, FE6, FE8 and W7 DONE. FE5/FE9 implementation committed; Linux references and CI execution remain IN PROGRESS. W3 and W8 NOT STARTED. Production audit finding recorded; no push or staging calls.

- 2026-10-14: Owner requested completion of all remaining QA/release tasks and authorized parallel subagents. IN PROGRESS: dependency remediation, live-suite implementation, performance automation, CI/visual completion, security bundle checks and release evidence. Specific push authorization, designated live-account configuration, support contacts and owner manual acceptance/sign-off have been requested; dependent actions remain pending. Existing fixture-only checks stay separate from live acceptance.

- 2026-10-14: Completion integration: production audit 0; Next/config16.3.8 and grpc1.13.6 override; Lighthouse13.5.0; 374 unit tests and branch gates PASS, full WebKit **529 pass / 215 skip / 0 fail** after adding eight slow-response journeys; client boundary scan PASS on 33 built assets; live safety 8/8 and discovery26, no-account preflight refuses execution. No staging requests or data changes. Owner authorized push/QA PR; CI/visual/Lighthouse execution next. Real support contacts remain unavailable placeholders at owner's request. Release sign-off remains pending, never filled as PASS.

- 2026-10-14: QA branch pushed and PR [#2](https://github.com/WatIsGameDev/RenierExpressWeb/pull/2) opened (base `main`; earlier dev PR #1 is merged). CI PR run [38531187554](https://github.com/WatIsGameDev/RenierExpressWeb/actions/runs/38531187554) and explicit Linux-baseline run [38531334394](https://github.com/WatIsGameDev/RenierExpressWeb/actions/runs/38531334394) failed before any step: GitHub annotation says recent account payments failed or spending limit needs increasing. No runner assigned; no logs, visual references or Lighthouse measurements exist. FE5/FE9/W8 execution BLOCKED on owner Actions billing or an approved Linux runner. Ubuntu image pinned to 24.04 for repeatable visuals, avoiding the announced ubuntu-latest migration. This is infrastructure failure, not a passing QA result.

- 2026-10-14: Final cleanup hardening rereads the authenticated owner and exact QA run label before deletion/cancellation, refusing a wrong baseline receipt or changed session. Ten offline fake-client regressions PASS; total unit/component tests **384**, live safety **8/8**. Branch coverage remains library90.81%, helpers100%, booking-draft100%; combined statements93.83%, branches92.58%, functions94.36%, lines94.83%. Release-case record `docs/qa/runs/2026-10-14-owner-completion.md` lists82cases:26local PASS,56SKIP awaiting required evidence,0FAIL,0ERR; CI never started because of billing. Owner sign-off stays pending. No staging requests/data changes. PR #2 remains open; no merge or deployment performed.
- 2026-10-14: Re-checked `0c0bece` locally: all checks PASS, full WebKit 529 pass / 215 skip / 0 fail, production audit 0. Removed contradictory Phase 8 status lines (pushed vs unpushed, audit, W3/W8 state). CI still blocked on GitHub Actions billing. No staging calls.
- 2026-10-15: Repository moved to `jmfntla/renier-express-web` (`main` at `297c883`, full history; old repository kept as remote `old`). First CI run there: static and unit PASS; Chromium 12 failures (test portability), Linux WebKit 19 failing tests and a timeout, LCP budgets missed, visual references missing. No staging calls.
- 2026-10-15: CI fixed on `dev` in the new repository: Chromium, Linux WebKit and visual pass ([run 38681059809](https://github.com/jmfntla/renier-express-web/actions/runs/38681059809)); visual references committed; CI time ~14 → ~11 min; page speed improved (CSS inlined, optional fonts, Zod trim) but Home, Book and one sign-in run still exceed 2.5 s. No staging calls.
- 2026-10-17: Railway skipped every deploy because its Wait for CI check saw failed runs on `main` ([run 38982427906](https://github.com/jmfntla/renier-express-web/actions/runs/38982427906)): the performance job (LCP budgets, W8) and `browsers (webkit, 2)`, where one flaky test fails the job (`failOnFlakyTests`). The flaky test was a real focus race: after a booking was confirmed, a late `requestAnimationFrame` moved focus to the heading while the member typed the address label, so the label stayed "Pickup". Removed that frame; the existing effect on `created` focuses the heading. Owner chose to make the page-speed budget report-only until W8 passes. Evidence (WebKit, fixtures): the test passed 20/20 repeats on desktop and phone; intraday, controls, keyboard-journeys, shipping and inventory suites 208/208; lint, format and typecheck PASS. No staging calls.
- 2026-10-17: Live sign-in on `renierexpress.jmtf.dev` returned `403` `ORIGIN`. A production probe that cannot reach the backend (correct `Origin` and header, empty body) also returned `403` `ORIGIN`, so the deployed `WEB_ORIGIN` does not match the domain (finding above; owner action). Code: `assertMutation` now uses named checks and logs each refused write with its reason (`origin-mismatch`, `missing-request-header`, `cross-site-fetch`), the received origin and, for a mismatch, the expected origin; member responses are unchanged. DEPLOYMENT.md documents the domain step and the check. Evidence: 6 new unit tests in `tests/unit/adapter.test.ts`, each confirmed to fail when the logging is removed, the reasons are swapped, accepted writes log, or a cookie is logged. lint, format, typecheck, build and client-boundary PASS; unit 390/390; full WebKit run (desktop and phone) 423 passed, 215 skipped, 0 failed. The only production call was the read-only probe above. No staging calls.
