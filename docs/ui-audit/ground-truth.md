# UI/UX audit: ground truth

Read-only research for the member website UI/UX overhaul (2026-10-17).

- Source of truth: local `../renier-express` checkout at `e160a3b` (mobile 1.0.11), the synced commit in `docs/PLAN.md`. `git fetch` was not run (no network allowed for this task), so upstream changes after `e160a3b` were not checked.
- Website: branch `docs/ui-audit` at `663221c`.
- Paths starting `backend/`, `mobile/` or `docs/architecture/` are in `../renier-express`. Paths starting `src/` or `tests/` are in this repo.
- No code was run. The step counts in Section C come from reading the code and the aria snapshots in `tests/browser/inventory/desktop/*.aria.yml`, so they are estimates, not measurements.

---

## A. What members can do (backend)

### A.1 Member-callable endpoints

These are all the routes a `member` token can call. Routes with only `AuthGuard` (no `@Roles`) are open to every role, members included.

| # | Method and path | Guard / roles | Purpose | Called by mobile | Called by website |
| --- | --- | --- | --- | --- | --- |
| 1 | `POST /auth/register` | public | Register. `dcphIdPhotoPath` gives `pending`, a valid `inviteCode` gives `approved` (`backend/src/modules/auth/auth.controller.ts:27`, `auth.service.ts:104-118`) | yes | yes |
| 2 | `POST /auth/register/invite/:token` | public | Legacy alias (`auth.controller.ts:37`) | no | no |
| 3 | `POST /auth/login` | public | JWT plus profile. A suspended account gets 403 "Your account is suspended." (`auth.controller.ts:48`, `auth.service.ts:221-222`) | yes | yes |
| 4 | `POST /auth/forgot-password` | public | Emails a 6-digit code (`auth.controller.ts:55`) | yes | yes |
| 5 | `POST /auth/reset-password` | public | `{email, code, newPassword}` (`auth.controller.ts:66`) | yes | yes |
| 6 | `POST /auth/logout-all` | auth | Revokes every token (`auth.controller.ts:78-79`) | no | no |
| 7 | `GET /invite-codes/:token` (+ legacy `/invites/:token`) | public | Checks an invite code (`auth.controller.ts:114,121`) | no | yes (`src/features/auth/registration-form.tsx:163`) |
| 8 | `POST /upload/registration/ticket` | public, 5/min | Ticket for an upload before the account exists (`upload.controller.ts:157`) | yes | yes |
| 9 | `POST /upload/registration/dcph-id` | ticket header | ID photo upload (`upload.controller.ts:167`) | yes | yes |
| 10 | `POST /upload/image` | auth. Members may use the `item-photos`, `dcph-ids` and `avatars` buckets (`upload-authorization.ts:13-23`) | Upload an image (`upload.controller.ts:106`) | no member use found | yes, avatars (`/api/profile-photo`) |
| 11 | `GET /me` | auth | Profile (`account.controller.ts:28`) | yes | yes (session) |
| 12 | `PATCH /me/profile` | auth | `fullName`, `contactNumber`, `avatarPath` (`account.controller.ts:34`) | yes | yes |
| 13 | `POST /me/change-password` | auth | `currentPassword`, `newPassword`. Bumps `tokenVersion`, which signs out other devices (`account.controller.ts:43`, `account.service.ts:325`) | yes | yes |
| 14 | `POST /me/change-email` | auth, 5/min | `newEmail`, `currentPassword`. Emails a code to the new address (`account.controller.ts:52`) | yes | yes |
| 15 | `POST /me/change-email/confirm` | auth | `code` (`account.controller.ts:62`) | yes | yes |
| 16 | `DELETE /me/change-email` | auth | Cancels a pending email change (`account.controller.ts:74`) | yes | yes |
| 17 | `POST /me/verify-email` | auth | `code` (`account.controller.ts:80`) | yes | yes |
| 18 | `POST /me/resend-verification` | auth, 5/min | (`account.controller.ts:89`) | yes | yes |
| 19 | `GET`/`PATCH /me/notification-preferences` | auth | Global `inApp` and `push` flags, plus `inApp`/`push` for each of `booking`, `delivery`, `account`, `marketing` (`account.controller.ts:98,104`) | yes | yes |
| 20 | `POST /me/onboarding/complete` | auth | Records onboarding on the account (`account.controller.ts:116`) | yes | yes |
| 21 | `GET/POST /addresses`, `PATCH/DELETE /addresses/:id` | auth | Saved addresses: `label`, `formattedAddress`, `lat/lng`, `placeId`, `notes`, `isDefault`, `personName`, `contactNumber`, `addressType` sender or recipient (`address.controller.ts:30-53`, `address.dto.ts`) | yes | yes |
| 22 | `GET /settings` | admin, member, rider | Fee, cutoff, capacity and coverage (`settings.controller.ts:15-16`) | yes | yes |
| 23 | `GET /ai/capacity/:date` | member, admin | Capacity left for a delivery date (`ai.controller.ts:21-22`) | yes | yes |
| 24 | `GET /ai/eta/:orderId` | member | ETA (`ai.controller.ts:29-30`) | no | no (uses `estimatedDeliveryMinutes` on the order detail) |
| 25 | `POST /bookings` | member | Scheduled booking (`booking.controller.ts:37-38`) | yes | yes |
| 26 | `GET /bookings?limit&offset&search` | member | Own bookings, paged, searched on the server (`booking.controller.ts:53-54`) | yes | yes |
| 27 | `GET /bookings/:id` | member (own only) | Detail with history, stops, `pickupProof`, `pod` (signed URLs), `rating`, `canRate`, `hasAssignedRider` (`booking.controller.ts:73`, `booking.service.ts:310-398`) | yes | yes |
| 28 | `GET /bookings/:id/tracking` | member, admin | Rider identity and latest location, only while `out_for_delivery` and the batch is confirmed with a rider (`booking.controller.ts:84`, `booking.service.ts:414-480`) | yes | yes |
| 29 | `PATCH /bookings/:id/cancel` | member, admin | (`booking.controller.ts:132`) | yes | yes |
| 30 | `PATCH /bookings/:id/reschedule` | member, admin | `{newDate}` (`booking.controller.ts:143`) | yes | yes |
| 31 | `POST /bookings/intraday` | member | Same-day pickup request (`intraday.controller.ts:25-26`) | yes | yes (behind a flag, see C) |
| 32 | `POST /bookings/:id/rating` | member | `{stars 1-5, comment?}` (`rating.controller.ts:31-32`) | yes | yes |
| 33 | `GET /bookings/:id/rating` | member, admin | (`rating.controller.ts:43-44`) | no (it is in the detail) | no |
| 34 | `GET /riders/:id/rating-summary` | member, admin, rider | (`rating.controller.ts:54-55`) | no | no |
| 35 | `GET /notifications?limit&offset`, `PATCH /notifications/:id/read`, `PATCH /notifications/read/all`, `DELETE /notifications/:id`, `DELETE /notifications` | auth | Inbox (`notification.controller.ts:39-80`) | yes | yes |
| 36 | `POST /notifications/device-token` | auth | `{token, platform: android, ios or web}` (`notification.controller.ts:86`) | yes | yes (browser push, behind a flag) |

