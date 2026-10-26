# Phase 9.1 structure: Profile, saved addresses, pending approval, delivery guide

Date: 2026-10-17. Scope: information architecture and screen structure only. No visual tokens, no code. Inputs: `AGENTS.md`, `docs/WEBSITE-DESIGN-REQUIREMENTS.md`, `docs/ui-audit.md`, `docs/ui-audit/ground-truth.md` (A.1, A.5, C, E), `docs/ui-audit/review-account.md`, `docs/ui-audit/review-shell-home-orders.md` §1.6–1.7, the owner decisions of 2026-10-17 in `docs/PLAN.md`, screenshots FE-MEM-03/-04/-15*/-16*/-17/-18, and `../renier-express` at `e160a3b` (mobile and backend source listed per section).

Other agents own: (A) the shell, account menu, inbox, route map, layout principles and public pages; (B) Home, Orders, booking and order detail. Where this document depends on them it says **Assumption for A** or **Contract with B**.

---

## 0. Corrections to the audit found while doing this work

These change decisions below, so they come first.

1. **Mobile does have profile photo upload for members.** `ground-truth.md` B and E say "No avatar upload for members". That is wrong. `mobile/lib/screens/member/member_profile_screen.dart:115` and `screens/common/account_settings_screens.dart:370` both render `EditableProfileAvatar` (`widgets/profile_avatar.dart`). Tapping the avatar opens a sheet with "Take a Photo" or "Choose from Gallery", uploads straight away (no preview step) to the `avatars` bucket, then `PATCH /me/profile {avatarPath}`, then a "Profile photo updated." snackbar. The owner decision (keep, redesign) stands. The feature is now parity, not website-only. The PLAN note and the `ui-audit.md` "Parity gaps" line should be corrected.
2. **Mobile saved-address forms have no map picker.** `saved_addresses_screen.dart:476-680` is a dialog with Label, a typed Address text field, name, contact and notes. New addresses are sent with `lat: 0, lng: 0` (`:664-665`). The map picker (`address_picker_screen.dart`) is used only by booking. The website keeps its map picker for saved addresses because a saved address with real coordinates is what booking needs (coverage check, `booking.service.ts:150-162`). This is a backend/mobile issue to record in PLAN for the owner, not something to copy.
3. **Mobile requires contact name and number on saved addresses.** `Validators.personName` and `Validators.philippineMobile` both return "… is required" on empty input (`validators.dart:139-170`), and the form uses them for both fields (`saved_addresses_screen.dart:582,606`). The website makes them optional (`src/lib/api/shipping.ts:32-33`). Follow mobile.
4. **The backend sets no maximum on the address label.** `AddressDto.label` is `@IsString()` only (`backend/src/modules/address/dto/address.dto.ts`). Mobile caps it at 40 with a formatter (`saved_addresses_screen.dart:483`). The website allows 100 (`shipping.ts:30`, `saved-addresses.tsx:435`). Follow mobile: 40.
5. **No email links to the website.** `backend/src/modules/mail/mail.service.ts` sends codes only (subjects at `:67,89,112`), no URLs. `/member/confirm-email` is linked only from the website's own notice (`src/features/profile/email-confirmation.tsx:23`) and tests. It can be redirected without breaking any email.
6. **Pending members on mobile can reach every account screen.** `mobile/lib/app.dart:57-67` lists `/account/edit-profile`, `/account/change-email`, `/account/change-password`, `/account/verify-email` and `/notification-preferences` as shared routes, checked before the pending gate (`:150-160`). Saved addresses are not reachable while pending. The website today blocks notification preferences for pending members (`src/app/(customer)/member/notification-preferences/page.tsx:4`, no `allowPending`). The structure below fixes this.
7. **Confirming an email change also confirms the email.** `account.service.ts:214-218` sets `emailVerifiedAt` when a change is confirmed. The confirmation reminder must disappear after a successful change.

---

## 1. Page structure decision

### Decision: one Profile page at `/member/profile` with three sections

| Section (anchor) | Holds | Primary per form |
| --- | --- | --- |
| Your details (`#details`) | Photo (avatar is the control), full name, mobile number | Save changes (details form); Save photo (photo preview only) |
| Sign-in and security (`#security`) | Email (current, change with code), password (change) | Send confirmation code / Confirm new email; Change password |
| Notifications (`#notifications`) | One preference table, browser alerts row when possible | none: switches save on change |

The email confirmation reminder sits above the sections, with its code field inline, only while the email is unconfirmed (`#confirm-email`).

**Why one page, not separate pages:**

- **What members come here to do** (review-account §3 table): change name or phone, change photo, change email, change password, confirm email, change a notification channel. Each is a single small form. None is long enough to need its own page, and the audit's problem with Profile was not that the forms are together, it was the overview clutter (stats, duplicate links, Refresh profile photo) and two always-open password forms (AC-H2, AC-H4).
- **Mobile's structure** is a hub with one row per job opening its own screen (`member_profile_screen.dart:297-329`). On a phone app each screen costs one tap and back. On a website, a hub of links that each open a two-field page adds a page load and a Back per job, and the owner asked for website layout, not mobile placement. Folding the hub rows into sections keeps the same set of jobs and the same order (details, email, password, notifications) with one page load.
- **Collapsed forms keep it short.** Email and password stay closed behind one button each, and only one can be open at a time. The default page is: avatar, two fields, Save, two rows with a button, the preference table. That fits about 1.5 phone screens instead of 2,178px.
- **Pending members** get the same page (mobile lets them reach all of these, correction 6). Only one guard rule is needed.
- **Keep the name "Profile" and the URL `/member/profile`.** Mobile calls this tab Profile, the copied Help text says "You can update your name and mobile number in Profile" (`src/lib/content/support-pages.ts:39`), and existing tests and the account menu use the URL. Renaming it would mean redirects and Help copy that no longer matches the app.
- **Saved addresses stay a separate page** (owner requirement: top navigation link). They are records, not settings.

**Rejected alternatives:**

- *Separate pages per job (mobile hub).* This adds a page per job and a hub page with nothing on it but links, which is the "half hub" problem AC-H2 describes.
- *One page with in-page section nav (anchor list) on desktop* (review-account §3 suggestion). The page is short once collapsed, and a left column of links reads as the sidebar the owner removed. Anchors still exist for redirects and the inbox link, but there is no visible index.
- *Notifications on their own page.* There would be a third entry point to keep alive and a page holding one table. The inbox "Preferences" link goes to the anchor instead.

### URL fates

| URL | Fate | Notes |
| --- | --- | --- |
| `/member/profile` | **Keep.** The Profile page. `requirePageSession("/member/profile", true)` (pending allowed, as today). | Hash anchors `#details`, `#security`, `#notifications`, `#confirm-email`. |
| `/member/notification-preferences` | **Redirect** (server, 307) to `/member/profile#notifications`. Allow pending. | Kept for old links, bookmarks, and the inbox link until A changes it. Tests in `preferences.spec.ts` and `controls.spec.ts` move to the new URL. |
| `/member/confirm-email` | **Redirect** to `/member/profile#confirm-email`. Allow pending. | No email links to it (correction 5). Home and Pending render the same inline reminder (§2.2), so nothing else needs this URL. If already confirmed, the anchor does not exist and the member lands at the top of Profile. |
| `/member/notifications` | Unchanged (A): redirect to Home with the inbox open. | |
| `/member/saved-addresses` | **Keep.** List. Tab in the query: `?type=pickup` (default) or `?type=recipients`. | Back and refresh keep the tab. |
| `/member/saved-addresses/new?type=pickup\|recipients` | **New.** Add form. | Type comes from the query, not a select. A missing or invalid `type` means pickup. |
| `/member/saved-addresses/[id]/edit` | **New.** Edit form. | An unknown id shows "This address no longer exists" with a link to the list. Not allowed while pending (mobile parity). |
| `/member` (pending) | **Keep.** Renders the pending page (§4). | |
| `/member/onboarding` | **Keep.** Delivery guide (§5). `?returnTo=` stays as today (`safeReturnTo`). | |

