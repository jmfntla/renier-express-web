# Plan and progress register

Source of truth: [`jmfntla/renier-express`](https://github.com/jmfntla/renier-express) (see AGENTS.md).

| | Commit | Date |
| --- | --- | --- |
| Website currently matches | `872fd0f` | 2026-09-09 |
| Target (current `renier-express` main) | `e160a3b` (mobile 1.0.11) | 2026-10-04 |
| Synced commit (update when a phase lands) | `872fd0f` | |

Overall state: **IN PROGRESS** (Phases 0 and 1 started 2026-10-13 on branch `feature/backend-sync-foundation`).

## Goal

A member can do everything in the browser that the mobile app lets them do, against the same backend. The website matches the app's features, rules and statuses, and uses a website layout.

## Owner decisions (2026-10-13)

1. A new AGENTS.md makes `renier-express` the source of truth. This file is the progress register, replacing the missing `PLANFORAGENTS.md`.
2. The website uses only endpoints that exist on `renier-express` main. Features built on website-only endpoints are rebuilt the way the app does them, or removed.
3. Help, delivery guidelines, terms, privacy and contact support pages show the same content as the app.
4. The simulation harness is not active, so the website does not need simulated-clock support.

## How the website differs from the app today

### Things the backend changed that the website hasn't caught up with

| Area | `renier-express` main now | Website now |
| --- | --- | --- |
| Forgot password | Emails a 6-digit code. `POST /auth/reset-password {email, code, newPassword}` sets a strong password. Admin help is only the fallback when email fails. | Tells members "our team will contact you". No code step. **Wrong.** |
| Change email | Emails a code to the new address. `POST /me/change-email/confirm {code}` finishes the change, and `DELETE /me/change-email` cancels it. | Says the email changed immediately. **Wrong.** |
| Email confirmation | Code sent at registration. `POST /me/verify-email`, `POST /me/resend-verification`. A reminder banner shows until confirmed. Login is not blocked. | Missing |
| Onboarding | Saved on the account (`POST /me/onboarding/complete`, `onboardingCompletedAt`). Shown once after approval until finished or skipped. | Saved in browser `localStorage`. Optional prompt. |
| Booking input rules | Phone `09XXXXXXXXX` only. Name pattern. Address 5 to 250 characters, description 3 to 500, COD at most 1,000,000. Pickup and drop-off must differ. | Looser. The backend rejects some bookings the website lets through. |
| Parcel details | Optional dimensions (all three or none), weight, fragile, keep upright, perishable, handling notes | Missing |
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

State: IN PROGRESS

- Review the uncommitted `README.md` and `playwright.config.ts` edits, then commit or revert them.
- Get the full check suite passing on macOS (older docs assume Windows and a D: drive).
- Point the older docs at AGENTS.md and this file instead of `PLANFORAGENTS.md`.

### Phase 1: clean up the code so syncing is easy

State: IN PROGRESS

- Format the codebase so it is readable. About 160 lines run past 200 characters, and booking, address and profile screens are packed into dense one-liners.
- Split `customer-policy.ts` into a route table grouped by area (auth, account, bookings, addresses, notifications, settings). Keep the allowlist behaviour, and add a test that only listed routes are reachable.
- Create one `src/lib/api/input-rules.ts` that copies the backend's `input-rules.ts` and parcel limits. Use it in every form schema.
- Add a contract check script that compares the website's allowlist with the staging Swagger file and reports drift.
- Add `emailVerifiedAt`, `pendingEmail` and `onboardingCompletedAt` to the profile schema.

### Phase 2: fix what is wrong today

State: NOT STARTED

- Forgot password: enter email, then enter code and new password, with resend and wrong/expired-code messages. Fix the Help text.
- Change email: request, enter code, resend, cancel, and show any pending change when the page loads.
- Booking rules: stricter phone, name and length limits, and a pickup-and-drop-off-must-differ check before submit.
- Onboarding: use the account flag and remove the `localStorage` key.

### Phase 3: remove website-only dependencies

State: NOT STARTED

- Rebuild Home, the unread dot and the Orders filters on the normal endpoints, as the app does.
- Delete the summary/unread-count routes, the query flag and their tests.
- Keep browser push off. Leave the code in place but disabled, and record why here.

### Phase 4: add the missing app features

State: NOT STARTED

- Email confirmation banner (Home, Pending, Profile) and a code screen.
- Parcel details in booking, review, confirmation and order detail.
- Status colours from `design_tokens.dart` (`AppStatusColors`), with light and dark variants.
- Delivery estimate shown as "arriving around HH:MM", only while out for delivery.
- Ask to save new addresses before submitting a booking, as the app does.
- Clear messages when code requests are rate-limited.

### Phase 5: same-day booking

State: NOT STARTED

- Compare the website request and result handling with `intraday.service.ts` on main: rider nearby or no rider, expiry, move to tomorrow, and the requested delivery date.
- Test on staging with a designated account (needs owner OK), then turn the flag on.

### Phase 6: content pages

State: NOT STARTED

- Copy Help, Delivery guidelines, Terms, Privacy and Contact support from the app, with website wording.
- Some app text no longer matches the backend: Help says a reset email is sent (it is a code), and says same-day gets a rider "within 30 minutes". Use what the backend actually does on the website and report the differences to the owner for the app.

### Phase 7: check against the real backend

State: NOT STARTED

Run on the Railway staging API with designated accounts, with owner OK. Check the full flows: register, confirm email, approval, onboarding, book (scheduled and same-day), track, cancel, reschedule, rate, addresses, notifications, change email and password, and password reset. Cross-check each in the mobile app. Then set the synced commit at the top of this file.

## Progress log

- 2026-10-13: Studied `renier-express` main `e160a3b` (backend API, mobile member screens, business rules). Wrote this plan and the new AGENTS.md. No code changed.