Unused by both clients: 2, 6, 33, 34, and 24 on its own. Neither client offers "sign out everywhere" (6).

### A.2 Order status machine

The statuses are in `backend/src/store/types.ts:3-17`. The transition table is in `backend/src/common/constants/status-transitions.ts:3-25`. The code is the authority. `docs/architecture/BUSINESS-RULES-AND-PROTOCOLS.md` §4.1 does not list `out_for_pickup`.

| From | Allowed next statuses | Who triggers it |
| --- | --- | --- |
| `order_placed` | `confirmed`, `cancelled` | System (immediately for scheduled). For same-day, the rider accepts or declines, or the request expires after 10 min |
| `confirmed` | `batched`, `cancelled` | Batch generation, or the member |
| `batched` | `assigned`, `cancelled` | Admin confirms the batch |
| `assigned` | `out_for_pickup`, `out_for_delivery`, `cancelled`, `batched` (undo of a batch confirm) | Rider, or admin |
| `out_for_pickup` | `picked_up`, `cancelled` | Rider |
| `picked_up` | `in_transit`, `arrived_at_hub` | Rider |
| `in_transit` | `arrived_at_hub`, `out_for_delivery`, `failed_attempt` | Rider |
| `arrived_at_hub` | `batched`, `out_for_delivery` | System or rider |
| `out_for_delivery` | `delivered`, `failed_attempt`, `returned_to_sender` | Rider (proof of delivery) |
| `failed_attempt` | `rescheduled`, `returned_to_sender` | Rider, admin or **member reschedule** |
| `rescheduled` | `confirmed`, `batched` | System. Member reschedule writes `rescheduled` and then `confirmed` straight away (`booking.service.ts:906-919`) |
| `delivered`, `returned_to_sender`, `cancelled` | none (terminal) | |

"Closed" for member lists = `delivered`, `cancelled`, `returned_to_sender` (`mobile/lib/models/app_models.dart:1469-1473`, `src/lib/api/bookings.ts:70`).

### A.3 Member action matrix by status (backend behaviour)

| Status | Cancel | Reschedule | Rate | Live tracking | Proof shown | Notes |
| --- | --- | --- | --- | --- | --- | --- |
| `order_placed` | **yes** | no | no | no | no | A same-day request stays here until the rider responds (`intradayExpiresAt`) |
| `confirmed` | **yes** | **yes** | no | no | no | |
| `batched` | **yes** | **yes** | no | no | no | Cancelling takes the stops off the batch (`booking.service.ts:749-775`) |
| `assigned` | **yes** | **yes** | no | no | no | |
| `out_for_pickup` | no | no | no | no | no | **Mobile shows Cancel here, and the backend refuses it** (`booking_detail_screen.dart:710-717` compared with `booking.service.ts:739-747`). The website hides it correctly (`src/lib/api/order-actions.ts:16-17`) |
| `picked_up`, `in_transit`, `arrived_at_hub` | no | no | no | no | pickup proof | |
| `out_for_delivery` | no | no | no | **yes**, when the batch is confirmed and a rider is assigned | pickup proof | ETA (`estimatedDeliveryMinutes`, `etaComputedAt`) |
| `delivered` | no | no | **yes**, once, if `canRate` (no rating yet and the proof of delivery has a rider) (`booking.service.ts:385-390`, `rating.service.ts:44-80`) | no | pickup proof and proof of delivery (photo, signature, amount, payment) | |
| `failed_attempt` | no | **yes** (the pickup stays in the past) | no | no | pickup proof | `failedAttemptCount` |
| `rescheduled` | no | no | no | no | | Only lasts an instant |
| `returned_to_sender`, `cancelled` | no | no | no | no | whatever proof exists | terminal |