**Assumption for A (account menu and inbox):** the account menu links to Profile (`/member/profile`), then Help, then Sign out. It has no separate "Notification preferences" item. The inbox "Preferences" link points to `/member/profile#notifications`. The menu identity line shows the email (shell review SHELL-02). The bell is shown to pending members (§4). Pending members see no navigation links (the one-item nav is deleted, SH MEM-03 row). If A keeps a "Notification preferences" menu item, it must point to the anchor.

---

## 2. Profile page (`/member/profile`)

**The one job:** keep my sign-in details and contact preferences correct.

**Shown first:** the email confirmation reminder if unconfirmed, otherwise the member's photo, name and the details form.

### 2.1 Content blocks in order

1. **H1 "Profile"** and the sign-in email under it as plain text. For pending members a status line follows: "Awaiting approval. You can update your details while you wait." There is no "Verified member" badge for approved members (AC review row "Verified Member"; V15).
2. **Email confirmation reminder** (`#confirm-email`), only while `emailVerifiedAt` is null (§2.2).
3. **Your details** (`#details`): the avatar control (§2.3) on the left on desktop and on top on a phone, then the details form: Full name, Mobile number, **Save changes** (primary).
4. **Sign-in and security** (`#security`): two rows.
   - Email row: "Email" label, current email, button **Change email**. When open, it shows the change form (§2.4). When a change is waiting for its code (`pendingEmail` set), the row always shows the code step, whether or not it was just opened.
   - Password row: "Password", "Last changed" is not available from the backend so nothing extra is shown, and a button **Change password**. When open, it shows the password form (§2.5).
   - Only one of the two forms is open at a time. Opening one closes the other. If the other has typed input, it asks first: "Discard the email change you started?" with Discard and Keep editing.
5. **Notifications** (`#notifications`): the preference table (§2.6).

Removed from the page: the order statistics, "Member since", "Refresh profile photo", the Saved addresses and Notification preferences links, the name `h2`, and the native file input. See §2.9.

### 2.2 Email confirmation reminder (shared component)

One component, `EmailConfirmationReminder`, used on Profile, Home (B places it) and Pending (§4). It replaces `EmailConfirmationNotice` and the `/member/confirm-email` page.

- Heading: "Confirm your email".
- Instruction: "We sent a 6-digit code to {email}. Enter it to confirm this is your email." Not the mobile wording (`email_verification_banner.dart:56`), which says an unconfirmed email blocks password reset; the backend sends reset codes to any registered address (`auth.service.ts` `forgotPassword`), see PLAN.md findings.
- Inline form: "6-digit code" field (numeric, `autocomplete="one-time-code"`, `maxLength=6`, `emailCode` rule from `input-rules.ts`), **Confirm email** (primary), **Send another code** (text button, `POST /me/resend-verification`).
- The resend result shows the backend message (cooldown messages say how long is left; mobile shows them as-is, `verify_email_screen.dart:103-107`), or "A new code is on its way." when there is none.
- Success: the reminder is replaced by a status line "Email confirmed." that announces politely and is removed on the next navigation. Focus moves to the next heading on the page (owner rule: when success removes the control, focus a useful heading). The member stays on the same page (AC-H9, FE-MEM-17 "Go to Home" row).
- Errors: the backend message under the field (for example a wrong or expired code).
- **Compact variant on Home:** the heading, the why line, and a **Confirm email** button that expands the code field in place. There is no navigation.

### 2.3 Profile photo (avatar as the control)

Endpoint: `POST /api/profile-photo`, which uploads to `/upload/image` with the `avatars` bucket and then `PATCH /me/profile {avatarPath}`. This exists today.

States:

| State | What shows | Controls |
| --- | --- | --- |
| Idle | 96px avatar (photo or initials) with a small camera badge. Caption under it: "JPEG, PNG or WebP, up to 20 MB." | The avatar is one `<button>` named "Change profile photo". It opens the system file chooser (`accept="image/jpeg,image/png,image/webp"`, no `capture`, so phones offer camera or library as mobile does). |
| Preparing | The avatar shows a spinner overlay. "Preparing photo…" (status). | none |
| Preview | The avatar shows the new image. The caption becomes "New photo, not saved yet." | **Save photo** (primary for this form), **Cancel** (text button, restores the old avatar). The avatar button stays active to pick a different file. |
| Saving | Avatar dimmed. "Saving photo…" | none (both disabled) |
| Saved | The new avatar shows, and so does the account-menu avatar (session cache updated). "Profile photo updated." (status, clears after a few seconds) | back to Idle |
| Rejected file (type, size, cannot open) | The old avatar stays. The error shows under the avatar: "Choose a JPEG, PNG or WebP image up to 20 MB." / "This image could not be opened. Choose another photo." | Avatar button (choose again) |
| Upload refused (4xx with a member message) | The preview stays. The backend message shows under it. | **Save photo** (the member presses it again, nothing retries on its own), **Cancel** |
| **Result unknown** (network loss or 5xx after sending) | The preview stays. "We couldn't confirm the upload. Check whether your photo changed before trying again." | **Check photo** (refetches `GET /api/auth/session`). If `avatarPath` changed, the state becomes Saved. If not: "Your photo wasn't saved." and the state returns to Preview with Save enabled. While unknown, Save and the avatar button are disabled (never resend a write without checking). |

This is the only place the old "Refresh profile photo" behaviour survives, as **Check photo**, inside the unknown state (owner decision 2, AC-H1, D4).

**Why keep a preview step when mobile uploads straight away:** a website file chooser shows file names, not a camera viewfinder. The preview is the member's only check that they picked the right file before it replaces their photo for riders and admins. It costs one click. If the owner prefers mobile's upload-on-select, delete the Preview state and the Save photo button; nothing else changes.

Removing a photo: no endpoint or mobile control does this. Not offered.

### 2.4 Change email (two steps, collapsed)

Endpoints: `POST /me/change-email {newEmail, currentPassword}`, `POST /me/change-email/confirm {code}`, `DELETE /me/change-email`.

**Step 1 (no pending change)**, opened by **Change email**:
- "New email" (email rule; client check "Use a different email from your current one", mobile `account_settings_screens.dart:628-633`).
- "Password" with the hint "The password you sign in with, to confirm it's you." It is deliberately not called "Current password", so its accessible name differs from the password form (AC-H4). It has one show/hide toggle named "Show password".
- **Send confirmation code** (primary). **Cancel** (text button, closes the row).
- Note under the fields: "We'll email a 6-digit code to the new address. You keep signing in with {current email} until you confirm."

