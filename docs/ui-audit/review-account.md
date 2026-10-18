# UI audit: account and saved-data pages

Area: Saved addresses (FE-MEM-15, -edit, -new, -delete), Profile (FE-MEM-16, FE-MEM-16-email-code), Confirm email (FE-MEM-17), Notification preferences (FE-MEM-18).

Evidence: screenshots in `docs/ui-audit/screenshots/{desktop,mobile}/`, inventories in `tests/browser/inventory/desktop/*.aria.yml`, `docs/ui-audit/metrics.json`, `docs/ui-audit/axe-baseline.json`, source under `src/features/{profile,addresses,notifications}`, `src/app/globals.css`, backend `../renier-express/backend/src/modules/{account,address}`, mobile `../renier-express/mobile/lib`.

`docs/ui-audit/ground-truth.md` did not exist while this review was written.

Axe reports no violations for any state in this area. The problems are in structure, hierarchy and purpose, not in automated accessibility.

| State | Page height desktop / phone | Interactive elements desktop / phone |
| --- | --- | --- |
| FE-MEM-15 | 746 / 794 | 14 / 13 |
| FE-MEM-15-edit, -new | 999 / 1079 | 17 / 16 |
| FE-MEM-16 | 1664 / **2178** | **30** / 29 |
| FE-MEM-16-email-code | 1680 / 2243 | 29 / 28 |
| FE-MEM-17 | 720 / 664 | 11 / 10 |
| FE-MEM-18 | 842 / 1333 | 18 / 17 |

(Interactive counts include about 8 shell controls: skip link, logo, 3 nav links, Help, bell, account.)

---

## 1. Control inventory

Shell controls (logo, Home, Orders, Saved addresses, Help, bell, Account) are excluded; they are covered by the shell review.

Verdicts: **keep**, **merge**, **move**, **delete**, **rewrite**.

### FE-MEM-15 Saved addresses list

| Control | Type | Member job | Endpoint | Verdict | Reason |
| --- | --- | --- | --- | --- | --- |
| Add address | primary button | Save a new place | none (opens editor in component state) | rewrite | Opens a form with no URL, so browser Back leaves Saved addresses and loses the form (`saved-addresses.tsx:92-110`). Make it `/member/saved-addresses/new`. |
| Pickup | toggle button (aria-pressed) in `<nav>` | Switch list | none | rewrite | Correct split (mobile has the same two tabs, `saved_addresses_screen.dart:175-176`), but rendered as 52px-tall buttons heavier than the H1 and wrapped in a `navigation` landmark (`saved-addresses.tsx:144`). Use a tab list or segmented control. Mobile label is "Pickup Locations". |
| Recipients | toggle button | Switch list | none | rewrite | Plural here, singular "Recipient" in the editor select (`saved-addresses.tsx:447`). |
| Search saved addresses | search field in its own card | Find one address | none (client filter) | rewrite | Website-only (mobile has no search). Useful once a member has many addresses, but a full card with label for a list of one is heavy. Inline it with the tabs; show only above ~5 addresses. |
| Address card heading (Home) | h2 | Identify | none | keep | |
| Default | badge | Know which is default | none | **delete** (with the checkbox) | Website-only concept: mobile always sends `isDefault: false` (`backend_repository.dart:1628`), backend never clears other defaults (`address.service.ts:23,43`) so several addresses can all say Default, and booking only appends "(default)" to the option text (`scheduled-booking.tsx:720`); nothing is preselected. Data the member cannot meaningfully act on. |
| Address / contact / notes lines | text | Verify | none | keep | Spacing too loose (see V10). |
| Edit (Edit Home) | text button | Change address | none | keep, rewrite style | 0.85rem underlined text (`globals.css:981-993`). |
| Delete (Delete Home) | text button | Remove address | none (opens dialog) | keep, rewrite style | Same style as Edit; no destructive cue. |
| Refresh addresses (error only) | text button in error | Retry | GET /api/customer/addresses | keep | Label "Retry" matches mobile. |
| Missing: Book from this address | — | Use the address | — | consider add | The obvious next job after finding an address has no path from this page. |

### FE-MEM-15-new / FE-MEM-15-edit Address editor