**The business rules doc and the code disagree:** BUSINESS-RULES §12.1 and §21.6 say members cannot cancel `batched` or `assigned` orders, but `cancelBooking` allows `order_placed`, `confirmed`, `batched` and `assigned` (`booking.service.ts:739-747`). Mobile and the website both follow the code.

### A.4 Booking rules and time windows

| Rule | Scheduled (`POST /bookings`) | Same-day (`POST /bookings/intraday`) |
| --- | --- | --- |
| Who | Approved and active member, otherwise 400 "Only approved members can create bookings" (`booking.service.ts:137-148`) | Same (`intraday.service.ts:157-165`) |
| Pickup date | At least `earliestBookablePickupDate`: tomorrow, or the day after tomorrow once the daily cutoff has passed (default `20:00` PHT, admin setting) (`common/utils/booking-cutoff.ts:44-50`, `booking.service.ts:100-128`) | Today. Refused after the cutoff with "Same-day pickup closes at the daily {cutoff} cutoff…" (`intraday.service.ts:205-213`) |
| Delivery date | On or after the pickup date (`booking.service.ts:130-134`) | Today or later, default today (`intraday.service.ts:215-221`) |
| Capacity | Checked per delivery date against the effective daily limit (default 150) under a lock: "Selected delivery date is at capacity" (`booking.service.ts:237-243`) | Not checked |
| Coverage | Pickup and drop-off must be inside the settings coverage areas (`booking.service.ts:150-162`) | Uses the fixed coverage check (`intraday.service.ts:167-172`) |
| Same address | Refused (`booking.service.ts:172-192`) | Refused |
| Parcel | Dimensions are all-or-nothing. Weight is optional. `isFragile`, `isPerishable`, `keepUpright` and `handlingNotes` are optional (`booking.service.ts:203-226`, `item-handling.dto.ts`) | Same |
| Payment | `paymentOnDelivery` needs `codAmount > 0`. The fee comes from settings (`booking.service.ts:251-282`) | **Flat fee of ₱100 in code** (`intraday.service.ts:56,105`). This can differ from the settings fee the website quotes |
| Time window | Optional `morning`, `afternoon` or `evening` | none |
| Rider requirement | | Available rider with a batch today, a location less than 15 min old, and within 15 km. Otherwise 409 with two possible messages (`intraday.service.ts:45-57,222-283`) |
| Response window | | 10 min (`INSERTION_RESPONSE_TTL_MS`). Accept gives `confirmed` in the rider's batch. Decline or expiry gives `confirmed` with pickup tomorrow, and the delivery date moves to tomorrow or later (`intraday.service.ts:353-512,520-563`) |

Reschedule (`booking.service.ts:793-930`):
- `newDate` can be today or later (PHT). Unlike a new booking, today is allowed.
- `newDate` must differ from the current delivery date.
- The new date must have capacity.
- There is no upper limit in the backend. Mobile caps the picker at 60 days (`booking_detail_screen.dart:297-303`). The website has no cap (`order-actions.tsx:301-308`).
- Pickup moves only if it has not happened yet and its date is in the past (moves to today) or after the new delivery date (moves to the new delivery date). `failedAttemptCount` resets to 0, and a notification is sent.

Live tracking (`booking.service.ts:414-480`): `available` is true only while the order is `out_for_delivery` and the batch is confirmed with a rider. It returns the rider's first and full name, contact number, plate, photo, rating average and count, and the latest location. BUSINESS-RULES §15.2 and §15.4 say: show the rider and destination markers, a GPS pill, and "Last updated", refresh every **10 s**, and **never show raw coordinates or GPS accuracy to members**.

### A.5 Account states

| State | Backend effect | Mobile (`mobile/lib/app.dart:122-182`) | Website |
| --- | --- | --- | --- |
| Email unconfirmed (`emailVerifiedAt` null) | Nothing is blocked | Banner on Pending, Profile (`email_verification_banner.dart`) and `/account/verify-email` | Notice on Home, Profile and Pending (`src/features/profile/email-confirmation.tsx:16-27`), plus `/member/confirm-email` |
| `pending` | Can sign in and use `/me`, addresses and notifications. Booking returns 400 | Only `/member` (the pending screen) and `/member/profile`, plus shared account and support routes. Bottom bar shows Home and Profile. The app polls every 15 s (BUSINESS-RULES §2.3) | `requirePageSession(path, allowPending)` allows `/member` (the `PendingApproval` card), `/member/profile` and `/member/confirm-email`. Every other page redirects to `/member` (`src/lib/server/session.ts:56-68`). A manual "Check status" button, no polling (`src/features/auth/pending-approval.tsx:26-44`) |
| `rejected` | Can sign in | Locked to `/account-status/rejected` | `/account-status/rejected` shows the reason and Sign out (`src/app/account-status/[mode]/page.tsx`) |
| Suspended (`isActive=false`) | Login returns 403, and `AuthGuard` rejects existing tokens (`common/guards/auth.guard.ts:52`) | `/account-status/suspended` screen | **No screen.** Only the login error is shown. `memberDestination` returns `/account-status/suspended` (`src/lib/api/contracts.ts:88`), but `resolveSession` throws 401 for inactive accounts (`src/lib/server/session.ts:49`), so the member ends up on `/login` |
| Onboarding not completed | Nothing is blocked | Every member route is forced to `/member/onboarding` until it is finished or skipped (`app.dart:174-182`) | Only `/member` redirects to `/member/onboarding` (`src/app/(customer)/member/page.tsx:15-17`). Other pages stay open. Home shows a link back to the guide (`member-onboarding.tsx:10-19`) |
| Admin or rider | | Their own app areas | Refused with "This website is for members…" (`session.ts:43-48`) |

