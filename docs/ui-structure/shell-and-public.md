# Phase 9.1: structure for the shell, public pages and account states

Date: 2026-10-17. Branch `docs/ui-audit`. Covers layout principles, the route map, the global shell (navbar, account menu, notification inbox, offline notice, footer), and the public and account-state pages. Home, Orders, booking and order detail are designed separately (part B). Profile, preferences, confirm email, saved addresses, pending approval content and onboarding are designed separately (part C). This document names their URLs only.

Inputs: `AGENTS.md`, `docs/WEBSITE-DESIGN-REQUIREMENTS.md`, `docs/ui-audit.md`, `docs/ui-audit/ground-truth.md` (cited as GT), `docs/ui-audit/review-public.md` (PUB-H*, V*), `docs/ui-audit/review-shell-home-orders.md` (SH-H*), owner decisions of 2026-10-17 in `docs/PLAN.md`, the audit screenshots, and the mobile screens in `../renier-express/mobile/lib/screens/{auth,common,member}`.

Citation keys: `PUB-H4` is a heuristic finding in review-public; `SH-H5` one in review-shell-home-orders; `GT D12` is row 12 of ground-truth section D ("surface that serves no job"); `pub:<control>` and `shell:<control>` are verdict rows in the control inventories of those two reviews.

No new endpoints. Every screen below uses only routes already listed in GT A.1 and `src/lib/server/customer-routes.ts`.

---

## 1. Layout principles

These replace the row-by-row placement rules in WEBSITE-DESIGN-REQUIREMENTS.md ("Notification panel alignment") and the habit of fixing one complaint at a time (audit diagnosis, "The website was built one complaint at a time"). Every screen in parts A, B and C must satisfy all twelve. A reviewer checks a new screen against this list, not against per-panel placement rules.

| # | Principle | What it means in practice | Findings it prevents |
| --- | --- | --- | --- |
| P1 | **Status and next step before identifiers.** | The first thing on a screen answers "what is happening and what do I do now". Reference codes, IDs and metadata come after. | Order detail upside down (audit diagnosis 1); Status column off-screen on phones, SH-H1 (sev 4); Home with no attention group, SH-H2; reset step that does not say where the code went, PUB-H11 |
| P2 | **One primary action per view, and it looks primary.** | Exactly one filled brand button per view (page, dialog or panel). Secondary actions are outlined or text. Destructive confirmations use a danger style, never the brand primary. | Rejected page whose only action is a footnote-style text button, PUB-H3; pending page with only a secondary button, SH-H15; "Request a new code" given the weight of the primary, pub:Request a new code; destructive buttons styled like Book a delivery (review-shell §4 "no danger variant"; audit "Destructive buttons look like every other primary button") |
| P3 | **One entry point per destination per screen.** | A destination is linked once in what the member can see at the same time. The logo plus the Home link is the one allowed exception (web convention, owner rule). Two overlays that are never open together (account menu, inbox) count as separate screens. | Help in header and account menu, SH-H9 / GT D1; two "View all orders", SH-H10 / GT D12; in-card SupportLinks repeating the footer, PUB-H14 / GT D19; "← Orders" beside the highlighted nav item, GT D30; confirmation "Your orders" link, GT D16; 404 "Back to website", GT D17 |
| P4 | **No manual refresh where data refreshes itself.** | Data that polls or refetches on open has no Refresh control. A load that failed gets one "Try again" in the error message, which disappears on success. | Five Refresh buttons beside polling data, GT D6; inbox Refresh, SH-H7; pending "Check status" instead of polling, GT D29; "Refresh profile photo" and "Refresh proof", GT D4/D5 |
| P5 | **Labels say what happens and where you land.** | A control's label names its effect or destination. "Back" means the previous step. A control never does something its label does not say. | "Request a new code" that sends nothing, PUB-H2; "Back to website" that bounces to Sign in, PUB-H12; "View all orders" that opens a filter, SH-H10; "Go to orders" on a failed Orders page, PUB-H4; "Continue to your page", shell:Go to Home / Continue |
| P6 | **Members never see implementation details.** | No signed-URL recovery, model names, raw enums, coordinates, GPS accuracy, row limits, "queued", "preview", or notes about the website versus the app. Status text comes from one sentence-case label map. | GPS accuracy and raw coordinates (breaks BUSINESS-RULES §15), GT D8; "Model estimate", GT D9; "200 most recent orders" notes, GT D24; raw status text, GT D25; offline "will not be queued" (review-shell §5); "Support contact details are not available yet.", GT D18; FAQ "Can I use my existing account?" (review-public §4) |
| P7 | **Empty states have one action and no dead controls.** | When there is nothing to act on, controls that need data are hidden, not disabled. The empty message carries the one useful action. | Filters, search, "0 orders" and disabled pagination on an empty Orders page, SH-H12 / GT D10; "Mark all as read" enabled with nothing unread, SH-H8; 23 disabled controls on the uncertain registration result, PUB-H6; Home empty card with no action, shell:MEM-02-empty |
| P8 | **No dead ends.** | Every page, error and account state ends with a real way forward. Signed-in members keep the member navbar on every page, including Help, legal pages, missing page and route errors. Backend messages meant for the member are shown. | Contact support with no channel, PUB-H1 (sev 4); rejected page without its stated next step, PUB-H3; error page that drops the member navbar, PUB-H4 / GT D20; no suspended page, PUB-H5; Home load error that hides the backend message, SH-H13; onboarding alert that names a missing "Try again", SH-H14 |
| P9 | **The item is the target, and opening it finishes the job.** | A list row is one link (or button) to its destination. Opening it does the obvious side effect (opening a notification marks it read). Per-item secondary actions are at most one small icon button. | "View order" leaves the notification unread, SH-H5; 3 text actions per notification and 62 tab stops, SH-H4; reference code as the only clickable cell, SH-H18 |
| P10 | **Confirm only what is bulk, irreversible and costly.** | Confirmation dialogs for cancelling an order, clearing all notifications and signing out (mobile confirms these). Single disposable items (one notification) are removed directly. Pending confirmations survive focus loss and Escape (owner rule). | Modal to delete one notification, SH-H6; sign-out dialog on a rejected account, pub:Rejected Sign out? dialog |
| P11 | **Show answers, not toggles.** | Reference text (Help, guidelines, legal) is visible without clicking. Long pages get an in-page index. One document format for all legal pages. | 34 collapsed disclosures, PUB-H7; Privacy as accordions and Terms as prose, PUB-H8; flat heading levels, V11 |
| P12 | **Errors sit at the field, input survives, one visual system.** | Validation errors appear on the field and are announced. A form that can be interrupted keeps its input (its own URL, or kept in memory across in-app navigation). One type scale, one card, one date format, one radius set, colours only from tokens. | Errors in a top banner 1000px from the field, PUB-H9; 6-digit field accepting 7, PUB-H17; add/edit address forms with no URL (audit "Account and saved addresses"); booking "Saved addresses" link that discards the draft, GT D3; 13–17 font sizes, 9 radii, three h1 sizes, V1–V3, V13; three date formats, SH-H17 |