| Control | Type | Member job | Endpoint | Verdict | Reason |
| --- | --- | --- | --- | --- | --- |
| Label | text field | Name the place | — | keep | `maxLength={100}` (`saved-addresses.tsx:435`); mobile caps at 40 (`saved_addresses_screen.dart:483`). Check against backend DTO and `input-rules.ts`. No hint ("Home", "Office") as mobile has. |
| Address type (Pickup / Recipient) | native select | Choose list | — | **delete** | Duplicates the tab the member came from; the tab already sets `addressType` (`saved-addresses.tsx:317`). Mobile has no such field: type comes from the tab. On edit it silently moves the address to the other list. Renders as a short native WebKit control (see V6). |
| Address box: Choose location / Change location | secondary button opening map picker | Set location | Google Maps; GET shipping settings for coverage | keep | Nested bordered box inside the card (card in card). |
| (picker) Use center of map, Use my current location, Confirm location, Cancel, Retry map, Retry coverage | text/primary/secondary buttons | Pick point | Maps, geolocation | rewrite | While open, the form shows two Cancel buttons and two red primaries (Confirm location + Save address) (`location-picker.tsx:349-391`, `saved-addresses.tsx:489-496`). No screenshot of this state was captured; verify. |
| Contact name | text field | Who to call | — | keep | Mobile labels it "Your name" / "Recipient name" by tab; generic here. |
| Mobile number | tel field | Number to call | — | keep | |
| Address notes | textarea | Gate code, landmarks | — | keep | Mobile labels it "Notes (optional)"; website does not mark optional fields. |
| Mark as a default address | checkbox | — | — | **delete** | See Default badge. |
| Save address | primary button | Save | POST or PATCH /api/customer/addresses[/id] | keep, rewrite state | Disabled with no explanation until a location is chosen (`saved-addresses.tsx:490`; pale button in FE-MEM-15-new). |
| Cancel / Return to addresses | secondary button | Leave | — | keep | |
| Check saved result (uncertain only) | secondary button | Recover from lost response | GET /api/customer/addresses | keep, rewrite copy | Legitimate, but the copy is system-speak. |

### FE-MEM-15-delete Delete dialog

| Control | Type | Member job | Endpoint | Verdict | Reason |
| --- | --- | --- | --- | --- | --- |
| Cancel | secondary, initial focus | Back out | — | keep | Safe default focus is right. |
| Delete address | primary (brand red) | Confirm delete | DELETE /api/customer/addresses/:id | keep | Uses the same red as every primary action. No destructive styling. |
| Check saved result (uncertain only) | secondary | Recover | GET /api/customer/addresses | keep | |

The dialog body says "Delete Home from your saved addresses?" under the heading "Delete saved address?", asking the same question twice.

### FE-MEM-16 Profile (30 interactive elements: 22 in main)