---

## B. How the mobile app presents it

Navigation (`mobile/lib/screens/member/member_shell_screen.dart:34-48`): a bottom bar with **Home, Orders, Notifications, Profile**. Pending members see Home and Profile only. Booking, booking detail, saved addresses, settings and support screens open on top of a tab, with a back button.

| Screen | Purpose | Primary action | Per-status content and notes |
| --- | --- | --- | --- |
| Home (`member_home_screen.dart`) | Overview | Large red **"Book a Delivery"** card directly under the greeting (`:151-221`) | **First:** greeting, then the Book a Delivery card, then "Ongoing Orders (n)" (3 cards, each with a **Track** button), then "Recent Orders" (3 cards). Each section has View All. Pull to refresh. **Bug:** `_isDoneState` matches substrings, so `out_for_delivery` ("deliver") and `failed_attempt` ("fail") count as done and appear under Recent with no Track button (`:310-316`) |
| Orders (`member_orders_screen.dart`) | Find orders | Card tap or "Track Order ->" (`:449-454`) | Filter chips All, Ongoing, Delivered, Cancelled (`:324-326`). The search icon opens a search box (`:118,151`). The empty state has "Book a Delivery" (`:278-306`) |
| Booking (`create_booking_screen.dart`) | Book a delivery | One long form, no review step | Order on the screen: "Pickup Details", **same-day switch** (`:862-893`), saved sender chip, sender name and phone (prefilled from the account), pickup address (opens the map picker), "Delivery Details", saved recipient chip, recipient name and phone, delivery address, remarks (saved with the recipient address), "What are you sending?", parcel size and weight, special handling, Cash on Delivery with amount and totals, time window (default morning), pickup and delivery dates (**prefilled** to the earliest pickup date and the day after, `:108-109,165-168`, up to 90 days ahead, `:262-282`), cutoff warning (`:1429`), Submit. Before sending it offers to save new addresses (`:750`). The result is a snackbar, then the screen closes |
| Address picker (`address_picker_screen.dart`) | Pick a location | "Use Address" (`:474-475`) | Search, pin, "use current location" (`:455`) |
| Booking detail (`booking_detail_screen.dart`) | Track and act | Reschedule (filled button), then Cancel (outlined) at the bottom | **Order on the screen** (`:482-705`): **summary card** (reference, status chip, recipient, sender, pickup and delivery dates, COD, payment, fee, total due), then **ETA card** (out for delivery only), then **Route Info**, then **Live Tracking** (map with rider and dropoff, rider card, out for delivery only, polled), then **Status History**, then Proof of Pickup, then Proof of Delivery (photo, signature, map of the delivery spot with Open in Maps), then your rating or "Rate your delivery" shown inline, then Reschedule Delivery, then Cancel Booking. Cancel and reschedule both ask for confirmation, and reschedule spells out what happens to the pickup (`:216-226,297-345`) |
| Saved addresses (`saved_addresses_screen.dart`) | Manage addresses | + button on each tab (`:303`) | Tabs "Pickup Locations" and "Recipients" (`:175-176`). Edit and delete on each card. **Delete has no confirmation** (`:80-92,454`) |
| Notifications (`common/notifications_screen.dart`) | Inbox | Tap an item: marks it read and opens its order (`:258-268`) | Swipe to delete (`:363-366`). "Mark all as read", and Clear all with a confirmation (`:207-226,316-325`). Load more (`:447`) |
| Notification preferences (`common/notification_preferences_screen.dart`) | Channels | Switches | Booking updates, Delivery updates, Account & security and Promotions, each with In-app and Push (`:180-264`) |
| Profile (`member_profile_screen.dart`) | Account hub | List of links | Stats: Total, Completed, Active (`:256-274`). Email banner (`:281`). Edit Profile, Saved Addresses, Change Email, Change Password, Notification Preferences (`:297-329`). Help & FAQs, Delivery Guidelines, Contact Support, Terms, Privacy (`:347-375`). Sign Out with confirmation (`:58,399`). **No avatar upload** for members |
| Account screens (`common/account_settings_screens.dart`) | Edit details | Each change has its own screen | Edit Profile (`:357`), Change Email (password, then code, `:558-680`), Change Password (`:770`) |
| Onboarding (`member_onboarding_screen.dart`) | First-run guide | "Book a Delivery" or "Explore first" (`:515-531`) | Swipeable pages with Skip and Next (`:85-132`): how it works (your details, pick a date, confirm) and features (batches, saved addresses, same-day, delivery window, live map) |
| Auth (`screens/auth/*`) | | | Login: forgot-password link passes the email over (`login_screen.dart:73`), plus **demo-account buttons** (`:240-262`, mobile only). Register: ID photo from camera or gallery plus an optional invite code field in the same form (`register_screen.dart:107-117,227,326`). Forgot password in 3 steps (`forgot_password_screen.dart:41-205`). Pending screen with "What happens next" steps (`pending_approval_screen.dart:105-121`). Account status (`account_status_screen.dart`). Verify email (`verify_email_screen.dart`) |