**Step 2 (`pendingEmail` set)**, open whenever pending, including after a reload:
- "Enter the 6-digit code we sent to **{pendingEmail}**. You keep signing in with {email} until you confirm." (keeps the good existing line).
- "6-digit code" field.
- **Confirm new email** (primary) (AC-H5).
- Help line: "Didn't get the code? Cancel this change and start again to get a new one." **Cancel email change** (text button, `DELETE`). The backend has no resend for email change (`account.controller.ts:52-80`), so starting again is the only way to get a new code. Cancelling returns to the closed row.
- Success: the row closes and shows the new email. "Email updated." (status). The H1 email line updates. The confirmation reminder disappears (correction 7).
- Errors: show the backend message (for example "That code was sent to a different address. Request a new one.", "Email is already registered", "Current password is incorrect"). A 503 from mail sending shows its message ("could not send") and the form stays filled.

### 2.5 Change password (collapsed)

Endpoint: `POST /me/change-password {currentPassword, newPassword}`. It rotates the session cookie and signs out other devices.

- "Current password", "New password", "Confirm new password", each with its own show/hide toggle named after its field ("Show current password", "Show new password", "Show confirmation").
- Under New password: the rule checklist (8+ characters, uppercase, lowercase, number, symbol) ticks as the member types. This replaces the mobile strength meter as the advisory part. The validator decides (`input-rules.ts` password rule, plus "must differ from current password").
- Note: "Changing your password signs you out on your other devices."
- **Change password** (primary). **Cancel** (text button).
- Success: the form closes. "Password changed. You're still signed in here."
- Unknown result: keep today's recovery (the form clears, then "Your password may have changed. Sign in again with the new password to check." with **Sign in again**), shown inside this row only.

### 2.6 Notifications (one compact table)

Endpoints: `GET` and `PATCH /me/notification-preferences` (body `{category: {channel: bool}}`, only the changed channel).

Above the table, once: "Choose how you hear about each kind of update. Changes save as you make them and apply wherever you're signed in."

| Updates | In-app | Push | (status column) |
| --- | --- | --- | --- |
| Booking updates. *Confirmations, reschedules and booking changes.* | switch | switch | |
| Delivery updates. *Status changes, pickups and proof of delivery.* | switch | switch | |
| Account and security. *Sign-in, profile and account alerts.* | switch | switch | |
| Promotions. *News, offers and announcements.* | switch | switch | |

Category names and descriptions come from mobile (`notification_preferences_screen.dart:180-206`). Column help (a short note under the header row): "In-app: under the bell. Push: alerts on your phone from the Renier Express app." Each switch's accessible name is "{Category}: In-app" or "{Category}: Push".

Behaviour:
- **Optimistic, one write per row:** a toggled switch flips at once and its row shows "Saving…" in the status column. That row's two switches are disabled until the response, and the other rows stay usable. Each PATCH carries only its category and channel, so parallel rows cannot overwrite each other.
- Success: the row status shows "Saved" and fades after about 2 seconds. Nothing appears at the top of the page (AC-H15).
- Failure: the switch reverts and the row status shows the **backend message** (AC-H11). For a network loss with no message it shows "Couldn't save. Try again." The member flips it again. Nothing retries on its own.
- Load error: in place of the table, the backend message and a **Try again** button (mobile "Unable to load preferences" + Retry, `:144-155`).
- Loading: a skeleton of 4 rows. There is no Refresh button (AC review "Refresh preferences" row; D6).