| Control | Type | Member job | Endpoint | Verdict | Reason |
| --- | --- | --- | --- | --- | --- |
| Profile H1 + email line | heading/text | Orientation | — | keep | |
| Verified Member | badge | Know account status | — | keep, rewrite | CSS `text-transform: capitalize` (`globals.css:1107`) turns source "Verified member" into Title Case. Meaningful only when it is *not* verified. |
| Test Member (h2) | heading | — | — | merge | Name appears three times above the fold: account menu, h2, and the Full name field. |
| Member since September 1, 2026 | text | — | — | delete | Decorative. Nothing to act on. |
| **Refresh profile photo** | text button | none a member has | GET /api/auth/session | **delete** | Refetches the session to see whether an upload whose response was lost succeeded (`profile-overview.tsx:25-46`). It sits permanently under the name as if it were a feature. Fold into the photo upload's uncertain-result state only. |
| Change profile photo (native file input "Choose File / no file selected") | file input | Change photo | — | rewrite | Unstyled WebKit control (`globals.css:577-579`). Mobile: tap the avatar to choose camera or gallery (`profile_avatar.dart:68-75,163`). Make the avatar the trigger. |
| "JPEG, PNG or WebP, up to 20 MB. The photo is resized before upload." | hint | — | — | rewrite | Second sentence is implementation detail. |
| Save photo / Cancel photo change (after choosing) | primary/secondary | Commit photo | POST /api/profile-photo | keep | Hidden until a file is chosen. Fine. |
| Total orders: 3 | link (number) | Go to Orders | GET /api/customer/bookings (to count) | **delete** | 4 big numbers that duplicate Home and Orders, cost a bookings request on every profile visit, and are links with no visual affordance (`globals.css:628-636`). Mobile shows 3 (Total, Completed, Active), but parity of features does not require parity of placement. |
| Ongoing orders: 2 | link | | | delete | as above |
| Delivered orders: 1 | link | | | delete | as above |
| Cancelled orders: 0 | link | | | delete | A zero link to an empty filter. |
| Saved addresses | text link | — | — | **delete** | Duplicates the top navigation link on the same screen. |
| Notification preferences | text link | Open preferences | — | merge | Already in the account menu (`customer-shell.tsx:119`) and the inbox (`inbox.tsx:68`). If preferences become a section of this page, the link goes. |
| Full name | field | Edit name | — | keep | |
| Mobile number | field | Edit phone | — | keep | |
| Save changes | primary | Save details | PATCH /api/customer/me/profile | keep | The only red button among the account forms. |
| New email | field | Start email change | — | keep | |
| Current password (email card) | password field | Re-auth | — | keep, rewrite name | Same accessible name "Current password" as the field in the password card. Two identical "Show current password" buttons (aria inventory). |
| Show current password (email) | toggle | | | keep | duplicate name |
| Send code | secondary | Request code | POST /api/customer/me/change-email | keep | Label hides that this changes the email; "Send confirmation code" or "Change email". |
| Current password (password card) | password field | Re-auth | — | keep | duplicate name |
| Show current password | toggle | | | keep | duplicate name |
| New password + Show | field + toggle | | | keep | |
| Confirm new password + Show | field + toggle | | | keep | Mobile parity. |
| Update password | secondary | Change password | POST /api/customer/me/change-password | keep | Secondary while "Save changes" is primary; the forms carry equal weight. |
| Check saved details / Sign in again (uncertain only) | secondary/link | Recover | GET /api/auth/session | keep | |

**Tally for the 22 main-region controls:** 13 keep (most need a style or copy fix), 6 delete (Refresh profile photo, 4 stat links, Saved addresses link), 1 merge (Notification preferences link), 2 rewrite (file input, Send code).

### FE-MEM-16-email-code Profile, email change pending

| Control | Type | Member job | Endpoint | Verdict | Reason |
| --- | --- | --- | --- | --- | --- |
| 6-digit code | field | Enter code | — | keep | `maxLength={7}` for a 6-digit code (`change-email-card.tsx:64`). |
| Confirm new email | **secondary** | Finish change | POST /api/customer/me/change-email/confirm | rewrite | The one thing the member came back to do is styled the same as the escape hatch below it (`change-email-card.tsx:68`). Make it primary. |
| Use a different email | secondary, full width | Cancel pending change | DELETE /api/customer/me/change-email | rewrite | Same visual weight as the confirm. It is also the only route to a new code, because the backend has no resend for change-email (`account.controller.ts:52-80`). Say so: "Didn't get it? Use a different email or request a new code." |
| (Order stats show 0/0/0/0 here) | links | | | delete | Fixture shows the stats are noise: four zero links. |

### FE-MEM-17 Confirm email

| Control | Type | Member job | Endpoint | Verdict | Reason |
| --- | --- | --- | --- | --- | --- |
| 6-digit code | field | Enter code | — | keep | |
| Confirm email | primary | Confirm | POST /api/customer/me/verify-email | keep | |
| Send another code | secondary | Resend | POST /api/customer/me/resend-verification | keep | |
| Go to Home (after success) | primary link | Continue | — | rewrite | Should return where the member came from (Profile). |
| Missing: why this matters | — | — | — | add | Mobile banner says "Until … is confirmed, you cannot reset your own password" (`email_verification_banner.dart:56`). Website gives no reason. |

### FE-MEM-18 Notification preferences