What the app puts **first**:
- **Home:** the "Book a Delivery" call to action, then ongoing orders with Track.
- **Booking detail:** the summary card (reference, status, recipient, dates, money), then the ETA when out for delivery, then the route. Live tracking comes **before** history and proof, and the actions come last.

---

## C. Task flows: website compared with the app

"Steps" means clicks, taps and field entries on the shortest successful path, counted from the signed-in Home screen (or from the sign-in page for auth jobs). "Decisions" means the choices or values the member must supply. Optional fields are listed separately.

| Job | Website path and steps | Web steps / decisions | Mobile path and steps | Mobile steps / decisions |
| --- | --- | --- | --- | --- |
| Sign in | `/login`: email, password, Sign in (`src/features/auth/login-form.tsx:36-63`). Goes to `/member`, or onboarding the first time | 3 / 2 | Same (`login_screen.dart`) | 3 / 2 |
| Register (ID photo) | `/register`: name, mobile, email, password, confirm password. "DCPH ID photo" is preselected, then choose a file or "Take a photo", tick the agreement, Create account (`registration-form.tsx:209-378`). Goes to the pending view at `/member` | 8 / 7 | Photo source sheet (2), name, email, phone, password, confirm, submit (`register_screen.dart`) | about 8 / 6 |
| Register (invite code) | Same fields, plus the **"Invite code" radio**, then the code. The code is checked first (`registration-form.tsx:163`), then the account is created. Goes to `/member`, then onboarding. A `?code=` link preselects the radio and fills the code | 9 / 8 (7 / 6 with a link) | One form with an invite code field and no radio (`register_screen.dart:326`) | 7 / 6 |
| Reset password | Login, "Forgot password?", email, Send code, then 6-digit code, new password, confirm, Set new password, then "Sign in" link and sign in again (`recovery-form.tsx`). The email is **not** carried over from login | 10 / 5 | Same 3 steps. The email is prefilled from login (`login_screen.dart:73`) | 9 / 4 |
| Confirm email | Home notice "Confirm email" link, `/member/confirm-email`, code, Confirm email (`email-confirmation.tsx:16-117`) | 3 / 1 | Profile tab, banner "Verify", code, confirm | 4 / 1 |
| Onboarding | Automatic redirect. One page with 3 text steps, then "Book a delivery" or "Go to Home" (`member-onboarding.tsx:61-105`) | 1 / 1 | Pages with Skip or Next, then Book or Explore | 1-4 / 1 |
| **Book a scheduled delivery (no saved addresses)** | Home "Book a delivery", **Step 1:** "Choose location", search, pick a suggestion, "Confirm location", repeat for the recipient (4), recipient name, mobile, Continue. **Step 2:** description, pickup date, delivery date (both **empty by default**), "Review booking". **Step 3:** "Confirm booking". Then 2 optional "Save address" forms (`scheduled-booking.tsx:246-680`, `location-picker.tsx:36-392`) | **17 / 7 required + 10 optional** (4 dimensions, 2 flags, notes, COD and amount, time window) | Book, pickup field, picker (search, Use Address), recipient name and phone, delivery field, picker, description, Submit, save-address prompt. Dates and time window are prefilled. No review step | about 13 / 5 |
| Book a scheduled delivery (saved addresses) | Book, choose saved pickup, choose saved recipient (fills name and phone), Continue, description, pickup date, delivery date, Review, Confirm | 9 / 5 | Book, sender chip and pick, recipient chip and pick, description, Submit | about 7 / 3 |
| Book a same-day pickup | **Only when `RENIER_API_INTRADAY_V1=true`** (`src/app/(customer)/member/bookings/new/page.tsx:6`, `src/lib/server/env.ts:4-5`). It is `false` in `.env.example` and `.env.local`, and BLOCKED in PLAN Phase 5, so **members cannot do this on the website today.** When it is on: the "Request same-day pickup" radio, then the same steps with the delivery date set to today, Review, "Send pickup request", then a waiting panel with a manual "Refresh request status" (`intraday-progress.tsx:50-80`) | (blocked) 9 / 5 | Same-day switch, same form, dates locked | about 8 / 3 |
| Find an order | Typing in the Home "Find an order" box **moves to `/member/orders?search=` after 250 ms** while you type (`member-dashboard.tsx:20-28`), then click the reference. Alternative: Orders, filter button, find the row, click the **reference link** (the only clickable cell, `order-table.tsx:26-33`) | 2 (2 pages) / 1, or 3 / 2 | Orders tab, search icon, type, tap the card | 4 / 1 |
| Track an order | Home, reference link in "Ongoing orders", then on the detail page scroll past the Pickup, Delivery, Package and Payment cards and the action row to "Rider tracking". The map is **hidden** until "Show rider map" (`order-detail.tsx:54-139`, `order-tracking.tsx:129-144`) | 2 + scroll / 0 | Tap Track on Home (Home bug, see B), then the detail page shows summary, ETA, route, and then a live map that is open by default | 1 + scroll / 0 |
| View proof | Detail page, scroll below tracking and the estimate to "Pickup proof" or "Delivery proof", "Enlarge … photo" (`order-proof.tsx`) | 1 + scroll / 0 | Detail page, scroll, tap the thumbnail to see it full screen | 1 + scroll / 0 |
| Reschedule | Detail page, "Reschedule", date in the dialog, "Confirm reschedule". The dialog shows where the pickup ends up (`order-actions.tsx:221-308`) | 3 / 1 | "Reschedule Delivery", date picker and OK, confirmation dialog | 4 / 1 |
| Cancel | "Cancel booking" (a text button), "Confirm cancellation" (`order-actions.tsx:241-249,265-270`) | 2 / 0 | "Cancel Booking", confirm | 2 / 0 |
| Rate | "Rate delivery", star radio, optional comment, "Submit rating" (`order-actions.tsx:231-240,311-342`) | 3 / 1 | Inline card: stars, optional comment, submit | 2 / 1 |
| Add a saved address | Nav "Saved addresses", optionally the "Recipients" tab, "Add address", label, (type select), "Choose location", search and pick, "Confirm location", optional contact, mobile, notes and default, Save (`saved-addresses.tsx:129-140,433-495`) | 8 / 2 (+5 optional) | Profile, Saved Addresses, tab, +, label, picker and Use Address, Save | about 8 / 2 |
| Edit a saved address | "Edit", change, Save | 3 / 1 | Edit, change, Save | 3 / 1 |
| Delete a saved address | "Delete", "Delete address" in a dialog (`saved-addresses.tsx:224-291`) | 2 / 0 | Delete (no confirmation) | 1 / 0 |
| Read a notification | Bell, item, "View order". **The item stays unread** until you also click "Mark as read" (`inbox.tsx:99-114`) | 2-3 / 0 | Notifications tab, tap (marks it read and opens the order) | 2 / 0 |
| Delete one notification | Bell, "Delete", "Delete notification" | 3 / 0 | Swipe | 2 / 0 |
| Clear all, mark all read | Bell, "Clear all", confirm; or Bell, "Mark all as read" | 3; 2 | Tab, Clear all, confirm; tab, Mark all | 3; 2 |
| Notification preferences | Account, "Notification preferences", tick a box (saves straight away) (`notification-preferences.tsx:31-110`). There are also 2 more entry points (see D) | 3 / 1 | Profile, Notification Preferences, switch | 3 / 1 |
| Edit profile | Account, "Your profile", edit, "Save changes" (`profile-settings.tsx:203-240`) | 4 / 1 | Profile, Edit Profile, edit, save | 4 / 1 |
| Change email | Account, Your profile, new email, current password, "Send code", code, Confirm (`change-email-card.tsx`) | 7 / 3 | Same, on its own screen | 7 / 3 |
| Change password | Account, Your profile, current, new, confirm, "Update password" (`profile-settings.tsx:272-335`) | 6 / 3 | Same, on its own screen | 6 / 3 |
| Profile photo | "Change profile photo", file, upload (`avatar-upload.tsx`) | 3 / 1 | **Not in the app** | n/a |