### 1.1 Owner requirements kept

All still valid. Section numbers point to where this document applies them.

| Owner requirement (WEBSITE-DESIGN-REQUIREMENTS.md) | Kept as | Where |
| --- | --- | --- |
| Mobile brand colours, typography and identity with a website layout | Unchanged | §3 |
| Home, Orders and Saved addresses as ordinary top navigation links; no sidebar, bottom tabs or shortcut cards | Unchanged | §3.1 |
| Bell and account control at the top right; profile links in the account dropdown | Unchanged | §3.1, §3.2 |
| Bell opens a floating, scrollable inbox over the current page; no Notifications page; `/member/notifications` redirects to Home with the inbox open | Unchanged | §2, §3.3 |
| Logo takes a signed-in member to Home and keeps the session; the root URL never sends a signed-in member to Sign in | Unchanged, extended: public auth pages also send a signed-in member to Home | §2, §4 |
| Help has no My account or Sign in shortcut buttons; keep FAQ content and task-specific links | Unchanged | §4.4 |
| Home shows activity, search and real order records; Book a delivery stays as a primary button | Unchanged (part B designs it) | §2 |
| Keyboard, Escape and outside-click dismissal; tabbing out closes the inbox without stealing focus | Unchanged | §3.3 |
| Pending confirmations are not unmounted on blur or Escape; focus goes somewhere useful after success | Unchanged, applies to every dialog | §3.3, P10 |
| Inbox read/delete/clear/paging stay functional inside the panel | Unchanged | §3.3 |
| Task headings, real statuses, actionable errors, no decorative or developer copy | Unchanged, generalised as P6 | all |
| No invented records, counts, contacts or legal text | Unchanged; drives the Support page design | §4.6 |
| Panel stays inside the viewport on phones with its own scroll; no page-level horizontal overflow | Unchanged | §3.3 |

### 1.2 Notification-panel rules that become unnecessary

Once P2–P4, P7, P9 and the panel component in §3.3 exist, these rules in "Notification panel alignment" can be deleted from WEBSITE-DESIGN-REQUIREMENTS.md:

| Current rule | Why it is no longer needed |
| --- | --- |
| "Use explicit rows instead of floats or incidental wrapping." | The shared Panel component defines header, toolbar, scrolling body and footer slots. Every overlay uses it. |
| "First row: Notifications left, Close right." | Part of the Panel header slot (title left, icon actions right). Close becomes a × icon button (§3.3). |
| "Second row: Preferences left, Mark all as read right, sharing the right edge with Close." | Part of the Panel toolbar slot. "Mark all as read" is hidden when nothing is unread (P7). The layout stays as the owner drew it. |
| "Footer: Refresh left, Clear all right when available." | Refresh is deleted (P4). The footer holds Clear all only. |
| "Keep paging controls orderly when more results exist." | "Load more" is the last item in the list body, one control (§3.3). |
| "Disabled controls retain their alignment." | Controls that cannot apply are hidden, not disabled (P7). Only in-flight buttons are disabled, and they keep their size. |
| "Use consistent padding and spacing." | Covered by P12 and the spacing tokens; not panel-specific. |

Keep these from the same section: viewport containment with its own scroll on small screens, and checking empty, populated, loading and error states. Both are in the §3.3 spec.

---

## 2. Route map

Every `page.tsx` today, plus the special files, and what happens to it. "Shell" is which header the page renders: **member** (navbar, bell, account menu), **public** (logo, Help, Sign in), or **minimal** (logo only, for account states).

Assumptions about the other two parts: part B keeps `/member`, `/member/orders`, `/member/bookings/new` and `/member/bookings/[id]` and keeps any booking steps or result states inside those URLs. Part C keeps `/member/profile`, `/member/notification-preferences`, `/member/confirm-email`, `/member/onboarding` and `/member/saved-addresses`, and, because the audit says add and edit forms lose input on Back, is assumed to give them URLs: `/member/saved-addresses/new` and `/member/saved-addresses/[id]/edit` (both use the existing `/addresses` endpoints). If part B or C decides otherwise, their document wins for those rows.

| Route today (`src/app/**`) | Fate | Shell | Entry points after the change |
| --- | --- | --- | --- |
| `/` (`(public)/page.tsx`) | **Keep as redirect, made direct.** Signed in → `memberDestination(profile)`; signed out → `/login`. Today it goes `/` → `/member` → `/login`, a double hop (PUB-H12). | n/a | Typed URL only |
| `/login` | **Keep.** A signed-in member is redirected to `memberDestination` (owner rule: never send a signed-in member to Sign in). A backend 403 from `POST /auth/login` goes to `/account-status/suspended`. | public | Public header "Sign in"; Register "Sign in" link; reset done "Sign in"; logo when signed out; every signed-out redirect with `returnTo` |
| `/register` (`?code=` / `?token=`) | **Keep, rewritten** (one form, §4.2). Signed-in members redirected. | public | Sign in "Create an account"; invite links |
| `/forgot-password` | **Keep, rewritten** (§4.3). Signed-in members redirected (they change their password on Profile). | public | Sign in "Forgot password?"; Help answer "What if I forgot my password?" |
| `/help-faqs` | **Keep, rewritten** (§4.4). | member when signed in, public otherwise (fixes GT D20) | Public header "Help"; account menu "Help"; task links on Support and status pages |
| `/delivery-guidelines` (`[content]`) | **Keep, rewritten** as a document page (§4.5). | member / public | Footer; Help answers about packaging; booking form (part B, task link) |
| `/terms-of-service` (`[content]`) | **Keep** (document page). | member / public | Footer; Register consent label (new tab) |
| `/privacy-policy` (`[content]`) | **Keep, rewritten** from accordions to prose (§4.5). | member / public | Footer; Register consent label (new tab) |
| `/contact-support` (`[content]`) | **Keep URL, rewrite page** as the Support page (§4.6), a routing page with no invented details (owner decision 1). | member / public | Footer "Support"; Terms "Contact" section; rejected and suspended pages |
| `/account-status/rejected` (`account-status/[mode]`) | **Keep, rewritten** (§4.7). | minimal | Automatic for rejected accounts (`requirePageSession`) |
| `/account-status/suspended` (`account-status/[mode]`) | **New screen on an existing route.** Renders without a session (§4.8). Any other `mode` → `/`. | minimal | Automatic after `POST /auth/login` returns 403; registration destination `memberDestination` |
| `/member` | **Keep.** Approved: Home (part B). Pending: pending view (part C content, §4.9 shell handoff). Onboarding redirect unchanged (part C). `?notifications=open` opens the inbox. | member | Logo; "Home" nav; missing page and route error "Go to Home" |
| `/member/notifications` | **Keep as redirect** to `/member?notifications=open` (owner rule). | n/a | Old links and emails only; nothing in the site links here (fixes GT D21) |
| `/member/orders` | **Keep** (part B). | member | "Orders" nav; Home "View all orders" (once, part B) |
| `/member/bookings/new` | **Keep** (part B). | member | Home and Orders primary "Book a delivery"; Orders empty state |
| `/member/bookings/[id]` | **Keep** (part B). | member | Order rows on Home and Orders; notification rows in the inbox |
| `/member/saved-addresses` | **Keep** (part C). Assumed new children `/new`, `/[id]/edit`. | member | "Saved addresses" nav only |
| `/member/profile` | **Keep** (part C). | member | Account menu "Your profile" (approved and pending) |
| `/member/notification-preferences` | **Keep** (part C). | member | Account menu "Notification preferences"; inbox "Preferences". These two overlays are never open together (P3). Profile and the preferences page itself no longer link to it or to the inbox (GT D2, D21; part C) |
| `/member/confirm-email` | **Keep** (part C). | member | Email notice on Home, Profile and pending (part B/C) |
| `/member/onboarding` | **Keep** (part C). | member | Automatic redirect; Help answer "How do I place a booking?" may link it (part C decides) |
| `src/app/not-found.tsx` | **Keep, rewritten** (§4.10). Chooses member or public shell from the session. | member / public | Unmatched URLs |
| *(new)* `src/app/(customer)/member/[...missing]/page.tsx` | **New file, no new URL.** Calls `notFound()` so an unmatched `/member/*` URL renders inside the member layout and keeps the navbar. | member | Unmatched `/member/*` URLs |
| `src/app/error.tsx` | **Keep** for public pages, rewritten (§4.11). | public | Route errors outside `/member` |
| *(new)* `src/app/(customer)/member/error.tsx` | **New file, no new URL.** A segment error boundary below the member layout, so the navbar, bell and account menu survive a route error (PUB-H4). | member | Route errors under `/member` |