**Browser alerts row** (this browser's push): rendered as a fifth row under the table **only when** push is enabled for the website (`RENIER_API_PUSH_V1`, off per PLAN), the browser supports it, and permission is not `denied`. Content: "Alerts in this browser", a switch, and the status column. Otherwise nothing is rendered: no card, no "unavailable" text (AC-H13, FE-MEM-18 "This browser" row). Push stays off today, so members currently never see this row.

The global `inApp`/`push` flags that `GET` returns are not shown (mobile doesn't show them, and the PATCH DTO does not accept them).

### 2.7 Controls (Profile page, main region)

| # | Control | Form | Primary? | Shown when |
| --- | --- | --- | --- | --- |
| 1 | Change profile photo (avatar button) | photo | | always |
| 2 | Save photo | photo | **primary** | preview |
| 3 | Cancel (photo) | photo | | preview |
| 4 | Check photo | photo | | unknown result only |
| 5 | Full name | details | | always |
| 6 | Mobile number | details | | always |
| 7 | Save changes | details | **primary** | always |
| 8 | Check if it was saved | details | | unknown result only |
| 9 | Change email | security | | closed, no pending change |
| 10–13 | New email, Password, Show password, Send confirmation code (**primary**), Cancel | email step 1 | **primary** = Send confirmation code | open |
| 14–16 | 6-digit code, Confirm new email (**primary**), Cancel email change | email step 2 | **primary** = Confirm new email | pending change |
| 17 | Change password | security | | closed |
| 18–24 | Current/New/Confirm password, 3 show toggles, Change password (**primary**), Cancel | password | **primary** = Change password | open |
| 25–32 | 8 preference switches | notifications | none (autosave) | loaded |
| 33 | Try again (preferences load) | notifications | | load error |
| 34 | Alerts in this browser (switch) | notifications | | push possible |
| 35–37 | 6-digit code, Confirm email (**primary**), Send another code | confirmation reminder | **primary** = Confirm email | unconfirmed |

**Default state count (approved, confirmed email, push off):** 1 avatar + 2 fields + Save changes + Change email + Change password + 8 switches = **14**, for what is today three pages: Profile 22 + Notification preferences 10 (excluding Inbox) + Confirm email 3 = 35. Profile's own part (everything except notifications) goes from **22 to 6**.

### 2.8 States (page level)

- **Loading:** the page renders from the server session (`/me`), so details and security fill at once. Only the preference table loads on the client (skeleton).
- **Pending member:** same page. The status line under the H1 says the account is awaiting approval, and every section works (correction 6).
- **Long content:** long names and emails wrap (`overflow-wrap: anywhere`) and never truncate the email. Long backend error messages wrap inside their row.
- **Offline:** write buttons are disabled with the shell's offline notice (A). Switches are disabled.
- **Session lost during a write:** today's behaviour, a 401 leads to sign-in with `returnTo=/member/profile`.

### 2.9 Wireframes

Desktop (≥ 1024px). Content column max about 880px, left aligned with the page heading, so the forms don't stretch.

```
┌───────────────────────────────────────────────────────────────────────────┐
│ [logo]  Home  Orders  Saved addresses                     🔔   (TM) ▾       │
├───────────────────────────────────────────────────────────────────────────┤
│ Profile                                                                    │
│ member@example.com                                                         │
│                                                                            │
│ ┌ Confirm your email ────────────────────────────────────────────────────┐ │  (only if unconfirmed)
│ │ Until member@example.com is confirmed, you can't reset your own        │ │
│ │ password if you forget it.                                             │ │
│ │ 6-digit code [______]  [Confirm email]   Send another code             │ │
│ └────────────────────────────────────────────────────────────────────────┘ │
│                                                                            │
│ Your details                                                               │
│  ┌──────┐   Full name        [Test Member                    ]             │
│  │  TM ◉│   Mobile number    [09123456789                    ]             │
│  └──────┘                    [Save changes]                                │
│  JPEG, PNG or WebP,                                                        │
│  up to 20 MB.                                                              │
│ ────────────────────────────────────────────────────────────────────────── │
│ Sign-in and security                                                       │
│  Email      member@example.com                         [Change email]      │
│  Password                                              [Change password]   │
│ ────────────────────────────────────────────────────────────────────────── │
│ Notifications                                                              │
│ Choose how you hear about each kind of update. Changes save as you make   │
│ them and apply wherever you're signed in.                                  │
│  Updates                                   In-app   Push                   │
│  Booking updates                            [●]     [●]                    │
│   Confirmations, reschedules and changes                                   │
│  Delivery updates                           [●]     [●]    Saving…         │
│  Account and security                       [●]     [○]                    │
│  Promotions                                 [○]     [○]    Saved           │
│  In-app: under the bell. Push: alerts on your phone from the app.          │
└───────────────────────────────────────────────────────────────────────────┘
```

Email row open, pending code step:

```
│  Email      member@example.com                                             │
│   Enter the 6-digit code we sent to new@example.com. You keep signing in   │
│   with member@example.com until you confirm.                               │
│   6-digit code [______]   [Confirm new email]                              │
│   Didn't get the code? Cancel this change and start again. Cancel email change │
```

Photo preview state (replaces the avatar block):

```
│  ┌──────┐  New photo, not saved yet.                                       │
│  │ img  │  [Save photo]  Cancel                                            │
│  └──────┘                                                                  │
```

Phone (375px). One column, 16px gutters, top nav stays at the top (A).

```
┌─────────────────────────────┐
│ [logo]          🔔  (TM)▾    │
│ Home  Orders  Saved addr.   │
├─────────────────────────────┤
│ Profile                     │
│ member@example.com          │
│ ┌ Confirm your email ─────┐ │
│ │ Until … is confirmed,   │ │
│ │ you can't reset your    │ │
│ │ own password.           │ │
│ │ [______]                │ │
│ │ [Confirm email]         │ │
│ │ Send another code       │ │
│ └─────────────────────────┘ │
│ Your details                │
│        ┌──────┐             │
│        │ TM ◉ │             │
│        └──────┘             │
│  JPEG, PNG or WebP, 20 MB   │
│ Full name                   │
│ [Test Member             ]  │
│ Mobile number               │
│ [09123456789             ]  │
│ [Save changes]              │
│ ─────────────────────────── │
│ Sign-in and security        │
│ Email                       │
│ member@example.com          │
│ [Change email]              │
│ Password                    │
│ [Change password]           │
│ ─────────────────────────── │
│ Notifications               │
│ Changes save as you make…   │
│            In-app  Push     │
│ Booking      [●]   [●]      │
│ Delivery     [●]   [●]      │
│  Saving…                    │
│ Account      [●]   [○]      │
│ Promotions   [○]   [○]      │
└─────────────────────────────┘
```

On a phone, the row status moves under the row label so the two switch columns stay aligned. Descriptions under category names stay visible (one line, wrapping).

### 2.10 Removed or changed (Profile, confirm email, preferences)

Every row of review-account.md §1 for FE-MEM-16, -16-email-code, -17 and -18:

| Audit row / finding | Verdict | What this structure does |
| --- | --- | --- |
| Profile H1 + email line | keep | Kept. |
| Verified Member badge (AC row, V15) | keep, rewrite | Deleted for approved members. Pending members get a plain status line. |
| Test Member h2 | merge | Deleted. The name lives in the Full name field and the account menu. |
| Member since | delete | Deleted. Mobile shows it (`member_profile_screen.dart:172`), but it is information with no job, and parity of features does not require it. |
| Refresh profile photo (AC-H1, D4) | delete | Deleted. Survives only as **Check photo** in the upload's unknown-result state. |
| Native file input (V2) | rewrite | The avatar is the button, with a preview step. |
| "The photo is resized before upload." | rewrite | Removed from the hint. |
| Save photo / Cancel photo change | keep | Kept, shown only in Preview. "Cancel photo change" becomes "Cancel". |
| Total / Ongoing / Delivered / Cancelled order links (AC-H16, V5, D13) | delete | Deleted. Mobile shows 3 plain numbers. Rejecting parity here: the counts repeat Home's ongoing group and the Orders filters, cost a bookings request per visit, and are not a task. See open question 2 (the requirements doc mentions Profile counts). |
| Saved addresses link (D2) | delete | Deleted. It is in the top nav. |
| Notification preferences link (D2, SH-H9) | merge | Deleted. Preferences are a section of this page. |
| Full name, Mobile number, Save changes | keep | Kept as the only always-open form. Save changes is its primary. |
| New email, Current password (email), Show current password (email) (AC-H4) | keep, rename | Field renamed "Password" with a hint; toggle "Show password"; form collapsed. |
| Send code | rewrite | "Send confirmation code", primary of its form (AC-H5). |
| Current/New/Confirm password + toggles (AC-H4) | keep | Collapsed behind Change password, only one security form open, distinct toggle names. |
| Update password | keep | Renamed "Change password", primary of its form (AC-H5). |
| Check saved details / Sign in again | keep | Kept inside the affected form's unknown-result state; copy "Check if it was saved". |
| 6-digit code (email change) `maxLength=7` | keep | `maxLength=6`, numeric, one-time-code autocomplete. |
| Confirm new email (secondary) (AC-H5) | rewrite | Primary. |
| Use a different email | rewrite | "Cancel email change" text button with the help line saying it is how to get a new code. |
| Order stats 0/0/0/0 in pending email state | delete | Deleted with the stats. |
| FE-MEM-17 code field, Confirm email, Send another code | keep | Moved inline into the reminder (AC-H9). |
| FE-MEM-17 Go to Home after success | rewrite | No navigation; stays on the page, focus moves to the next heading. |
| FE-MEM-17 missing "why this matters" (AC-H10) | add | Mobile's sentence about password reset. |
| Confirm-email notice only on Profile; instruction without a field (AC-H9) | rewrite | Same component inline on Profile, Home and Pending. |
| FE-MEM-18 Inbox link (AC-H14, D21) | delete | Deleted. |
| Intro paragraph | rewrite | One sentence that also states autosave once. |
| "This browser" card (AC-H13) | rewrite | A row shown only when push is possible; otherwise nothing. |
| 8 checkboxes in 4 cards (V14) | keep, restructure | One table, switches. |
| Refresh preferences (D6) | delete | Deleted; Try again only in the load error. |
| Generic failure message (AC-H11) | rewrite | Backend message per row. |
| Whole fieldset disabled, notice far from the box (AC-H15) | rewrite | Per-row saving state. |
| AC-H2 (22 controls, 2,178px) | | 6 profile controls by default; email and password collapsed. |
| AC-H5 button hierarchy | | One primary per form (table in §2.7). |
| V1, V3, V4 (overview card, orphaned grid, mixed button widths) | | No overview card, single column, buttons sized to their label (B/A's component spec decides the width rule). |
| Copy "Your saved details match the change…" | rewrite | "Your change was saved." |

---

## 3. Saved addresses

Sources: mobile `saved_addresses_screen.dart`, `address_picker_screen.dart`, `backend_repository.dart:1536-1640`; backend `address.controller.ts`, `address.dto.ts`, `address.service.ts`; website `src/features/addresses/*`, `src/lib/api/shipping.ts`, `src/lib/api/input-rules.ts`.

Endpoints: `GET /addresses`, `POST /addresses`, `PATCH /addresses/:id`, `DELETE /addresses/:id`, `GET /settings` (coverage). `isDefault` is always sent as `false` (owner decision 3; mobile `backend_repository.dart:1628`). On edit, `addressType` is sent unchanged from the record.

### 3.1 List: `/member/saved-addresses?type=pickup|recipients`

**The one job:** find, add, change or remove a place I book with.

**Shown first:** the tab bar and the first address cards of the current tab.

Blocks:
1. **H1 "Saved addresses"**.
2. **Tabs**: "Pickup addresses" and "Recipients", each with a count from the loaded list: "Pickup addresses (3)". These are links that change `?type=` (`aria-current="page"` on the active one), styled as a compact segmented control, not 52px buttons and not inside `<nav>` (V7). Mobile uses the same two tabs, and its wording "Pickup Locations" becomes "Pickup addresses" to match the page name.
3. **Tab header row**: on the right, **Add pickup address** or **Add recipient** (primary, a link to `/new?type=…`), as mobile's + per tab.
4. **Cards** in backend order (mobile order). Each card has:
   - Label (h2 inside the tab panel).
   - Formatted address.
   - Contact line: "{personName} · {contactNumber}" (the name is omitted when it equals the label, as on mobile `:336-340`).
   - Notes, muted, if any.
   - Actions: **Edit** (link to `/[id]/edit`) and **Delete** (text button in the destructive colour).
   - Desktop shows 2 cards per row from 1024px; phone shows 1.
5. Nothing else. No search, no Default badge.

Delete (inline confirmation, no modal):
- **Delete** turns the card's action row into: "Delete {label}?" with **Delete** (destructive) and **Keep** (text button). Focus moves to **Keep** (the safe default, as the audit's dialog row asked).
- Confirm sends `DELETE`. The card is removed and a status line at the top of the tab announces "{label} deleted." Focus moves to the tab heading row (the Add button), because the initiating control is gone (owner focus rule).
- Escape or Keep restores the actions and returns focus to Delete. Losing focus does not cancel the pending confirmation (owner rule).
- Failure with a known error: the backend message shows in the card and the card stays. Unknown result: "We couldn't confirm the delete." with **Check if it was deleted** (refetches the list).
- Why not mobile's one-tap delete: there is no undo endpoint, and a misclick on a desktop list loses a recipient's name, number and notes. Why not the modal: the audit's dialog asked the same question twice, and an inline step keeps context. Open question 4 asks the owner whether to drop the confirmation.

States:
- **Loading:** 3 skeleton cards under the tabs.
- **Empty tab:** "No pickup addresses yet." / "No recipients yet." and the same Add button inside the empty card. The header Add button is hidden in this state, so there is one Add.
- **Load error:** the backend message and **Try again** (mobile "Retry").
- **Long content:** addresses up to 250 characters wrap. Labels up to 40 characters wrap. Notes up to 300 characters are clamped to 3 lines with "Show more".
- **Pending member:** redirected to `/member` (mobile parity, correction 6). Unchanged from today.
- **Deep link to `?type=recipients`:** works, because the tab is in the URL.

Desktop:

```
┌───────────────────────────────────────────────────────────────────────────┐
│ [logo]  Home  Orders  Saved addresses                     🔔   (TM) ▾       │
├───────────────────────────────────────────────────────────────────────────┤
│ Saved addresses                                                            │
│ ┌──────────────────────┬────────────────┐                                  │
│ │ Pickup addresses (3) │ Recipients (5) │              [+ Add pickup address]│
│ └──────────────────────┴────────────────┘                                  │
│ ┌ Home ─────────────────────────────┐ ┌ Office ───────────────────────────┐│
│ │ 24 Rizal St., Brgy. Mojon,        │ │ 5F Tower One, Ayala Ave, Makati   ││
│ │ Malolos, Bulacan                  │ │ Juan Dela Cruz · 09171234567      ││
│ │ Juan Dela Cruz · 09171234567      │ │                                   ││
│ │ Green gate, ring twice            │ │                                   ││
│ │ Edit   Delete                     │ │ Delete Office?  [Delete]  Keep    ││
│ └───────────────────────────────────┘ └───────────────────────────────────┘│
└───────────────────────────────────────────────────────────────────────────┘
```

Phone:

```
┌─────────────────────────────┐
│ Saved addresses             │
│ [Pickup (3)][Recipients (5)]│
│ [+ Add pickup address]      │
│ ┌ Home ───────────────────┐ │
│ │ 24 Rizal St., Brgy.     │ │
│ │ Mojon, Malolos, Bulacan │ │
│ │ Juan Dela Cruz ·        │ │
│ │ 09171234567             │ │
│ │ Edit   Delete           │ │
│ └─────────────────────────┘ │
│ ┌ Office ─────────────────┐ │
│ │ …                       │ │
└─────────────────────────────┘
```

On a phone the tab labels shorten to "Pickup (3)" and "Recipients (5)", and the Add button sits full width under the tabs.

### 3.2 Add and edit: `/member/saved-addresses/new?type=…`, `/member/saved-addresses/[id]/edit`

**The one job:** save a place with the details booking will fill in.

**Shown first:** the heading, which says which list it goes to ("Add pickup address", "Add recipient", "Edit Home"), and the Label field.

Blocks and fields, in order (mobile order, `saved_addresses_screen.dart:530-635`):

| Field | Rule (from `src/lib/api/input-rules.ts`) | Required | Label (pickup / recipient) | Hint |
| --- | --- | --- | --- | --- |
| Label | trimmed, 1–**40** characters. Add `LIMITS.label = 40` to `input-rules.ts`, citing mobile `saved_addresses_screen.dart:483` and noting that the backend has no limit (correction 4). Replace `text(100)` in `shipping.ts:30`. | yes | Label | "Home, Office, Mum's place" |
| Address | `AddressField` (§3.3). The selected place must have coordinates; `formattedAddress` must pass `addressText` (5–250). | yes | Address / Address | "Choose the place on the map" |
| Name | `personName` (2–100, name pattern) | **yes** (mobile parity, correction 3) | Your name / Recipient name | "Juan Dela Cruz" |
| Mobile number | `philippineMobile` (`09XXXXXXXXX`) | **yes** | Your mobile number / Recipient mobile number | "09171234567" |
| Notes | `notes` (≤ 300). Fix the textarea `maxLength=2000` (`saved-addresses.tsx:466`) to 300. | no, labelled "Notes (optional)" | Notes (optional) | "Gate code, landmarks" |

For new pickup addresses, Name and Mobile number are prefilled from the member's profile, as booking prefills the sender (mobile `create_booking_screen.dart`). Recipients start empty.

Actions: **Save address** (primary). **Cancel** (text link back to the list on the same tab). On edit, the heading row has no Delete; delete lives on the list (one place).

**Save is never disabled for validation** (AC-H6). It is disabled only while saving or in an unknown result. Pressing Save with problems:
- each invalid field shows its own message under it, from `input-rules.ts` (AC-H12);
- a short error summary at the top says "Fix 2 fields to save this address." with links to the fields, and receives focus;
- a missing address reads "Choose the address on the map." under the Address field.

This answers "why is Save disabled": it isn't, and the reason appears where the problem is.

Validation timing: on blur per field after the first edit, and all at once on Save (mobile uses `onUserInteraction`).

States:
- **Saving:** "Saving…" on the button, the fieldset disabled.
- **Saved:** return to the list on the same tab. The status line says "{label} saved." and the saved card is scrolled into view.
- **Known error:** the backend message in the summary. Fields keep their values.
- **Unknown result:** "We couldn't confirm whether the address was saved." with **Check if it was saved** (today's `address-recovery.ts` matching) and **Back to addresses**. No resend.
- **Edit of an address saved without a name or number** (made by the website before this change, or other data): the form opens with those fields empty and marked required, and the summary says "Add a name and mobile number so this address can fill in a booking." See open question 3.
- **Edit of a mobile-made address with `lat/lng = 0`** (correction 2): the Address field shows the text with the warning "This address isn't on the map yet. Choose it on the map before saving." Save requires a real point.
- **Unknown id:** "This address no longer exists." with a link to Saved addresses.
- **Leaving with changes:** the browser's leave-page prompt (`beforeunload`) when the form is dirty. In-app links ask "Discard changes to this address?".

Desktop (form column max about 640px, left aligned under the heading):

```
┌───────────────────────────────────────────────────────────────────────────┐
│ Saved addresses › Add recipient                                            │
│ Add recipient                                                              │
│ ┌ Fix 2 fields to save this address. ─────────┐   (only after a failed Save)│
│ │ · Address  · Recipient mobile number        │                            │
│ └─────────────────────────────────────────────┘                            │
│ Label                                                                      │
│ [Mum's place                     ]  Home, Office, Mum's place              │
│ Address                                                                    │
│ ┌──────────────────────────────────────────────┐                           │
│ │ No address chosen          [Choose on map]   │                           │
│ └──────────────────────────────────────────────┘                           │
│ ! Choose the address on the map.                                           │
│ Recipient name                Recipient mobile number                      │
│ [Maria Santos          ]      [0928123           ]                         │
│                               ! Enter an 11-digit mobile number starting   │
│                                 with 09.                                   │
│ Notes (optional)                                                           │
│ [Gate code, landmarks                                     ]                │
│                                                                            │
│ [Save address]   Cancel                                                    │
└───────────────────────────────────────────────────────────────────────────┘
```

The breadcrumb line "Saved addresses › Add recipient" is the back path, a link to the list on the right tab. It is not a duplicate of the nav because it keeps the tab.

Phone: the same order in one column; the name and number stack; Save is full width with Cancel under it.

### 3.3 Shared address control (contract with B)

Two components in `src/components/address/` (shared, used by Saved addresses and by B's booking form):

**`AddressField`** is the form field.
- Props: `id`, `label`, `kind` (`"pickup" | "delivery"`, sets the picker title), `value: LocationSelection | null`, `onChange`, `error?: string`, `required`, `disabled`.
- Empty: a bordered field row reading "No address chosen" with **Choose on map** (secondary).
- Filled: the formatted address text with **Change** (text button). No coordinates and no place id are shown (D7–D8 spirit; members don't see internals).
- Error: the message under the row, linked with `aria-describedby`; the row border uses the error token.
- It is **one** control per address. B's saved-address chooser (pick from saved) is a separate, B-owned control that fills `value` and the contact fields. It is not part of `AddressField`, so the booking form shows one address control per leg (audit "two address controls per leg").
- No nested card: the field row is an input-styled box, not a card inside a card (V12).

**`LocationPickerDialog`** is the map picker (a modal `<dialog>`; full screen below 768px).
- Title: "Choose pickup address" / "Choose delivery address" / "Choose address on the map" (saved addresses use the kind of the tab: pickup → pickup, recipient → delivery).
- Contents in order:
  1. Search box ("Search for an address", Google Places autocomplete).
  2. Map with a **fixed centre pin**. The member pans the map, or clicks or taps a point to move the map there; the pin always marks the centre. This is mobile's model ("Move the map to place the pin exactly where you want it.", `address_picker_screen.dart:393`). Because the pin is the centre, **"Use center of map" is deleted** (D7); mobile has no such button.
  3. **Use my current location** (text button with icon, mobile "Use GPS"). Permission denied shows "Location access is off. Search or move the map instead."
  4. Selected place readout: "Finding this address…" while reverse-geocoding, then the address text. An unnamed point shows mobile's line: "Search for the address or move the pin so we can name this spot." No coordinates (the mobile readout shows them, but it's an internal; rejected).
  5. Coverage: when the point is outside every coverage area from `GET /settings`, the readout shows "We don't deliver here yet. Choose a place inside the delivery area." and the primary is disabled, with that text as its description.
- Footer: **Cancel** (secondary) and **Use this address** (the single primary). There is no × button; Escape and Cancel close. The form behind the dialog is inert, so its own Save and Cancel are not reachable while it is open. That removes the "two Cancel, two primary" problem (review-account §1 picker row) by structure, not by hiding.
- Errors inside the dialog only: the map didn't load → "The map couldn't load." with **Try again**; coverage didn't load → "We couldn't check the delivery area." with **Try again**; search unavailable → "Address search is unavailable. Move the map instead." Each retry button exists only in its error state.
- Focus: on open, the search box; on close, back to the button that opened it.

Desktop dialog (about 720 × 640):

```
┌ Choose delivery address ───────────────────────────────┐
│ [Search for an address                             🔍] │
│ ┌────────────────────────────────────────────────────┐ │
│ │                                                    │ │
│ │                        📍                          │ │
│ │                                                    │ │
│ └────────────────────────────────────────────────────┘ │
│ ◎ Use my current location                              │
│ 📍 24 Rizal St., Brgy. Mojon, Malolos, Bulacan         │
│                                [Cancel] [Use this address]│
└────────────────────────────────────────────────────────┘
```

Phone: full-screen sheet; the search box at the top, the map filling the middle, the readout and footer sticky at the bottom.

### 3.4 Removed or changed (saved addresses)

| Audit row / finding | Verdict | What this structure does |
| --- | --- | --- |
| Add address (component state, no URL) (AC-H3) | rewrite | `/new?type=…` link. |
| Pickup / Recipients toggles (V7, `<nav>`) | rewrite | Link tabs with counts, in the URL, compact. |
| Recipients vs Recipient wording | rewrite | "Recipients" tab, "Add recipient", "Recipient name". "Pickup addresses" tab, "Add pickup address". |
| Search saved addresses (V8) | rewrite → **delete** | Deleted. Mobile has none, and the brief limits features to mobile parity. Open question 5. |
| Address card heading | keep | Kept (h2 in the panel; no `.page-heading`, V9). |
| Default badge, "Mark as a default address" (AC-H8) | delete | Deleted; `isDefault: false` always (owner decision 3). Booking's "(default)" suffix is B's to remove. |
| Address / contact / notes lines (V9, V10) | keep | Kept, tighter; notes clamped. |
| Edit, Delete text buttons (V10) | keep, restyle | Edit is a link; Delete uses the destructive colour. |
| Refresh addresses (error only) | keep | Renamed "Try again", error state only. |
| Missing "Book from this address" (AC-H18) | consider add → **rejected** | Not in mobile; the brief excludes additions beyond parity. Booking's saved chooser covers the job. |
| Label `maxLength=100` | keep, fix | 40 (correction 4). |
| Address type select (AC-H7, V6, AC-H17) | delete | Deleted; the type comes from the URL on add and from the record on edit. |
| Choose / Change location in a nested box (V12) | keep | `AddressField`, no card in card. |
| Picker: Use center of map, Use my current location, Confirm location, Cancel, Retry map, Retry coverage | rewrite | Centre pin (no "Use center"), one Cancel, one primary "Use this address", retries only in errors. |
| Contact name / Mobile number (generic labels, optional) | keep | Labels by tab as on mobile; required (correction 3). |
| Address notes (not marked optional) | keep | "Notes (optional)", ≤ 300. |
| Save address disabled with no reason (AC-H6) | keep, rewrite state | Never disabled for validation; per-field errors and a summary. |
| One generic validation message (AC-H12) | rewrite | Per-field messages from `input-rules.ts`. |
| Cancel / Return to addresses | keep | "Cancel" link; "Back to addresses" in the unknown state. |
| Check saved result | keep, rewrite copy | "Check if it was saved". |
| Delete dialog: Cancel, Delete address, Check saved result; question asked twice; same red as primary (V10, V11) | keep → **changed** | An inline confirmation in the card ("Delete {label}?" + Delete + Keep), destructive style, focus on Keep. Recovery "Check if it was deleted". Mobile has no confirmation; see open question 4. |
| "No saved pickup addresses." dead end | rewrite | The empty state has the Add button. |
| V13 (left-aligned narrow card with an empty right side) | | The form column sits under the heading with no card wrapper; the empty right side is intended reading width. A's layout principles may place a short help column there; nothing is required. |

---

## 4. Pending approval (`/member` while `registrationStatus = pending`)

Sources: mobile `screens/auth/pending_approval_screen.dart:47-147`, `widgets/email_verification_banner.dart`; website `src/features/auth/pending-approval.tsx`; Help copy `src/lib/content/support-pages.ts:39` ("typically takes 1–2 business days … You can update your name and mobile number in Profile while you wait").

**The one job:** know that my registration is being reviewed, how long it takes, and that I'll be told.

**Shown first:** the status heading and the timeline sentence.

Blocks:
1. **Status panel** (amber, mobile tint): H1 "Your account is awaiting approval". Body: "Approval usually takes 1–2 business days. This page updates by itself, and you'll get a notification under the bell when it's done." (The timeline comes from Help; the "stay signed in" idea comes from mobile.)
2. **Email confirmation reminder** (§2.2), only if unconfirmed. Mobile puts it here on purpose, because a new member holds a live code (`pending_approval_screen.dart:96-99`).
3. **What happens next** (mobile's 3 steps, `:105-121`), as a numbered list:
   1. Profile review: "An admin checks your registration details."
   2. Community verification: "Your DCPH membership details are matched."
   3. Approval notice: "You'll be notified here. Your profile and notification settings stay available while you wait."
4. **Registered account** (`:126-147`): Email {email}; Status "Awaiting admin approval".
5. **Link:** "Update your details on the Profile page" → `/member/profile`. It is the one task the member can do now; mobile says so in step 3. The account menu also reaches it, but on this page it is the next step, not navigation.

Behaviour:
- **Automatic status check**, as mobile polls every 15 s (`:31-35`): the page polls `GET /api/auth/session` every 15 s while visible, and once on focus. The website reads `registrationStatus` from `/me`, which is more direct than mobile's notification-title matching and uses an existing route. Approved → `router.refresh()`, so `/member` sends the member to the delivery guide. Rejected → `/account-status/rejected`. Polling stops when the tab is hidden.
- **Error:** after 3 failed checks in a row, a quiet line under the status panel: "We couldn't check your status. We'll keep trying." with **Check now**. Check now exists only in this state. The manual "Check status" button is deleted (D29).
- **Assumption for A:** the bell is visible for pending members (the inbox endpoints are open to any signed-in member, ground-truth A.1 #35), and `customer-policy` allows the notification routes for pending sessions. The one-item nav is removed; the logo goes to `/member`.

States: loading (server-rendered, so none); long email wraps; unconfirmed email shows the reminder; the status changed in another tab is picked up by the next poll.

Controls: Profile page link, the reminder's 3 controls (when unconfirmed), Check now (error only). **Primary:** Confirm email when the reminder shows; otherwise none. Waiting needs no button.

Desktop:

```
┌───────────────────────────────────────────────────────────────────────────┐
│ [logo]                                                    🔔   (TM) ▾       │
├───────────────────────────────────────────────────────────────────────────┤
│ ┌───────────────────────────────────────────────────────────────────────┐ │
│ │ ◷ Your account is awaiting approval                                   │ │
│ │ Approval usually takes 1–2 business days. This page updates by        │ │
│ │ itself, and you'll get a notification under the bell when it's done.  │ │
│ └───────────────────────────────────────────────────────────────────────┘ │
│ ┌ Confirm your email ───────────────────────────────────────────────────┐ │
│ │ We sent a 6-digit code to you@example.com. Enter it to confirm it.    │ │
│ │ 6-digit code [______]  [Confirm email]   Send another code            │ │
│ └───────────────────────────────────────────────────────────────────────┘ │
│ What happens next                     │ Registered account                │
│ ① Profile review                      │ Email   you@example.com          │
│   An admin checks your details.       │ Status  Awaiting admin approval  │
│ ② Community verification              │                                   │
│   Your DCPH membership is matched.    │ Update your details on the        │
│ ③ Approval notice                     │ Profile page →                    │
│   You'll be notified here…            │                                   │
└───────────────────────────────────────────────────────────────────────────┘
```

Phone: the same blocks in one column; "Registered account" follows "What happens next".

### 4.1 Removed or changed (pending)

| Audit row / finding | Verdict | What this structure does |
| --- | --- | --- |
| MEM-03 Home (only nav item), dead `/member/profile` filter (D23) | delete | Deleted (A implements). |
| MEM-03 Help, Account | keep | Kept (A). |
| MEM-03 Check status (D29) | keep → **changed** | Replaced by automatic polling; "Check now" only after repeated failures. The audit kept it because it was the only action; polling removes the need. |
| MEM-03 bell hidden | rewrite | Shown (A). |
| SH-H15 (one sentence, no timeline, no steps, no email) | | Timeline, 3 steps, registered email, Profile link, bell. |
| "Pending verification" badge repeats the H1 | | No badge; the H1 states the status. |
| Copy "Registration submitted" / "Booking access will open after approval" | rewrite | As suggested in review-shell §5 (H1 and timeline line). |

---

## 5. Delivery guide (`/member/onboarding`), shown once after approval

Sources: mobile `member_onboarding_screen.dart` (pages, Skip, Next, "Book a Delivery", "Explore first", `:30-57,165-360,515-531`), `providers/session_provider.dart:89-129`; website `src/features/auth/member-onboarding.tsx`, `src/app/(customer)/member/page.tsx:15-17`.

**The one job:** know how booking and tracking work, then start, or skip it.

**Shown first:** "You're verified, {first name}." and the two actions. The actions sit at the top on a phone so skipping doesn't need a scroll.

Blocks:
1. **H1** "You're verified, {first name}." Body: "Your DCPH membership is confirmed. You can now book deliveries." (Mobile's "collectible deliveries" is dropped as unclear.)
2. **Actions:** **Book a delivery** (primary) and **Go to Home** (secondary). Both record completion (`POST /me/onboarding/complete`) and then navigate. Go to Home is mobile's Skip and "Explore first" in one: on a single web page they do the same thing, so there is one control, not two (review-shell §1.10 "three exits"). When `returnTo` is a known page other than `/member`, the secondary is labelled with it ("Continue to Orders"), never "Continue to your page" (MEM-04 row).
3. **Booking in 3 steps** (mobile page 2), a numbered list:
   1. Your details: "Enter the pickup address and the recipient's name, mobile number and address. Your name and number come from your profile."
   2. Pick a date: "Choose a pickup and delivery date, and a morning, afternoon or evening window." (Mobile's "Flat ₱100 per booking" is dropped: the fee comes from `GET /settings` and same-day uses another figure, audit "For the backend owner".)
   3. Confirm: "Review the total and submit. You can then follow the order on the Orders page."
4. **Good to know** (mobile page 3), as a plain text list with a bold lead-in per row and no icons (owner cliché rules: no icon-box lists):
   - Saved addresses: "Save pickup and delivery places on the Saved addresses page and pick them when you book."
   - Same-day pickup: "Need it today? Choose same-day pickup when you book. A nearby rider has 10 minutes to accept." **Only when same-day is enabled** (`RENIER_API_INTRADAY_V1`; Phase 5 BLOCKED).
   - Delivery window: "Your date and time window set when to expect the delivery. Every status change is logged on the order."
   - Live map: "When your order is out for delivery, its page shows the rider on a map."
   - Updates: "Updates about your orders appear under the bell at the top right." (copy from review-shell §5)
   - Mobile's "Batch deliveries" row is dropped: it has no member action.
5. On desktop the two action buttons repeat at the end of the content? **No.** They appear once, at the top. The page is about 1 desktop screen and 2 phone screens.

States:
- **Saving:** both buttons disabled; the pressed one reads "Saving…".
- **Failure** (SH-H14): the action row is replaced by an alert: "We couldn't save that you've seen this guide." with **Try again** (primary; repeats the POST and then goes to the destination the member chose) and **Continue without saving** (a text link to that destination; `/member?onboarding=later` for Home, as today). The original two buttons are hidden in this state, so there are two exits, not three.
- **Already completed** (opened from a link later): the same page with the same buttons; no POST is sent (today's guard `onboardingCompletedAt == null`).
- **Focus:** the H1 receives focus on load with the brand focus style, not the browser's default rectangle (SH-H19; A's focus token).

**Forcing (parity note):** mobile forces the guide on every member route until done (`app.dart:174-182`). The website forces it at `/member`, which is where every sign-in lands. That covers the "after approval" moment without a website-only cookie or storage flag. Decision: keep the `/member` gate only. Open question 6 asks whether deep links should also be gated.

**Home re-entry:** the floating "How to book and track a delivery" link (MEM-01-guide, **move**) appears only when `onboardingCompletedAt` is null (after a failed save). B places it inside the Home empty or attention area. This document only needs the URL to stay `/member/onboarding`.

Phone:

```
┌─────────────────────────────┐
│ You're verified, Juan.      │
│ Your DCPH membership is     │
│ confirmed. You can now book │
│ deliveries.                 │
│ [Book a delivery]           │
│ [Go to Home]                │
│ ─────────────────────────── │
│ Booking in 3 steps          │
│ ① Your details …            │
│ ② Pick a date …             │
│ ③ Confirm …                 │
│ Good to know                │
│ Saved addresses …           │
│ Delivery window …           │
│ Live map …                  │
│ Updates …                   │
└─────────────────────────────┘
```

Failure state (replaces the two buttons):

```
│ ┌ ! We couldn't save that you've seen this guide. ┐ │
│ │ [Try again]   Continue without saving            │ │
│ └──────────────────────────────────────────────────┘ │
```

Desktop: the same order, with the heading and actions on the left and the two lists in two columns below, at reading width.

### 5.1 Removed or changed (guide)

| Audit row / finding | Verdict | What this structure does |
| --- | --- | --- |
| MEM-04 Book a delivery | keep | Kept as the primary. |
| MEM-04 Go to Home / Continue to your page | rewrite | "Go to Home" or "Continue to {page}". |
| MEM-04-failed Continue without saving | keep | Kept, in the failure alert. |
| MEM-04-failed retry via the original buttons (SH-H14) | rewrite | A real **Try again**; the original buttons are hidden. |
| MEM-01-guide floating link | move | B places it; the URL is unchanged. |
| Wall of grey text, 1,242px on a phone for three tips (review-shell §3) | | Mobile content as short rows; actions at the top. |
| Step 3 describes the UI; "Orders" vs "the Orders page" | rewrite | Copy above. |
| SH-H19 default focus rectangle | | A's focus token on the focused H1. |

---

## 6. Work this implies (for the Phase 9.2+ plan, not done here)

- `input-rules.ts`: add `LIMITS.label = 40`. Use `personName` and `philippineMobile` as required for saved addresses. Set notes to 300 everywhere.
- `shipping.ts` `addressInput`: `label` 1–40; `personName` and `contactNumber` required; `isDefault` fixed to `false`; drop `addressType` from the edit body or send the record's value.
- Routes: `saved-addresses/new`, `saved-addresses/[id]/edit`; redirects for `notification-preferences` and `confirm-email` (both allow pending).
- `customer-policy` / page guards: Profile with the Notifications section for pending members; the inbox for pending members (A).
- Components: `src/components/address/address-field.tsx`, `location-picker-dialog.tsx`; `src/features/profile/` split into `avatar-control`, `details-form`, `email-row`, `password-row`, `email-confirmation-reminder`; `src/features/notifications/preference-table.tsx`.
- Tests to move: `email-confirmation.spec.ts`, `preferences.spec.ts`, `controls.spec.ts` (URLs), `auth.spec.ts`, `website-navigation.spec.ts` (redirect expectations).
- PLAN.md findings for the backend owner: mobile saves new addresses with `lat/lng = 0` (correction 2); the backend has no label length limit (correction 4).
- Correct `ground-truth.md` B/E and the `ui-audit.md` parity line about avatar upload (correction 1).

## 7. Open questions for the owner

1. **Photo preview step.** Keep the website's preview + Save photo (recommended: file pickers show no viewfinder), or upload on select as mobile does?
2. **Order counts on Profile.** Mobile shows Total, Completed and Active on Profile. This structure removes them as duplicates of Home and Orders. `WEBSITE-DESIGN-REQUIREMENTS.md` ("Home, Orders filters and Profile group the most recent orders") assumes Profile counts. Confirm removal and allow that line to be updated.
3. **Required name and mobile on saved addresses.** Following mobile makes them required. Existing website-saved addresses without them must be completed on the next edit. Accept?
4. **Delete confirmation for saved addresses.** Mobile deletes in one tap. This structure uses a lightweight inline confirmation because there is no undo. Keep it, or match mobile exactly?
5. **Search on Saved addresses.** It exists on the website today but not on mobile, so it was removed to stay within parity. Restore it (for example, only above 5 addresses)?
6. **Delivery guide gate.** Gate only `/member` (every sign-in lands there), or every member page as mobile does? Gating every page needs a server-side way to honour "Continue without saving" (a short-lived cookie), which is new state.
7. **Mobile saved-address coordinates.** Mobile creates saved addresses at 0,0 with no map picker. The website will ask members to re-pick such addresses on edit. Should this be raised with the backend/mobile owner as a bug (recommended), and does booking from those addresses currently fail the coverage check?