Flows that are worst on the website (most steps or most friction):
1. **Book with no saved addresses: 17 steps over 3 steps of one page, compared with about 13 in the app.** Each address takes 4 actions (Choose, search, pick, Confirm), and both dates start empty while the app prefills them.
2. **Reset password: 10 steps.** The email is not carried over from the login page.
3. **Register with an invite code: 9 steps.** The extra radio comes first. The app uses one field.
4. **Track an order:** this is the most important job while a parcel is out for delivery, but the tracking card sits below four static cards and the action row, and the map needs a click. In the app it is one tap with the map open.
5. **Read a notification:** "View order" does not mark the item read, so it takes an extra click compared with the app.
6. **Book with saved addresses: 9 steps compared with about 7.** The review step and empty dates add the difference.

---

## D. Website surface that serves no member job

`(aria)` marks controls confirmed in `tests/browser/inventory/desktop/*.aria.yml`.

| # | Surface | Problem | Where |
| --- | --- | --- | --- |
| 1 | "Help" in the header **and** "Help" in the account menu | The same link twice in one header | `src/components/layout/customer-shell.tsx:83-85,125-127`; (aria) FE-SHELL-02 |
| 2 | Profile page links "Saved addresses" and "Notification preferences" | The first is already in the top nav. The second is the third entry point, after the account menu and the inbox "Preferences" link | `src/features/profile/profile-settings.tsx:193-201`, `customer-shell.tsx:117-124`, `src/features/notifications/inbox.tsx:67-69`; (aria) FE-MEM-16, FE-SHELL-04 |
| 3 | "Saved addresses" link in the booking page heading | Repeats the nav. It leaves the form mid-draft, and the draft is not kept | `src/features/bookings/scheduled-booking.tsx:250-252`; (aria) FE-MEM-07/08/09 |
| 4 | "Refresh profile photo" | Fixes an expired signed URL. Not a member job | `src/features/profile/profile-overview.tsx:64-66`; (aria) FE-MEM-16 |
| 5 | "Refresh proof" on every proof card, plus "Refresh image link" | Technical recovery for signed URLs | `src/features/bookings/order-proof.tsx:127-129,36-44`; (aria) FE-MEM-12-moving/delivered |
| 6 | Manual "Refresh" buttons next to auto-polling: Order history, "Refresh tracking", "Refresh request status", inbox "Refresh", "Refresh preferences" | Data already refreshes on its own (30 s, 15 s, 15 s). Five extra controls | `order-detail.tsx:166-173` (polls `:26`), `order-tracking.tsx:45-52` (polls `:20-21`), `intraday-progress.tsx:70-77`, `inbox.tsx:140-147`, `notification-preferences.tsx:112-124`; (aria) FE-MEM-12-*, FE-SHELL-04, FE-MEM-18 |
| 7 | "Use center of map" | Repeats clicking the map or searching | `src/features/addresses/location-picker.tsx:349-356`; (aria) FE-MEM-07 |
| 8 | Tracking shows "Reported accuracy: approximately N metres" and "Open recorded location" (a raw lat/lng link) | **Breaks BUSINESS-RULES §15.2 and §15.4** (no GPS accuracy or raw coordinates for members) | `src/features/bookings/order-tracking.tsx:115-128`; (aria) FE-MEM-12-moving |
| 9 | Delivery estimate source line "Model estimate" / "Standard estimate" / "Calculated …" | Internal ETA model detail | `src/components/orders/delivery-estimate.tsx:8-30`; (aria) FE-MEM-12-moving |
| 10 | Orders pagination ("Previous" disabled, "Page 1", "Next" disabled) and "0 orders" shown with **no orders** | Controls with nothing to page | `src/features/bookings/orders-list.tsx:124-128,156-174`; (aria) FE-SHELL-02, FE-SHELL-04 |
| 11 | Home "Find an order" box that **navigates away while you type** | A second Orders search that moves the page from under the member | `src/features/bookings/member-dashboard.tsx:20-28,49-59`; (aria) FE-MEM-01 |
| 12 | Two links named "View all orders" on Home that go to different URLs | Ambiguous duplicate names | `member-dashboard.tsx:125-127` (used twice, `:79-94`); (aria) FE-MEM-01 |
| 13 | Profile statistics shown as 4 links (Total, Ongoing, Delivered, Cancelled) | Repeats the Orders filter buttons. The app shows 3 plain numbers | `src/features/profile/profile-overview.tsx:85-107`; (aria) FE-MEM-16 |
| 14 | Collection total shown twice in the booking form (the bar inside the form and the "Total to collect" side panel) | CSS shows one per breakpoint. Two pieces of code for one fact | `scheduled-booking.tsx:603-613` and `:641-677` |
| 15 | Confirmation page: two "Save address" forms **every time**, even when both addresses came from saved addresses | Pointless, or creates duplicate saved addresses | `scheduled-booking.tsx:222-237`, `src/features/bookings/save-booked-address.tsx:102-148`; (aria) FE-MEM-10, FE-MEM-11 |
| 16 | Confirmation "Your orders" link | Repeats the nav. "View booking" is the real next step | `scheduled-booking.tsx:218-220`; (aria) FE-MEM-10 |
| 17 | 404 page "Back to website" goes to `/`, which redirects to `/member` | Repeats the logo and "Go to orders" | `src/app/not-found.tsx:14-16`, `src/app/(public)/page.tsx:3`; (aria) FE-PUB-12-missing |
| 18 | Contact support page: "Support contact details are not available yet." | A placeholder or development note. The page offers no contact method, yet it is linked from the footer and from every support page | `src/app/(public)/[content]/page.tsx:24-37`; (aria) FE-PUB-10-contact |
| 19 | Support pages: the "More information" nav repeats the footer "Legal" nav, which has the same 4 links | Duplicate navigation | `src/components/content/support-content.tsx:66-70`, `src/components/layout/public-shell.tsx:18-23`; (aria) FE-PUB-09/10 |
| 20 | Help and support pages use `PublicShell` even when signed in. The member navbar, bell and account menu disappear, and the header "Help" link points at the current page | The member loses navigation | `src/app/(public)/help-faqs/page.tsx:9`, `public-shell.tsx:9-11`; (aria) FE-PUB-09 banner |
| 21 | Notification preferences "Inbox" link goes to `/member/notifications`, which **redirects to Home** | Leaves the page to open a panel the bell already opens | `src/features/notifications/notification-preferences.tsx:65-67`, `src/app/(customer)/member/notifications/page.tsx:5`; (aria) FE-MEM-18 |
| 22 | Account menu "account-identity" paragraph | Repeats the name already shown on the trigger | `customer-shell.tsx:108,113` |
| 23 | Pending-member nav filter that keeps `/member/profile`, which is not a nav item | Dead code. Pending members only see "Home" | `customer-shell.tsx:57-62` |
| 24 | Orders note "This filter covers your 200 most recent orders…" and the same note on Profile | Describes a technical limit | `orders-list.tsx:129-134`, `profile-overview.tsx:110-114` |
| 25 | Raw status text (`order placed`, `out for delivery`) in lower-case badges and history | The app uses `formatStatusLabel`. This is not wrong but looks unfinished | `src/components/orders/order-table.tsx:45`, `order-detail.tsx:50,178`; (aria) FE-MEM-01, FE-MEM-12-* |
| 26 | Same-day option behind an environment flag that is off | The capability is missing in practice. The code ships without running | `bookings/new/page.tsx:6`, `env.ts:4-5`, `.env.example:19` |
| 27 | Profile photo upload (`avatar-upload.tsx`, `/api/profile-photo`) | A member feature that the mobile app does not have (AGENTS.md: match the mobile feature set). The backend supports it | `src/features/profile/avatar-upload.tsx`, `src/app/api/profile-photo/route.ts` |
| 28 | `/account-status/suspended` destination | Unreachable, so there is no suspended state screen (see A.5) | `src/lib/api/contracts.ts:88`, `account-status/[mode]/page.tsx:12`, `session.ts:49` |
| 29 | Pending "Check status" button instead of automatic polling | Manual work the app does on its own | `pending-approval.tsx:26-44`; (aria) FE-MEM-03 |
| 30 | Order detail "← Orders" link | Repeats the nav item, which is already highlighted as `location` | `order-detail.tsx:33-35`, `customer-shell.tsx:15,68-76` |