| Control | Type | Member job | Endpoint | Verdict | Reason |
| --- | --- | --- | --- | --- | --- |
| Inbox | text link, top right | Open inbox | — (goes to `/member/notifications`, which redirects to Home) | **delete** | Navigates away to Home to open a panel the bell already opens on this page (`notification-preferences.tsx:65`). |
| Intro paragraph | text | — | — | rewrite | Says the same thing as the "This browser" card's first sentence. |
| "This browser" card (no control in this state) | text | — | — | rewrite | In FE-MEM-18 it is two paragraphs and no control: "currently unavailable. You can still use your inbox." A whole card of data the member cannot act on. Hide it when push is unavailable; keep it when the Enable button exists (`browser-push.tsx:36-47`). |
| Booking updates: In-app / Push | checkboxes (autosave) | Choose channels | PATCH /api/customer/me/notification-preferences | keep, restructure | 8 checkboxes in 4 cards, about 1300px on phone. One table (category rows × In-app/Push columns) does it in one card. |
| Delivery updates: In-app / Push | checkboxes | | same | keep | |
| Account and security: In-app / Push | checkboxes | | same | keep | Mobile: "Account & security". |
| Promotions: In-app / Push | checkboxes | | same | keep | |
| Refresh preferences | secondary button | none a member has | GET notification-preferences | **delete** | Recovery from a lost write. The query already refetches on focus (`notification-preferences.tsx:29`). Keep as a "Retry" inside the error message only. |

---

## 2. Heuristic evaluation (Nielsen)

Severity: 0 none, 1 cosmetic, 2 minor, 3 major, 4 catastrophe.

| ID | Heuristic | State(s) | Evidence | Sev |
| --- | --- | --- | --- | --- |
| AC-H1 | Match between system and real world | FE-MEM-16 | "Refresh profile photo" is a cache refetch shown as a permanent feature (`profile-overview.tsx:64-66`; desktop/FE-MEM-16.jpg under the name). No member has the goal "refresh my photo". | 3 |
| AC-H2 | Aesthetic and minimalist design | FE-MEM-16 | 22 controls in main, 1664px desktop, 2178px phone (`metrics.json`). Identity, photo upload, 4 stats, 2 duplicate links and 3 forms on one scroll (desktop/FE-MEM-16.jpg, mobile/FE-MEM-16.jpg). | 3 |
| AC-H3 | User control and freedom | FE-MEM-15-new, -edit | Editor is component state, not a route (`saved-addresses.tsx:23,92-110`). Browser Back or a refresh discards a half-filled address with a confirmed map pin. Same URL for list, new and edit (`metrics.json` url fields). | 3 |
| AC-H4 | Consistency and standards | FE-MEM-16 | Two fields with the same accessible name "Current password" and two "Show current password" buttons (`FE-MEM-16.aria.yml`; `profile-settings.tsx:302-308`, `change-email-card.tsx:107-113`). | 2 |
| AC-H5 | Consistency and standards | FE-MEM-16, -email-code | Button hierarchy is arbitrary: Save changes is primary; Send code, Update password and **Confirm new email** are secondary (`profile-settings.tsx:236,331`; `change-email-card.tsx:68,115`). In FE-MEM-16-email-code, Confirm and Use a different email look identical. | 3 |
| AC-H6 | Error prevention | FE-MEM-15-new | Save address is disabled with no explanation until a location is confirmed (`saved-addresses.tsx:490`; desktop/FE-MEM-15-new.jpg pale button). | 2 |
| AC-H7 | Error prevention | FE-MEM-15-edit | Address type select lets an edit silently move an address to the other list, and duplicates the tab choice (`saved-addresses.tsx:439-449`). | 2 |
| AC-H8 | Match between system and real world | FE-MEM-15, -edit | "Default" has no effect: not preselected in booking (`scheduled-booking.tsx:720`), not cleared on others by the backend (`address.service.ts:23,43`), not on mobile (`backend_repository.dart:1628`). Members can mark every address default. | 2 |
| AC-H9 | Recognition rather than recall | FE-MEM-16 (unconfirmed) | The confirm-email notice on Profile says "Enter the 6-digit code…" but has no field; the field is on another page (`email-confirmation.tsx:16-27`). The notice appears only on Profile (`profile-settings.tsx:156`), so a member who never opens Profile never sees it. | 2 |
| AC-H10 | Help and documentation | FE-MEM-17 | No reason given to confirm. Mobile explains the password-reset consequence (`email_verification_banner.dart:56`). | 2 |
| AC-H11 | Help users recognise, diagnose and recover from errors | FE-MEM-18 | Any failed preference write shows "Your change could not be confirmed. Refresh your preferences before trying again." and discards the backend message (`notification-preferences.tsx:53-55`). AGENTS.md requires showing member-facing backend errors. | 2 |
| AC-H12 | Help users recognise, diagnose and recover from errors | FE-MEM-15-new | Validation collapses to one generic message: "Complete the label and confirm a location. Check that all fields fit their limits." (`saved-addresses.tsx:358`). No field is marked. | 2 |
| AC-H13 | Aesthetic and minimalist design | FE-MEM-18 | "This browser" card with no control, plus an intro that repeats it (desktop/FE-MEM-18.jpg top half). Refresh preferences button. | 2 |
| AC-H14 | Consistency and standards | FE-MEM-18 | "Inbox" link goes to Home (`notification-preferences.tsx:65` → `/member/notifications` redirect), unlike the bell, which opens the inbox in place. | 2 |
| AC-H15 | Visibility of system status | FE-MEM-18 | Checkboxes autosave, but nothing says so. During a save the whole fieldset is disabled (`notification-preferences.tsx:80`), and the success notice appears above all four cards, away from the clicked box. | 1 |
| AC-H16 | Visibility of system status | FE-MEM-16 | Order stats are links with no affordance (`globals.css:628-636`, hover-only underline). Counts silently cover only recent orders unless `hasMore`. | 1 |
| AC-H17 | Consistency and standards | FE-MEM-15-edit | Native select renders about 28px tall next to 50px inputs (desktop/FE-MEM-15-edit.jpg "Address type"); `globals.css:1153-1175` sets min-height but no `appearance: none`, which WebKit ignores. | 1 |
| AC-H18 | Flexibility and efficiency | FE-MEM-15 | No path from an address to "book from here"; Edit/Delete are the only actions. | 1 |