No route is removed. No proposed screen calls an endpoint that is not already proxied.

---

## 3. Global shell

### 3.1 Navbar

**Job:** move between the three member areas, see whether there is news, reach your account.

Desktop (≥ 768px), one row, 64px tall, sticky:

```
+------------------------------------------------------------------------------------+
| [icon] Renier Express   Home   Orders   Saved addresses          (bell•)  (TM) Test Member v |
+------------------------------------------------------------------------------------+
```

Phone (< 768px), two rows. Row 2 is the nav, still at the top (owner rule). Three items fit at 320px without scrolling; the current horizontal-scroll row is replaced by three equal-width links.

```
+--------------------------------------+
| [icon] Renier Express    (bell•) (TM)|
|--------------------------------------|
|   Home   |   Orders   | Saved addr.  |
+--------------------------------------+
```

Contents, in order:

| Slot | Desktop | Phone | Notes |
| --- | --- | --- | --- |
| Skip link | "Skip to content" (visible on focus) | same | keep |
| Logo | Icon + wordmark on **one line**, links to `/member` | Icon + one-line wordmark at a smaller size; icon only below 360px | Fixes the 100px two-line phone header (V8). Wordmark text uses `--primary-pressed` to clear the one axe failure (V7). |
| Nav | Home, Orders, Saved addresses | same, row 2 | `aria-current="page"` on the exact page; Orders is current for `/member/bookings/*`; Saved addresses for its children |
| Bell | Icon button, red dot when the first page of notifications has an unread item | same | `aria-label` "Notifications" or "Notifications, unread". The dot and the inbox share **one** query (today it fetches twice, shell:bell). |
| Account | Avatar + first name + chevron | Avatar only | Opens the account menu (§3.2) |

Removed from the navbar: **Help** (shell:Help header link, merge verdict; SH-H9; GT D1). Help lives in the account menu for signed-in members at every width, so desktop and phone now match.

Pending members: no nav row at all (shell:MEM-03 one-item nav, delete; the dead `/member/profile` filter in `customer-shell.tsx:57-62`, GT D23, goes with it). The logo still links to `/member`. Bell: see open question Q3.

### 3.2 Account menu

**Job:** reach your account settings, Help, or sign out.

```
Desktop (anchored under the trigger, right-aligned)     Phone (same, full width minus 16px gutters)
+--------------------------------+
| Signed in as                   |
| member@example.com             |
|--------------------------------|
| Your profile                   |
| Notification preferences       |
| Help                           |
|--------------------------------|
| Sign out                       |
+--------------------------------+
```

| Control | Target | Approved | Pending | Notes |
| --- | --- | --- | --- | --- |
| Identity line (text) | n/a | email | email | Rewritten from the name, which the trigger already shows (shell:"Test Member" identity, rewrite; GT D22) |
| Your profile | `/member/profile` | yes | yes | |
| Notification preferences | `/member/notification-preferences` | yes | no (route refuses pending) | Kept: the account menu is where members look for settings, and mobile reaches it from Profile. Never visible together with the inbox "Preferences" (P3). |
| Help | `/help-faqs` | yes | yes | The single Help entry for members |
| Sign out | Confirmation dialog, then `POST /api/auth/logout` | yes | yes | Keep the dialog (mobile confirms, `member_profile_screen.dart:55-62`). Dialog: title "Sign out?", primary "Sign out", secondary "Stay signed in". |

Behaviour kept: Escape closes and returns focus to the trigger; outside click closes; opening the menu closes the inbox and vice versa.

### 3.3 Notification inbox

**Job:** see what changed on your orders and account, and go to it.

Opened by the bell, or by `/member?notifications=open`. Floating panel anchored under the bell on desktop (400px wide, max height viewport minus header minus 16px); on phones it spans the width with 8px insets under the header, with its own scroll and no page-level horizontal overflow.

```
Desktop                                              Phone
+------------------------------------------+         +--------------------------------------+
| Notifications                        [x] |         | Notifications                    [x] |
| Preferences            Mark all as read  |         | Preferences        Mark all as read  |
|------------------------------------------|         |--------------------------------------|
| TODAY                                    |         | TODAY                                |
| • Out for delivery                  [🗑] |         | • Out for delivery              [🗑] |
|   REF-0042 is on its way.                |         |   REF-0042 is on its way.            |
|   10:42 AM                               |         |   10:42 AM                           |
|   Booking confirmed                 [🗑] |         |   Booking confirmed             [🗑] |
|   ...                                    |         |   ...                                |
| YESTERDAY                                |         | EARLIER                              |
|   ...                                    |         |   ...                                |
|            [ Load more ]                 |         |          [ Load more ]               |
|------------------------------------------|         |--------------------------------------|
|                              Clear all   |         |                          Clear all   |
+------------------------------------------+         +--------------------------------------+
```

Structure: header and toolbar stay pinned at the top of the panel, the footer at the bottom, and only the list scrolls.