Things worth keeping (not dead surface): the "uncertain result" recovery panels (`order-actions.tsx:198-206`, `scheduled-booking.tsx:312-319`, `profile-settings.tsx:158-187`) do serve the "never resend a write" rule. Their wording could be simpler.

Inventory gaps: there are no snapshots for `failed_attempt`, `cancelled`, `returned_to_sender`, an order that is already rated, or the suspended state.

---

## E. Parity checklist (mobile capability, then where it is on the website)

| Mobile capability | Website location | State |
| --- | --- | --- |
| Sign in | `/login` | OK |
| Forgot password with the email carried over | `/forgot-password` | Partial: the email is not prefilled |
| Register with an ID photo (camera or gallery) | `/register` with file input or "Take a photo" | OK |
| Register with an invite code or link | `/register?code=` | OK (extra radio) |
| Pending screen with "What happens next" steps and auto-polling | `/member` → `PendingApproval` | Partial: no steps, no account details, manual check |
| Rejected screen with reason | `/account-status/rejected` | OK |
| Suspended screen | none | **MISSING** |
| Email confirmation banner, verify and resend | Home, Profile and Pending notice; `/member/confirm-email` | OK |
| Onboarding guide (forced once) | `/member/onboarding` | Partial: only Home redirects to it |
| Home: greeting, Book call to action, ongoing with count, recent, View all | `/member` | OK (no Track button) |
| Orders: All, Ongoing, Delivered and Cancelled filters, search, empty state with Book | `/member/orders` | OK |
| Track button on order cards | Reference link only | Partial |
| Booking: saved sender and recipient | Selects in step 1 | OK |
| Booking: editable sender name and phone | Fixed to the account | Equivalent: mobile does not send them to the API either |
| Booking: map picker, search, current location | `LocationField` | OK |
| Booking: remarks (saved as recipient address notes) | none | Partial: notes exist only in the Saved addresses editor |
| Booking: parcel size, weight, fragile, keep upright, handling notes | Step 2 | OK |
| Booking: perishable flag | none (mobile model has `isPerishable`, the form does not) | Matches mobile |
| Booking: COD amount and totals | Step 2 and side panel | OK |
| Booking: time window | Step 2 select | OK (default is "No preference", mobile uses Morning) |
| Booking: dates prefilled, cutoff warning | Empty date fields, cutoff text | Partial |
| Booking: capacity | Shown in step 2 (mobile does not show it) | Website extra, uses a real endpoint |
| Booking: same-day pickup | Radio behind `RENIER_API_INTRADAY_V1` (off) | **MISSING in practice** |
| Booking: offer to save new addresses | After booking, always, both addresses | Partial (see D15) |
| Detail: summary card first | Heading, status, then 4 cards | Different order |
| Detail: ETA card | `DeliveryEstimate`, below tracking | OK, placed lower |
| Detail: route info and handling | Pickup, Delivery and Package cards | OK |
| Detail: live map with rider and dropoff markers, refreshed every 10 s | `OrderTracking` with the map hidden behind a toggle, rider only, every 15 s | Partial. It also shows accuracy and coordinates, which it should not |
| Detail: rider card (name, plate, rating, call) | `OrderTracking` | OK |
| Detail: status history | "Order history" | OK |
| Detail: pickup proof, proof of delivery photo and signature, full screen | `OrderProofSection` | OK |
| Detail: map preview of the delivery spot | "View recorded location" link | Partial |
| Detail: rate (inline) and the submitted rating | Dialog, plus a rating card | OK |
| Detail: reschedule with pickup explanation | Dialog | OK (no 60-day cap) |
| Detail: cancel with confirmation | Dialog | OK (correctly hidden for `out_for_pickup`, which mobile shows) |
| Saved addresses: Pickup and Recipients tabs, add, edit, delete, default, contact and notes | `/member/saved-addresses` | OK (website adds search and a delete confirmation) |
| Notifications: list, load more, unread dot | Bell → floating inbox | OK |
| Notifications: tap marks read and opens the order | "View order" plus a separate "Mark as read" | Partial |
| Notifications: delete one, clear all, mark all read | Inbox | OK |
| Notification preferences: 4 categories, in-app and push | `/member/notification-preferences` | OK (adds browser push, behind a flag) |
| Profile: stats | Profile overview (4 links) | OK |
| Edit profile, change email (code), change password | One `/member/profile` page | OK |
| Saved Addresses and Notification Preferences links from Profile | Top nav and account menu (also repeated on Profile) | OK |
| Help & FAQs, Delivery Guidelines, Contact Support, Terms, Privacy | `/help-faqs` and the `[content]` pages | OK, but Contact support has no contact details and these pages drop the member navbar |
| Sign out with confirmation | Account menu → `LogoutButton` dialog | OK |
| Profile photo upload | Profile overview | Website only (not in mobile) |
| Sign out on all devices (`/auth/logout-all`) | none | Neither client has it |