Note: the delete dialog screenshots show the backdrop missing on the header (phone) or bottom strip (desktop). This is most likely a full-page-capture artifact of a viewport-sized `::backdrop`; verify in a live browser before treating it as a bug.

---

## 3. Structure

### What mobile does

Mobile Profile is a **hub**: avatar (tap to change), name, verification badge, 3 stats, then a list of rows, each opening its own screen: Edit Profile, Saved Addresses, Change Email, Change Password, Notification Preferences, then Help, Guidelines, Contact, Terms, Privacy, Sign Out (`member_profile_screen.dart:297-399`). Edit forms are separate screens (`account_settings_screens.dart`). Email confirmation is a separate screen reached from a banner on Profile (`member_profile_screen.dart:281`, `email_verification_banner.dart`).

### What the website does

It took the hub and **inlined every edit form** on one page while leaving preferences and confirm email on separate pages, and kept the hub's leftover links (Saved addresses, Notification preferences) as text links between the overview and the forms. The result is neither a hub nor a settings page.

### What members come here to do, and steps today

| Job | Path today | Steps | Comment |
| --- | --- | --- | --- |
| Change name or phone | Account menu → Profile → scroll past overview (desktop ~850px) → edit → Save changes | 4 + scroll | Form is below a 500px overview card. |
| Change photo | Profile → Choose File → OS picker → Save photo | 4 | Plus a meaningless "Refresh profile photo" next to it. |
| Change email | Profile → scroll → new email + current password → Send code → open mail → type code → Confirm new email | 7 | No resend; "Use a different email" is the only reset. |
| Change password | Profile → scroll (phone: about 1500px) → 3 fields → Update password | 4 + long scroll | |
| Confirm email | Profile → see notice → click Confirm email → new page → code → Confirm → Go to Home | 6 | Notice only on Profile. Lands on Home, not back. |
| Change a notification channel | Account menu → Notification preferences → click checkbox | 3 | Fine. |
| Add an address | Saved addresses → Add address → Label → (re-pick type) → Choose location → map → Confirm location → contact, phone, notes → Save | 9 or more | Type select is a wasted step. |
| Delete an address | Saved addresses → Delete → Delete address | 3 | Fine. |

### Recommendation