| Block | Content | Rule |
| --- | --- | --- |
| Header | h2 "Notifications" (focused on open); × icon button, accessible name "Close notifications" | shell:Close notifications, rewrite. Bell, Escape and outside click also close, as the owner requires; the × is the one visible close control. |
| Toolbar | "Preferences" link left; "Mark all as read" right | "Mark all as read" shown only when a loaded item is unread, as mobile does (`member_notifications_screen.dart:272`; shell:Mark all as read, rewrite; SH-H8). Preferences stays (contextual entry). |
| List | Day groups "Today", "Yesterday", "Earlier this week", "Earlier" (mobile `_sectionLabel`). Group labels are visual labels, not headings. | Fixes 20 sibling h2s (SH-H21). |
| Row | Unread dot, title, body (wraps, never truncated: there is no other place to read it), time ("10:42 AM" today, "Oct 15" otherwise, shared date formatter). **The whole row is one link** to the order when `data.orderId` exists, otherwise a button. Activating it marks the item read (`PATCH …/:id/read`), then navigates and closes the panel. | shell:View order, merge; shell:Mark as read (per item), **delete**; SH-H4, SH-H5. Matches mobile `_openNotification`. |
| Row action | One icon button "Delete notification: {title}" at the right edge. Deletes immediately, no dialog: the row disappears, a polite status says "Notification deleted", and focus moves to the next row (or the previous one, or the panel heading when the list is empty). On failure the row comes back and the backend message shows above the list. | shell:Delete, rewrite; SH-H5 dialog delete; SH-H6. Matches mobile swipe-to-delete (`_dismiss`), which also restores on failure. Mobile has no undo and there is no restore endpoint, so there is no Undo. |
| Paging | "Load more" as the last list item when the last page returned 20. Focus moves to the first new row. | shell:Load more, keep. |
| Footer | "Clear all" right, danger text style. Opens a dialog: "Clear all notifications?" / "This deletes every notification, including older ones not loaded yet. This cannot be undone." / danger primary "Clear all" / "Cancel". | shell:Clear all, keep the confirmation (mobile confirms); copy rewritten (review-shell §5, "not shown on this page"). |
| *Removed* | Refresh button | shell:Refresh, **delete**; SH-H7; P4. The list refetches on open and every 60s. (Mobile's pull-to-refresh has no web equivalent and does not need one.) |

States:

| State | What shows |
| --- | --- |
| Loading (first open) | Header and Preferences; three skeleton rows; no Mark all, no Clear all, no Load more |
| Empty | "No notifications yet" and "Booking and delivery updates will appear here." (mobile copy). Toolbar shows Preferences only; footer hidden (P7). |
| Load error | Backend message and one "Try again" button in place of the list (P4: recovery, not a refresh control). Mark all and Clear all hidden. |
| Mutation error | Backend message in an alert above the list; the list stays. |
| Loading more | "Load more" shows a busy state and keeps its size. |
| Long content | Titles and bodies wrap; the list scrolls inside the panel; header, toolbar and footer stay visible. |
| Offline | List stays readable; Mark all, Delete and Clear all are disabled with the offline bar explaining why (§3.4). |

Interaction (owner rules kept): Tab past the last control closes the panel without moving focus away from where the member tabbed to; Escape closes and returns focus to the bell; a pending Clear all dialog is not unmounted by blur or Escape on the panel; Cancel returns focus to "Clear all".

Effect on the busiest state: the paged inbox (FE-SHELL-04-paged, 62 interactive elements) drops to about 20 row links + 20 delete icons + 5 frame controls. If the owner wants fewer tab stops, delete icons can use roving focus within the list (one tab stop for all of them); see Q5.

### 3.4 Offline notice

**Job:** know why changes are blocked.

A slim bar (one line on desktop, at most two on a 320px phone) directly under the navbar, sticky with it, `role="status"`. No close control; it disappears on reconnect.

```
| You're offline. You can look at what's loaded, but you can't book or change anything until you reconnect. |
```

Write entry points (Book a delivery, order actions, address saves, notification mutations, profile saves) are disabled while offline, using one shared "requires connection" button state, so parts B and C get it for free. Read-only navigation stays enabled.

Changed: full-bleed rounded box above the header and the "will not be queued" copy (shell:SHELL-06 status, rewrite; SH-H16; P6); write entry points enabled while offline (shell:SHELL-06 Book a delivery etc., rewrite).

### 3.5 Footer

One footer component on every page (public and member), below the content:

```
Desktop: Renier Express      Delivery guidelines · Terms of Service · Privacy Policy · Support
Phone:   Renier Express
         Delivery guidelines
         Terms of Service
         Privacy Policy
         Support
```

- `<nav aria-label="Information">`. The current page has `aria-current="page"`.
- **Help is not in the footer.** It is in the public header for visitors and in the account menu for members, so it appears once per screen (P3). This rejects the audit suggestion to "add Help to the footer" (pub:guidelines SupportLinks, merge) for that reason; the in-card SupportLinks rows it was meant to replace are deleted anyway.
- Label "Support" instead of "Contact support" while no channel is published (§4.6, Q1).
- The member shell gains this footer (today it has none). That gives members the legal and guideline pages the app shows on Profile, without part C repeating them on the Profile page.

### 3.6 Public header

```
Desktop: [icon] Renier Express                                   Help   [Sign in]
Phone:   [icon] Renier Express                          Help  [Sign in]
```

- Logo: signed out → `/login`.
- "Help" → `/help-faqs` (`aria-current` on Help).
- "Sign in" (outlined button) on Help, document pages, Support and the missing page. Hidden on `/login` itself; on `/register` and `/forgot-password` it stays (it is the escape route). This is the one Sign in link per screen; the Help page body has no Sign in button (owner rule).

### 3.7 Minimal header (account states)

Logo only, no nav, no bell, no account menu. Used by `/account-status/*`. The logo goes to `/` (which resolves to the right place for the session).

---

## 4. Public and account-state pages

All auth and status pages use one card width (480px; Register 560px for the two-column name/phone row on desktop) and one h1 size (V1, V2). Phones: full-width stacked buttons (V9).

### 4.1 Sign in: `/login`

- **Job:** get into your account.
- **First shown:** h1 "Sign in" and the email field.
- **Blocks:** (1) form-level alert (backend message), (2) Email, (3) Password with "Forgot password?" on the label row, right-aligned, and a Show toggle, (4) Sign in, (5) "New to Renier Express? Create an account".
- **Controls:** Email; Password; Show password; Forgot password? (link, carries the typed email, see below); **Sign in (primary)**; Create an account (link).
- **States:** submitting (button busy, fields kept); invalid credentials (backend "Invalid email or password." in the alert, focus to the alert); field errors inline; admin or rider (alert: "This website is for members. Please use the mobile app for admin or rider access."); suspended (redirect to `/account-status/suspended`); backend unreachable (alert with the message; no automatic retry); arrived from an expired session (`returnTo` kept and used after sign-in).
- **Email carry-over:** the typed email is passed to `/forgot-password` in memory across client navigation (a module-level value in the public client bundle), never in the URL and never in `localStorage`/`sessionStorage` (AGENTS.md security rule). A full reload loses it, which is acceptable. Mobile does the same through its route (`login_screen.dart:73`). See Q4.

```
Desktop                                         Phone
+-------------------------------+               +------------------------+
| Sign in                       |               | Sign in                |
| [alert: backend message]      |               | Email                  |
| Email                         |               | [....................] |
| [...........................] |               | Password   Forgot pw?  |
| Password      Forgot password?|               | [..............][Show] |
| [.....................][Show] |               | [      Sign in       ] |
| [         Sign in           ] |               | New to Renier Express? |
| New to Renier Express?        |               | Create an account      |
|   Create an account           |               +------------------------+
+-------------------------------+
```

Removed/changed: Forgot password? moved from between the field and the button to the label row (pub:Forgot password?, move); suspended no longer a dead-end error (PUB-H5).

### 4.2 Create account: `/register`

- **Job:** create a member account, verified by DCPH ID photo or invite code.
- **First shown:** h1 "Create account"; if `?code=`/`?token=` is present, the invite code field is prefilled and a line under the h1 says "Your invite code is filled in."
- **Structure (owner decision 2026-10-19, defect inventory rows 11 and 12):** four steps with a progress bar, Back keeping entries, and a review step with Edit links: (1) Your details, (2) Password with a live rule checklist and a Show/Hide toggle whose label and accessible name switch, (3) Verify membership, (4) Review and submit. This departs from the app's single form. Earlier text, kept for the field rules: one form, no method radio, matching mobile (`register_screen.dart:326`): a photo picker and an optional invite code field in the same "Verify your membership" section. Either is enough; the form error (mobile copy) is "Upload your DCPH ID photo or enter a valid invite code to continue." If both are given, the invite code is used, as in mobile (`register_screen.dart:614`).
- **Blocks:**
  1. Your details: Full name; Mobile number with hint "11 digits, starting with 09"; Email.
  2. Password: Password with the rules as a hint (`aria-describedby`); Confirm password; one "Show passwords" toggle for both.
  3. Verify your membership: "DCPH (Dachshund Club of the Philippines) ID photo" picker; "Invite code (only if you do not have a DCPH ID photo)" with hint "Invite codes: Renier Express on Facebook" (mobile helper text, no URL).
  4. Consent checkbox with Terms and Privacy links (new tab), error shown on the checkbox.
  5. Create account; "Already have an account? Sign in".
- **Photo picker:** one styled drop zone/button "Choose photo". On touch devices only, a second button "Take photo" (camera capture). After choosing: thumbnail, file name, "Remove photo".
- **Controls:** fields above; Show passwords; Choose photo; Take photo (touch only); Remove photo; Invite code; consent checkbox; Terms; Privacy; **Create account (primary)**; Sign in (link).
- **States:** field errors at the field (password mismatch, missing consent, missing verification under the Verify section heading); invite code rejected (backend message on the code field, from `GET /api/auth/invite`); submitting (photo upload then register; button busy); success with photo → `/member` (pending view, part C); success with invite → `/member` → onboarding (part C); **uncertain result** → the form is replaced by a result panel (below); long names wrap.

```
Desktop                                                   Phone
+-----------------------------------------------+         +--------------------------+
| Create account                                |         | Create account           |
| YOUR DETAILS                                  |         | Full name                |
| Full name            Mobile number            |         | [......................] |
| [.................]  [..........]             |         | Mobile number            |
|                      11 digits, starting 09   |         | [......................] |
| Email                                         |         | 11 digits, starting 09   |
| [.........................................]   |         | Email  [...............] |
| PASSWORD                                      |         | Password [.............] |
| Password [.........]  Confirm [.........]     |         | Confirm  [.............] |
| At least 8 characters ...      [ ] Show       |         | [ ] Show passwords       |
| VERIFY YOUR MEMBERSHIP                        |         | VERIFY YOUR MEMBERSHIP   |
| DCPH (Dachshund Club of the Philippines) ID   |         | DCPH ID photo            |
| +-------------------------------------------+ |         | [Choose photo][Take photo]|
| |  [ Choose photo ]   JPG or PNG            | |         | Invite code (only if no  |
| +-------------------------------------------+ |         | DCPH ID photo)           |
| Invite code (only if you have no ID photo)    |         | [......................] |
| [..........]  Invite codes: Renier Express    |         | [x] I agree to Terms ... |
|               on Facebook                     |         | [   Create account     ] |
| [x] I agree to the Terms of Service and ...   |         | Already have an account? |
| [ Create account ]   Already have an account? |         | Sign in                  |
|                      Sign in                  |         +--------------------------+
+-----------------------------------------------+
```

Uncertain result panel (replaces the whole form):

```
| We could not confirm your registration                          |
| Your account may have been created. Sign in to check before     |
| you register again.                                             |
| [ Sign in ]                                                     |
```

Removed/changed: method radios (pub:DCPH ID photo radio, pub:Invite code radio, rewrite → removed; GT C invite flow 9 → 7 steps); native file input (pub:Choose your DCPH ID photo, rewrite; V10); "Take a photo" on desktop (pub:Take a photo, merge; PUB-H10); two Show toggles (pub:Show confirm password, merge); placeholder-only phone format (pub:Mobile number, rewrite); top-banner errors (PUB-H9); DCPH unexplained (PUB-H15); disabled form and duplicate Sign in link on the uncertain result (pub:05 rows, delete; PUB-H6).

### 4.3 Reset password: `/forgot-password`

Three steps on one URL, as in mobile. h1 per step; no repeated headings (PUB-H13).

**Step 1: Request a code**
- **Job:** get a reset code by email. **First shown:** h1 "Reset password", Email (prefilled when carried from Sign in).
- **Controls:** Email; **Send code (primary)**; "Back to sign in" (link).

**Step 2: Set a new password**
- **Job:** enter the code and a new password. **First shown:** h1 "Check your email", then the backend acknowledgement followed by the address: "Sent to name@example.com" (PUB-H11).
- **Controls:** 6-digit code (`inputmode="numeric"`, exactly 6, PUB-H17); New password (rules as hint); Confirm new password; one "Show passwords"; **Set new password (primary)**; "Send a new code" (text button: calls `POST /api/auth/forgot-password` again with the stored email and shows the backend reply, including any cooldown message; busy while sending); "Use a different email" (text link: back to step 1 with the email editable, the mobile label).
- **States:** wrong or expired code (backend message on the code field); weak password (field error); resend succeeded (status "We sent a new code to name@example.com."); resend refused by cooldown (backend message as is).

**Step 3: Done**
- **First shown:** h1 "Password updated", body "Other devices have been signed out." **Controls:** **Sign in (primary)**, carrying the email.

```
Desktop / phone (same single column)
+-------------------------------+   +-------------------------------+   +--------------------------+
| Reset password                |   | Check your email              |   | Password updated         |
| Enter the email you registered|   | If an account exists for that |   | Other devices have been  |
| with. We'll send a 6-digit    |   | email, we sent it a code.     |   | signed out.              |
| code.                         |   | Sent to name@example.com      |   | [        Sign in       ] |
| Email [.....................] |   | 6-digit code [......]         |   +--------------------------+
| [        Send code          ] |   | New password [.........]      |
| Back to sign in               |   | Confirm      [.........]      |
+-------------------------------+   | [ ] Show passwords            |
                                    | [    Set new password     ]   |
                                    | Send a new code               |
                                    | Use a different email         |
                                    +-------------------------------+
```

Removed/changed: "Request a new code" that sent nothing, as a full-width button (pub:Request a new code, rewrite; PUB-H2) → a real resend plus "Use a different email", both as text controls (P2, P5); two Show toggles (pub:Show new password / Show confirm new password, merge); "Back to sign in" as the done action (pub:08 Back to sign in, rewrite → "Sign in"); duplicated "Password updated" notice (PUB-H13); email not carried over (GT C reset 10 → 9 steps).

Note on parity: mobile's "Use a different email" deliberately does not resend (`forgot_password_screen.dart:150`), and relies on the server cooldown. "Send a new code" calls the same endpoint with the same email, so it adds no capability; the backend cooldown still applies.

### 4.4 Help: `/help-faqs`

- **Job:** find an answer quickly.
- **First shown:** h1 "Help" and an index of the sections.
- **Blocks:** (1) index: Getting started, Deliveries, Payments and fees, Account and security (anchor links); (2) each section as h2 with questions as h3 and answers **visible**; (3) task-specific links inside answers stay (e.g. "Reset your password").
- **Controls:** index links; in-answer task links only. No My account or Sign in buttons in the body (owner rule). Help itself is in the header (public) or account menu (member).
- **Copy:** delete "Can I use my existing account?" (website-vs-app framing, P6); "I forgot my password." → "What if I forgot my password?".
- **States:** static content; long content handled by the index (desktop: sticky index column on the left; phone: index list at the top, with no "Back to top" links).

```
Desktop                                                 Phone
+---------------------------------------------------+   +-------------------------+
| Help                                              |   | Help                    |
| +-------------+ +-------------------------------+ |   | On this page            |
| | On this page| | GETTING STARTED               | |   |  Getting started        |
| | Getting     | | How do I place a booking?     | |   |  Deliveries             |
| |  started    | | Answer text visible ...       | |   |  Payments and fees      |
| | Deliveries  | | Why is my account pending?    | |   |  Account and security   |
| | Payments    | | Answer ...                    | |   | GETTING STARTED         |
| | Account and | | DELIVERIES                    | |   | How do I place ...      |
| |  security   | | ...                           | |   | Answer ...              |
| +-------------+ +-------------------------------+ |   | ...                     |
+---------------------------------------------------+   +-------------------------+
```

Removed/changed: 13 collapsed disclosures (pub:Help 13 disclosures, rewrite; PUB-H7); in-card SupportLinks (pub:Help SupportLinks, delete; PUB-H14); public shell for signed-in members (GT D20).

### 4.5 Document pages: `/delivery-guidelines`, `/terms-of-service`, `/privacy-policy`

One template for all three (PUB-H8). Content is the app's text (owner decision of 2026-10-13, item 3); only its presentation changes.

- **Job:** read the rules or the policy.
- **First shown:** h1 and the section index.
- **Blocks:** index; sections as h2; sub-items as h3 with their text visible (Privacy's 13 noun-phrase toggles become h3 + paragraph; Guidelines' 8 questions become h3 + answer); lists as lists. Prohibited items and weight/dimension limits are visible without a click.
- **Controls:** index links; inline links in the text (Terms "Contact" section → Support).
- **States:** static; long content (Terms 3,110px on phone) handled by the index; reading width capped at about 70 characters.

```
Desktop                                         Phone
+---------------------------------------------+ +----------------------+
| Terms of Service                            | | Terms of Service     |
| [index col]  1 ACCEPTANCE OF TERMS          | | On this page         |
|              text ...                       | |  1 Acceptance ...    |
|              2 ELIGIBILITY                  | |  ...                 |
|              text ...                       | | 1 ACCEPTANCE ...     |
+---------------------------------------------+ +----------------------+
```

Removed/changed: guidelines and privacy disclosures (pub:10-guidelines, pub:10-privacy disclosures, rewrite); in-card SupportLinks on all three (pub:… SupportLinks, merge → deleted; footer has them); Terms "Contact support" link now lands on a useful page (pub:10-terms Contact support, rewrite).

### 4.6 Support: `/contact-support`

Owner decision 1: a placeholder until real channels exist, inventing no contact details, and not a dead end. The mobile app lists an email, phone and Viber number (`support_screens.dart:395-441`); the website must not copy them while they do not work.

- **Job:** get to the right help for your problem.
- **First shown:** h1 "Support" and the list of common problems, each with a link that resolves it.
- **Blocks:**
  1. "Find help for your problem": a short list of rows, each a problem and one link:
     - A delivery is late, failed or needs a new date → "Open it from the Orders page" (`/member/orders`; signed out: "Sign in to see your orders").
     - Change or cancel a booking → same link (cancel and reschedule live on the order).
     - Forgot your password → "Reset your password" (`/forgot-password`; signed in: "Change it on your profile", `/member/profile`).
     - Waiting for account approval → "Why is my account pending?" (Help anchor).
     - Packaging, size limits, prohibited items → "Delivery guidelines".
     - Fees and cash on delivery → Help "Payments and fees" anchor.
  2. "Contact channels": **owner decision 7 (2026-10-17): placeholder lorem ipsum text for now**, clearly a placeholder in the prototype and replaced before release. When real channels exist, this block is (a server-side config list of label/value/href). Then it also shows the "When you contact support, include" tips. Until then this block and the tips are absent, and no sentence about their absence is shown (P6).
- **Controls:** the six task links. No primary button: the page is a router, and each row is its own action (P2 applies per view; here there is no single action that serves every visitor).
- **States:** signed in vs signed out changes the order and password link targets; channels present vs absent.

```
Desktop                                              Phone
+--------------------------------------------------+ +---------------------------+
| Support                                          | | Support                   |
| FIND HELP FOR YOUR PROBLEM                       | | A delivery is late,       |
| A delivery is late, failed or needs a new date   | | failed or needs a new date|
|                     Open it from the Orders page>| | Open it from the Orders > |
| Change or cancel a booking                       | | Change or cancel ...      |
|                     Open it from the Orders page>| | Forgot your password      |
| Forgot your password        Reset your password >| | Reset your password >     |
| Waiting for account approval     Why pending?   >| | ...                       |
| Packaging, limits, prohibited items  Guidelines >| +---------------------------+
| Fees and cash on delivery    Payments and fees  >|
+--------------------------------------------------+
```

Removed/changed: "Support contact details are not available yet." (GT D18; review-public §4); tips for a channel that does not exist (review-public §4); black-bordered notice (V6); in-card SupportLinks (pub:10-contact, merge → deleted); footer link relabelled "Support" (pub:Contact support footer, rewrite). Addresses PUB-H1 within the owner's decision; the real fix is Q1.

### 4.7 Registration not approved: `/account-status/rejected`

- **Job:** understand why and leave the account.
- **First shown:** h1 "Registration not approved" and the reason.
- **Blocks:** (1) reason, shown as a tinted notice with a full border (not a left-border accent): the admin's `rejectionReason`, which becomes mandatory with [jmfntla/renier-express#122](https://github.com/jmfntla/renier-express/pull/122) (owner decision 5); older rejections without one use the fallback "Your DCPH membership could not be verified."; (2) account details as in mobile: Email, Status "Not approved"; (3) what next: "To ask about this decision, see Support." (link).
- **Controls:** **Sign out (primary)**: signs out directly, no dialog, then `/login`; Support (link).
- **States:** reason present / absent; long reason wraps.

```
Desktop (480px card, minimal header)            Phone
+---------------------------------------+       +------------------------+
| Registration not approved             |       | Registration not       |
| +-----------------------------------+ |       | approved               |
| | Reason: Your ID photo was blurry. | |       | [reason callout]       |
| +-----------------------------------+ |       | Email  name@ex.com     |
| Email    name@example.com             |       | Status Not approved    |
| Status   Not approved                 |       | To ask about this      |
| To ask about this decision, see       |       | decision, see Support. |
| Support.                              |       | [      Sign out      ] |
| [ Sign out ]                          |       +------------------------+
+---------------------------------------+
```

Removed/changed: footnote-style Sign out (pub:11 Sign out, rewrite → primary); sign-out dialog (pub:11 dialog rows, delete; mobile signs out directly, `account_status_screen.dart:32`); non-actionable fallback copy (review-public §4).

**Rejected in part:** the audit's "Register again" primary action (PUB-H3, pub:11 Sign out). The backend refuses a second registration with the same email ("Email is already registered", `backend/src/modules/auth/auth.service.ts:137`), and the rejected account keeps its email, so the button would lead to a guaranteed error. Mobile offers only Sign out. See Q2.

### 4.8 Account suspended: `/account-status/suspended` (new screen)

- **How a member gets here:** `POST /auth/login` returns 403 "Your account is suspended." only after a correct password for an inactive account (`auth.service.ts:221-222`). The website's `/api/auth/login` maps that backend 403 to `destination: "/account-status/suspended"` instead of a form error. (The admin/rider refusal is a website-side 403 raised after a successful login, so the two are distinguishable without matching message text.) A signed-in member whose account is suspended mid-session gets 401 on the next call (`auth.guard.ts:52`), is sent to Sign in, and lands here on the next sign-in.
- **No session exists**, so the page cannot show the email or a Sign out button (mobile shows both). It renders without calling the backend and clears any stale session cookie. A signed-in active member who opens it is redirected to `/member`.
- **Job:** know that the account is suspended and what to do.
- **First shown:** h1 "Account suspended".
- **Blocks:** body (mobile meaning, website wording): "You can't sign in or book deliveries while your account is suspended. Contact the Renier Express team to resolve it."; Support link.
- **Controls:** **Support (primary link)**; "Sign in with a different account" (link to `/login`).
- **States:** single state.

```
Desktop (minimal header, 480px)                 Phone
+---------------------------------------+       +------------------------+
| Account suspended                     |       | Account suspended      |
| You can't sign in or book deliveries  |       | You can't sign in or   |
| while your account is suspended.      |       | book deliveries ...    |
| Contact the Renier Express team to    |       | [      Support       ] |
| resolve it.                           |       | Sign in with a         |
| [ Support ]                           |       | different account      |
| Sign in with a different account      |       +------------------------+
+---------------------------------------+
```

Removed/changed: unreachable route and sign-in-error-only experience (pub:suspended, rewrite; PUB-H5; GT D28; GT E "Suspended screen MISSING").

### 4.9 Pending approval: handoff to part C

- URL `/member`, rendered for `registrationStatus === "pending"`. Part C designs the content (mobile: status, "What happens next" three steps, registered email, email confirmation banner, automatic status polling; SH-H15, GT D29).
- Shell decisions made here: member shell with **no nav row** (shell:MEM-03 Home, delete); account menu with Your profile, Help, Sign out; footer present; bell per Q3 (recommended: shown, because mobile's pending copy promises "Notifications and profile updates stay available while you wait" and the backend allows `/notifications` for pending members).
- Pending members may also open `/member/profile`, `/member/confirm-email`, Help and the document pages. Every other `/member/*` route still redirects to `/member` (`requirePageSession`), unchanged.

### 4.10 Page not found: `not-found.tsx` and `member/[...missing]`

- **Job:** get back to somewhere useful.
- **First shown:** h1 "Page not found" (the standard page h1 size, not the 51px it renders at today, V1).
- **Signed in (member shell, nav kept):** "Check the address, or go to Home." **Go to Home (primary)** → `/member`.
- **Signed out (public shell):** "Check the address, or sign in to see your deliveries." **Sign in (primary)** → `/login`. Help is in the header.
- An order the member cannot see (`/member/bookings/[id]` 404) is part B's state ("We couldn't find this order" with "Go to the Orders page"); it uses the same layout.

```
Desktop                                         Phone
+---------------------------------------+       +------------------------+
| [member or public header]             |       | [header]               |
| Page not found                        |       | Page not found         |
| Check the address, or go to Home.     |       | Check the address, or  |
| [ Go to Home ]                        |       | go to Home.            |
+---------------------------------------+       | [    Go to Home      ] |
                                                +------------------------+
```

Removed/changed: "Go to orders" as the primary (pub:12-missing Go to orders, rewrite); "Back to website" (pub:12-missing Back to website, delete; PUB-H12; GT D17); body copy that assumed an order was wanted (review-public §4); padding bug and oversized h1 (V1, V2).

### 4.11 Route error: `member/error.tsx` and `error.tsx`

- **Job:** recover from a page that failed to load, without losing the way around.
- **First shown:** h1 "This page could not be loaded".
- **Body:** "Try again. If you were booking or changing something, check the Orders page before you submit it again." (keeps the never-resend-a-write rule). The member boundary sits under the member layout, so the navbar, bell and account menu stay (PUB-H4, P8).
- **Controls:** **Try again (primary)**: calls the boundary's `reset()` after `router.refresh()`, falling back to a full reload; secondary link "Go to Home" (on `/member` itself, "Go to the Orders page" instead, so the escape never reloads the failing page). Public boundary: Try again + "Go to Home" (resolves via `/`).
- **States:** a second failure shows the same page; no automatic retry.

```
Desktop (member shell kept)                     Phone
+---------------------------------------+       +------------------------+
| Home  Orders  Saved addresses  (bell)(TM)     | [header + nav row]     |
| This page could not be loaded         |       | This page could not be |
| Try again. If you were booking or ... |       | loaded                 |
| [ Try again ]  Go to Home             |       | [     Try again      ] |
+---------------------------------------+       | Go to Home             |
                                                +------------------------+
```

Removed/changed: "Go to orders" escape that reloads a failed Orders page (pub:12-error Go to orders, rewrite; PUB-H4); public shell for members (PUB-H4, GT D20).

---

## 5. Verdict coverage

Every delete, merge, move and rewrite verdict in `review-public.md` §1 and in the shell parts (§1.1–1.4, §1.6 and the shell items of §1.10) of `review-shell-home-orders.md`. Home, Orders and guide rows (§1.5, §1.7, §1.8) belong to parts B and C.

### 5.1 review-public.md

| Verdict row | Verdict | Outcome here |
| --- | --- | --- |
| Footer Contact support | rewrite | §3.5, §4.6: relabelled "Support"; page becomes a problem router; channels shown only when real (Q1) |
| Sign in: Forgot password? | move | §4.1: on the Password label row |
| Register: Mobile number | rewrite | §4.2: visible hint |
| Register: Show confirm password | merge | §4.2: one "Show passwords" |
| Register: DCPH ID photo radio | rewrite | §4.2: radio removed, DCPH expanded |
| Register: Invite code radio | rewrite | §4.2: radio removed; optional field as in mobile |
| Register: native file input | rewrite | §4.2: styled picker |
| Register: Take a photo | merge | §4.2: touch devices only, inside the picker |
| Register 05: disabled form | delete | §4.2: result panel |
| Register 05: Already registered? Sign in | delete | §4.2: one Sign in in the result panel |
| Reset 07: Show new / confirm toggles | merge | §4.3: one toggle |
| Reset 07: Request a new code | rewrite | §4.3: real "Send a new code" + "Use a different email" |
| Reset 07: 6-digit code (maxLength 7) | keep with fix | §4.3: exactly 6 digits |
| Reset 08: Back to sign in | rewrite | §4.3: "Sign in" |
| Help: 13 disclosures | rewrite | §4.4: answers visible, index |
| Help: in-card SupportLinks | delete | §4.4: deleted |
| Guidelines: 8 disclosures | rewrite | §4.5 |
| Guidelines: SupportLinks | merge | §4.5: deleted; **"add Help to the footer" rejected**: Help stays once per screen in the header or account menu (§3.5) |
| Privacy: 13 disclosures | rewrite | §4.5: prose |
| Privacy / Terms / Contact: SupportLinks | merge | deleted (footer has them) |
| Terms: Contact support inline | rewrite | §4.5/§4.6: lands on the Support router |
| Rejected: Sign out text button | rewrite | §4.7: primary Sign out. **"Register again" rejected**: backend refuses the same email (Q2) |
| Rejected: dialog Stay signed in / Sign out | delete | §4.7: direct sign-out |
| Pending: Check status | keep | Part C replaces it with polling (GT D29); shell side in §4.9 |
| Suspended: none | rewrite | §4.8: new screen |
| 404: Go to orders | rewrite | §4.10 |
| 404: Back to website | delete | §4.10 |
| Route error: Go to orders | rewrite | §4.11 |
| Copy findings (§4) | n/a | Applied in §4.2–4.11; pending badge copy is part C |
| Visual V1–V15 | n/a | P12 and the card/h1 rules at the top of §4; tokens and type scale are the component phase |

### 5.2 review-shell-home-orders.md (shell parts)

| Verdict row | Verdict | Outcome here |
| --- | --- | --- |
| Header Help (desktop only) | merge | §3.1/§3.2: account menu only, all widths |
| Bell (double fetch) | keep | §3.1: one shared query |
| Account menu identity line | rewrite | §3.2: email |
| Account menu Notification preferences | keep (SH-H9) | §3.2: kept; never visible together with the inbox link (P3) |
| Account menu Help | keep | §3.2: the single member Help entry |
| Sign out + dialog | keep | §3.2 |
| Inbox Close notifications | rewrite | §3.3: × icon |
| Inbox Preferences | keep | §3.3 |
| Inbox Mark all as read | rewrite | §3.3: only when something is unread |
| Inbox View order | merge | §3.3: row is the link and marks read |
| Inbox Mark as read (per item) | delete | §3.3 |
| Inbox Delete (per item) | rewrite | §3.3: icon, no dialog, restore on failure |
| Inbox Refresh | delete | §3.3 |
| Inbox Clear all | keep | §3.3: with confirmation, copy fixed |
| Inbox Load more | keep | §3.3 |
| Delete dialog for one notification | delete | §3.3 (kept for Clear all) |
| Offline status text | rewrite | §3.4 |
| Offline: write entry points enabled | rewrite | §3.4: shared disabled state; parts B and C apply it |
| Pending: one-item nav | delete | §3.1, §4.9 |
| Pending: bell hidden | rewrite | §4.9, Q3 |
| SH-H21 (20 h2s in the inbox) | n/a | §3.3: day labels and row titles are not headings |
| §1.10 shell duplicates (Help ×2; close ×4; Preferences ×2) | n/a | Help once; one visible close; Preferences in two overlays that never coexist |

Mobile check of the inbox verdicts (`member_notifications_screen.dart`): tap marks read then opens the route (`_openNotification`, :243): matches; no per-item mark-read: matches; swipe delete without confirmation, restored by refresh on failure (`_dismiss`, :170): matches; Clear all confirms (:189): matches; Mark all shown only with unread (:272): matches; Load more (:366): matches; day grouping (:382): adopted; pull-to-refresh: replaced by refetch on open and the 60s poll, not by a button.

---

## 6. Open questions for the owner

1. **Support channels (PUB-H1).** The Support page routes members to the right page and shows no channel. Which channels will exist, and when? Until then, may the page say one sentence such as "Phone and email support are not available yet", or should it stay silent as designed? Is "Support" acceptable as the footer label in the meantime?
2. **Rejected members who want to try again.** The rejection reason may tell them to register again, but the backend refuses the same email. Should the reason text avoid that advice, should the backend allow re-registration for rejected accounts (a `renier-express` change, to record in PLAN.md), or is "Sign out" plus Support enough?
3. **Bell for pending members.** Mobile pending has no Notifications tab but says notifications stay available, and the backend allows them. Show the bell to pending members (recommended), or keep it hidden as today?
4. **Email carry-over from Sign in to Reset password.** Designed as in-memory only (lost on reload), to respect the no-storage rule. Acceptable, or is a short-lived `sessionStorage` value for a signed-out visitor's typed email allowed?
5. **Inbox delete with keyboard.** One delete icon per row gives about 40 tab stops on a paged inbox. Accept that, or use roving focus (one tab stop for all delete icons, arrow keys between them)?
6. **Notification preferences entry points.** Kept in both the account menu and the inbox toolbar (never visible together). Confirm, or keep only one?