One **Account** page (`/member/profile`) with three sections and an in-page section nav (anchors) on desktop:

1. **Profile**: avatar as the photo button, full name, mobile number, Save. Verification badge only when not verified. Email confirmation reminder inline here *with the code field*, when unconfirmed.
2. **Sign-in and security**: email (shows current email, with a "Change" button revealing the 2-step flow) and password (collapsed behind "Change password"). Give the two "Current password" fields distinct labels or show only one form open at a time.
3. **Notifications**: the preference table (4 rows × 2 columns), and the browser push toggle when available.

Remove the order stats and both cross-links. Keep `/member/notification-preferences` and `/member/confirm-email` as routes that redirect to or anchor into the section, because registration emails and the inbox link to them.

Saved addresses stays a separate top-nav page (owner requirement). Give add and edit their own URLs.

Target steps: change name 3, change password 3 (no scroll), confirm email 3, add address 7.

---

## 4. Visual design findings

| ID | Finding | Evidence |
| --- | --- | --- |
| V1 | Overview card bundles three unrelated jobs (identity, upload, stats) split by hairlines. On phone it is a 500px card before any editable field. | desktop/FE-MEM-16.jpg y 270–765; `globals.css:564-617` |
| V2 | Raw native file input "Choose File / no file selected" in system font, off-brand, beside a 72px avatar that does nothing when clicked. | desktop/FE-MEM-16.jpg y 515–560; `globals.css:577-579` (only `max-width`) |
| V3 | Two-column `settings-grid` with three cards orphans Change password bottom-left with an empty right column. Personal details stretches to the email card's height and leaves dead space under Save changes. | desktop/FE-MEM-16.jpg y 1330–1945; `globals.css:896-901` |
| V4 | Full-width buttons in profile cards (`form-stack` stretches children, `globals.css:885-889`) against auto-width buttons in the address editor and preferences page. Same app, two button-width systems. | FE-MEM-16 vs FE-MEM-15-edit, FE-MEM-18 |
| V5 | Order stats at 1.8rem/600 are the largest type in the card, larger than the member's name (h2 1.2rem). The visual priority is inverted toward the least useful data. | `globals.css:628-632` vs `:32-35` |
| V6 | Native select is about 28px tall next to 50px inputs. | desktop/FE-MEM-15-edit.jpg y 558–593; `globals.css:1153-1175` |
| V7 | Pickup/Recipients toggles are full `.button` (52px min-height, `globals.css:86-99`), as heavy as the primary Add address. | desktop/FE-MEM-15.jpg y 327–407 |
| V8 | Search sits in its own bordered card (padding 24, label, input) for one result. Card stacking: search card, then result card. | desktop/FE-MEM-15.jpg y 447–647; `saved-addresses.tsx:162` |
| V9 | Address card reuses `.page-heading` for its title row (`saved-addresses.tsx:198`). Paragraphs keep the default 1em bottom margin, so a 3-line address is a 410px card. | desktop/FE-MEM-15.jpg y 687–1095 |
| V10 | Edit and Delete are 0.85rem underlined text side by side, with Delete given no destructive cue. The dialog's Delete address is the same brand red as Save and Add. | `globals.css:981-993`; desktop/FE-MEM-15-delete.jpg |
| V11 | Focus ring is teal 3px with offset 4 (`globals.css:44-48, 925-928, 1179-1182`). In the delete dialog it is the loudest element and reads like a selected state. Teal is a mobile token, but nothing else on these pages uses it. | desktop/FE-MEM-15-delete.jpg Cancel |
| V12 | Card in card: location box has its own border and radius 12 inside the editor card (radius 16). | `globals.css:1195-1200`; FE-MEM-15-edit |
| V13 | Editor card (`max-width: 760px`, `globals.css:1184-1186`) and confirm card (`max-width: 560px`, `globals.css:1583-1585`) are left-aligned, with 40–55% empty canvas on the right at desktop. Confirm email puts its H1 inside a card; every other page puts the H1 on the canvas. | desktop/FE-MEM-15-new.jpg, desktop/FE-MEM-17.jpg |
| V14 | Preferences: 4 cards × 2 checkboxes each. Phone height 1333px for 8 booleans. | mobile/FE-MEM-18.jpg |
| V15 | `text-transform: capitalize` on all badges rewrites copy ("Verified Member"). | `globals.css:1107` |
| V16 | Hard-coded colours bypass the token set: `#ae312b` (`:930`), `#a02923` (`:957`), `#fff2ef / #912d25 / #eec5bd` (`:968-972`), `#eaf6f1 / #25634f / #b7d8ca` (`:973-977`), `#e8f4ef / #25634f` (`:1109-1112`), `#fcf0d8 / #73500e` (`:1113-1116`). Equivalent `--status-*` tokens exist in `tokens.css:20-33`. Three different "error reds" are used across the input border, field error and notice. | `globals.css` lines cited |

### Inconsistent values (this area's selectors)

- **Spacing tokens unused.** `--space-1` to `--space-8` are defined (`tokens.css:35-40`) and referenced **0 times** in `globals.css`. Literal values used in this area: 4, 6, 7, 8, 9, 10, 12, 14, 16, 20, 24, 28 px. Gaps alone: 7 (`.field`), 8 (`.order-filters`), 9 (`.check-label`), 12 (`.actions`), 16 (`.page-heading`), 20 (`.form-stack`, grids, `.profile-identity`), 24 (`.preference-channels`).
- **Font sizes.** `globals.css` uses 25 distinct font-size values. In this area alone: 0.72, 0.75, 0.78, 0.8, 0.85, 0.86, 0.9, 0.95, 1.2, 1.8 rem plus a 15px body. 0.85 and 0.86 rem (`.text-link` vs `.field label` and `.notice`) are visibly the same and should be one step.
- **Radii.** 10px (inputs, notices, map; not tokenised), 12 (`--radius-sm`), 16 (cards), 20 (dialog, literal), 99 (pills).
- **Separators.** Overview divider padding is 20 top with a 24 margin (`:567-571`, `:613-617`); `.section-gap` is 24; `.profile-overview` margin-bottom 24; `.browser-push-settings` margin-bottom 1.5rem (`:1568-1570`, the only rem-based spacing).

---

## 5. Copy findings (AGENTS.md: task headings, useful instructions, real statuses, actionable errors, no filler)

| Text | Where | Problem | Suggested |
| --- | --- | --- | --- |
| "Refresh profile photo" | `profile-overview.tsx:65` | A system concept, not a member task. | Remove. |
| "The photo is resized before upload." | `avatar-upload.tsx:138` | Implementation detail. | "JPEG, PNG or WebP, up to 20 MB." |
| "The result could not be confirmed. Your photo may have been saved. Refresh your profile photo above to check before reloading this page to try again." | `avatar-upload.tsx:119` | A 3-step ritual dependent on the pointless button. | "We couldn't confirm the upload. Check your photo above; if it hasn't changed, choose it again." with a Check button in place. |
| "Member since September 1, 2026" | `profile-overview.tsx:55` | Decorative. | Remove. |
| "Verified Member" | `profile-settings.tsx:153` + CSS capitalize | Title Case from CSS. Status worth showing only when pending. | Show "Pending verification" only. |
| "Send code" | `change-email-card.tsx:116` | Doesn't say what it does. | "Send confirmation code". |
| "Use a different email" | `change-email-card.tsx:80` | Hides that it also cancels the pending change and is the only way to get a new code. | "Cancel email change". Add "Didn't get the code? Cancel and request it again." |
| "Your sign-in email stays member@… until you confirm." | `change-email-card.tsx:56-57` | Good. | Keep. |
| "Your saved details match the change. You can continue editing." | `profile-settings.tsx:101` | System-speak. | "Your change was saved." |
| "Confirm your email" notice: "Enter the 6-digit code we sent to …" (no field) | `email-confirmation.tsx:21-25` | An instruction that can't be done where it is shown; no reason given. | "Confirm {email} so you can reset your password if you forget it." with the code field inline. |
| "Go to Home" after confirming | `email-confirmation.tsx:50-52` | Wrong destination. | "Back to Profile". |
| "These settings apply to your account, including the mobile app. In-app notifications appear in your inbox. Push settings apply to your registered devices." + "Browser notifications apply only to this browser. Your account settings below also apply to your other devices." | `notification-preferences.tsx:70-71`, `browser-push.tsx:162-163` | Says the same scope twice in 50 words. Borderline with the "website as browser version of the app" rule. | One line: "Choose how you hear about each type of update. Applies on every device you use." |
| "Push notifications in this browser are currently unavailable. You can still use your inbox." | `browser-push.tsx:169-170` | Non-actionable status in its own card. | Hide the card. |
| "Your change could not be confirmed. Refresh your preferences before trying again." | `notification-preferences.tsx:55` | Discards the backend message for every failure. | Show the backend message; for network loss say "Couldn't save. Try again." with Retry. |
| "Refresh preferences" | `notification-preferences.tsx:122` | Not a member task. | Remove (keep Retry inside an error). |
| "Inbox" | `notification-preferences.tsx:66` | Leaves the page. | Remove. |
| "Mark as a default address" | `saved-addresses.tsx:486` | "a default", default for what? Has no effect. | Remove with the feature. |
| "Complete the label and confirm a location. Check that all fields fit their limits." | `saved-addresses.tsx:358` | Vague. | Per-field errors from `input-rules.ts`. |
| "Delete saved address?" / "Delete Home from your saved addresses?" | `saved-addresses.tsx:259-262` | Asks twice. | Title "Delete Home?" Body: the address line only. |
| "Recipients" (tab) vs "Recipient" (select) vs mobile "Pickup Locations" / "Recipients" | `saved-addresses.tsx:151,159,447` | Inconsistent nouns. | "Pickup addresses" / "Recipients". |
| "Check saved result" | `saved-addresses.tsx:272,427` | System-speak. | "Check if it was saved". |
| "No saved pickup addresses." | `saved-addresses.tsx:246` | A dead end. | Add an "Add a pickup address" button in the empty state. |

---

## 6. Top 10 changes, ranked by member impact

1. **Rebuild Profile as one Account page with three sections (Profile, Sign-in and security, Notifications) and drop the overview clutter.** Remove the 4 order-stat links, "Member since", and the duplicate Saved addresses and Notification preferences links. Cuts about 8 controls and roughly half the phone height (2178px). (AC-H2, V1, V3, V5)
2. **Delete "Refresh profile photo" and make the avatar the photo button** (camera/gallery-style chooser like mobile, styled, with preview). Recovery from a lost upload lives inside the upload's error state only. (AC-H1, V2)
3. **Give address add and edit their own URLs** (`/member/saved-addresses/new`, `/[id]/edit`) so Back, refresh and links work. (AC-H3)
4. **Remove the Address type select and the Default checkbox and badge.** Type comes from the tab, as on mobile; Default does nothing and can be set on every address. If the owner wants defaults, it needs a backend rule first (log it in `docs/PLAN.md`). (AC-H7, AC-H8)
5. **Fix button hierarchy across account forms:** one primary per form, with Confirm new email, Update password and Send confirmation code primary. Cancel/Use a different email become text-level secondary. Make Delete actions visibly destructive. (AC-H5, V10)
6. **Put the email confirmation code field inline where the reminder is shown, and say why it matters.** After confirming, return to Profile. Show the reminder on Home as well as Profile. (AC-H9, AC-H10)
7. **Preferences: one table (4 categories × In-app/Push), autosave stated once, per-row saving state.** Delete Inbox, Refresh preferences and the empty "This browser" card when push is unavailable; show backend errors. (AC-H11, AC-H13, AC-H14, AC-H15, V14)
8. **Disambiguate the two password areas:** only one of Change email or Change password open at a time, or distinct labels ("Current password to confirm email change"). Fixes duplicate accessible names. (AC-H4)
9. **Explain disabled Save address and give per-field validation** using `src/lib/api/input-rules.ts`. Align Label max length with the backend and mobile (100 vs 40). (AC-H6, AC-H12)
10. **Tokenise the CSS:** use `--space-*` (currently 0 uses), collapse the 25 font sizes to a scale of about 6, replace hard-coded reds and greens with `--status-*`, style `select` with `appearance: none`, and stop `text-transform: capitalize` on badges. Fixes the "looks thrown together" feel across every page, not just this area. (V6, V15, V16, inconsistent values)
