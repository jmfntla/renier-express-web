# UI review: signed-in shell, Home, pending, delivery guide, Orders

Scope: FE-SHELL-01..06 (navbar, account menu, sign-out dialog, inbox, paged inbox, delete dialog, offline notice), FE-MEM-01, -01-guide, -02-empty, -02-error, -03, -04, -04-failed, -05, -05-empty.

Evidence: every desktop and phone screenshot under `docs/ui-audit/screenshots/{desktop,mobile}/` for these states was viewed; control lists come from `tests/browser/inventory/desktop/*.aria.yml`; state set-up from `tests/browser/inventory/states.ts:298-505`; metrics from `docs/ui-audit/metrics.json`; mobile reference from `../renier-express/mobile/lib/screens/member/*` and `screens/auth/pending_approval_screen.dart`. `docs/ui-audit/ground-truth.md` did not exist while this was written.

Fixture caveat: notification text ("Your delivery status has changed.", "Delivery update 0") and "Test Recipient / Test delivery address" are fixtures, so copy findings below are about the website's own strings, not those values.

## Verdict in one paragraph

The shell is basically sound (the top nav, bell and account menu are where the owner asked for them), but the screens it holds are lists of everything the code *can* do, not of what a member *needs* to do. Specific problems: on a phone, the Status column is cut off on Home and Orders, which is the column members most need. Home has no "what needs my attention" view. The inbox gives every notification three text buttons and a confirmation dialog, which comes to 62 tab stops for one page of notifications. Home's search box sends the member to another page while they are still typing. The same destinations are linked two or three times on one screen. Visually, there are 17 different font sizes, 9 border radii, hard-coded colours outside the token file, a black-bordered email notice, mismatched table columns, and raw ISO dates.

---

## 1. Control inventory

FE-SHELL-01 (the header) appears in every state. It is listed once, and the per-state tables list only what that state adds. Endpoints are the website's `/api/*` routes, which proxy the backend.

### 1.1 Shell (all member states)

| State | Control (label) | Type | Member job | Route / endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| all | Skip to content | link | Keyboard users skip the header | `#main-content` | keep | Required accessibility affordance. |
| all | Renier Express home (logo) | link | Go home | `/member` | keep | Owner requirement. It duplicates the Home link, but that is a web convention. |
| all | Home | nav link | Overview | `/member` | keep | |
| all | Orders | nav link | Find an order | `/member/orders` | keep | |
| all | Saved addresses | nav link | Manage addresses | `/member/saved-addresses` | keep | |
| all (desktop only) | Help | link | Get help | `/help-faqs` | **merge** | **Duplicate:** the same link is in the account dropdown (`customer-shell.tsx:83` and `:125`). CSS hides it on phones (`globals.css:778`), so desktop and phone already differ. Keep it in the dropdown only, or keep it in the header only and show it on phones too. Pick one. |
| approved | Notifications / Notifications, unread (bell) | button | See updates | `GET /api/customer/notifications?limit=20&offset=0` (fetched twice: once for the dot, `unread-indicator.tsx:45-54`, and again by the inbox, `inbox.tsx:24-31`) | keep | Owner requirement. Use one query for both. |
| all | Account (avatar + name + ⌄) | button | Open account menu | — | keep | |

### 1.2 Account menu, sign-out (FE-SHELL-02, -03)

| State | Control | Type | Member job | Route / endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| SHELL-02 | "Test Member" (identity line) | text | Confirm which account | — | **rewrite** | On desktop it repeats the name shown on the trigger 1 cm above (screenshot desktop/FE-SHELL-02). Show the email instead, which says which account is signed in. |
| SHELL-02 | Your profile | link | Edit profile | `/member/profile` | keep | |
| SHELL-02 | Notification preferences | link | Change channels | `/member/notification-preferences` | keep | **Duplicate** of the inbox's "Preferences". This one is acceptable because the inbox link is contextual, but see SH-H9. |
| SHELL-02 | Help | link | Get help | `/help-faqs` | keep | Keep this one if the header Help is removed (see 1.1). |
| SHELL-02 | Sign out | button | End session | Opens dialog | keep | |
| SHELL-03 | Stay signed in | button | Cancel | Closes dialog | keep | |
| SHELL-03 | Sign out | button | Confirm | `POST /api/auth/logout` | keep | The mobile app also confirms (`member_profile_screen.dart:55-62`). |

### 1.3 Notification inbox (FE-SHELL-04, -04-paged, -05)

| State | Control | Type | Member job | Route / endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| SHELL-04 | Close notifications | text button | Dismiss panel | — | **rewrite** | There are four ways to close the panel: the bell toggle, Escape, an outside click, and this button. It is the longest label in the header row. Replace it with an icon "×" button with `aria-label="Close notifications"`. The owner's row layout still holds. |
| SHELL-04 | Preferences | link | Change channels | `/member/notification-preferences` | keep | Contextual. It duplicates the account menu link (see above). |
| SHELL-04 | Mark all as read | text button | Clear unread state | `PATCH /api/customer/notifications/read/all` | **rewrite** | It stays enabled when nothing is unread (`inbox.tsx:74` only checks `!items.length`). The mobile app hides it unless something is unread (`member_notifications_screen.dart:272`). |
| SHELL-04 | View order (per item, only when `data.orderId`) | link | Open the order the update is about | `/member/bookings/:id` | **merge** | Make the whole notification row the link, and mark it read on open, as mobile does (`_openNotification`, `member_notifications_screen.dart:243-254`). Today, opening an order leaves the notification unread. |
| SHELL-04 | Mark as read (per unread item) | text button | Mark one read | `PATCH /api/customer/notifications/:id/read` | **delete** | Mobile has no such button, because opening marks the item read. It is half of the 40 extra tab stops in the paged state. |
| SHELL-04 | Delete (per item) | text button | Remove one | Opens confirm dialog | **rewrite** | Make it a small icon button at the row's right edge, with no confirmation dialog. Mobile swipe-deletes with no confirmation (`_dismiss`, `member_notifications_screen.dart:170-187`). A confirmation on a disposable notification is friction. |
| SHELL-04 | Refresh | secondary button | Reload | refetch of `GET …/notifications` | **delete** | The inbox already polls every 60 s (`inbox.tsx:30`) and refetches on open. This is the heaviest button in the panel, and it does the least. |
| SHELL-04 | Clear all | text button | Delete all | Opens confirm dialog → `DELETE /api/customer/notifications` | keep | Destructive and bulk, so keep the confirmation (mobile also confirms). |
| SHELL-04-paged | Load more | secondary button | See older | `GET …?limit=20&offset=20` | keep | It works. It could later load on scroll. |
| SHELL-05 | Cancel | button | Abort delete | Closes dialog | keep (Clear all only) | |
| SHELL-05 | Delete notification / Delete all notifications | button | Confirm delete | `DELETE /api/customer/notifications/:id` or `DELETE /api/customer/notifications` | **delete** for a single item, keep for Clear all | See Delete above. |

**Why FE-SHELL-04-paged has 62 interactive elements:** 16 belong to the page and shell (logo, 3 nav links, Help, bell, Account, skip link, 4 filters, search, Book a delivery, Previous, Next). 6 belong to the inbox frame (Close, Preferences, Mark all as read, Load more, Refresh, Clear all). The remaining 40 are 20 unread notifications × (Mark as read + Delete). The aria snapshot `FE-SHELL-04-paged.aria.yml` lists them. A keyboard user has to tab through 40 buttons to reach Load more. On the phone screenshot (mobile/FE-SHELL-04-paged) only about 2.5 notifications fit on screen, because each card is about 215 CSS px tall and the action links make up a third of that. After the changes above, the same page has 20 row links + 20 icon buttons. Moving delete to a per-row menu or roving tabindex would leave 20 tab stops plus a few for the frame.

### 1.4 Offline notice (FE-SHELL-06)

| State | Control | Type | Member job | Route | Verdict | Reason |
|---|---|---|---|---|---|---|
| SHELL-06 | (status) "You are offline…" | status text | Know writes are blocked | — | **rewrite** | It sits above the header as a full-bleed box with rounded corners touching the viewport edges, and on a phone it is 3 lines / ~150 CSS px tall (mobile/FE-SHELL-06). Make it a slim sticky bar. Shorten the copy (see §5). |
| SHELL-06 | Book a delivery, filters, search, Previous/Next | — | — | — | **rewrite** | All stay enabled while offline. "Book a delivery" leads into a form that cannot be submitted. Disable it, or show inline "offline" on write entry points. |

### 1.5 Home (FE-MEM-01, -01-guide, -02-empty, -02-error)

| State | Control | Type | Member job | Route / endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| MEM-01* | + Book a delivery | primary button link | Start a booking | `/member/bookings/new` | keep | The one primary action, correctly placed. |
| MEM-01 | Confirm email | text link in notice | Verify email | `/member/confirm-email` | keep, **rewrite** container | The notice has a near-black 1 px border because `.notice` declares `border: 1px solid;` with no colour, so it uses the text colour (`globals.css:960-967`). It is the visually loudest element on Home (desktop/FE-MEM-01). Give it a variant (info). |
| MEM-01* | Find an order (search) | searchbox | Find an order | Navigates to `/member/orders?search=` 250 ms after typing pauses (`member-dashboard.tsx:20-28`) | **rewrite** (or delete) | It moves the member to another page in the middle of typing. A pause after "REF" opens Orders. It duplicates the Orders page search. On a phone the input is 150 px wide and the placeholder is cut to "Reference, reci" (mobile/FE-MEM-01 and -02-empty; `globals.css:810-812`, where `flex-basis:150px` overrides `width:100%`). Make it a `<form>` that submits on Enter or with a button, and hide it when the member has 0 orders (FE-MEM-02-empty). |
| MEM-01 | Ongoing orders → View all orders | text link | See ongoing orders | `/member/orders?view=active` | **rewrite** | The label is wrong: it opens the *Ongoing* filter, not all orders. Rename it to "View ongoing orders". |
| MEM-01 | REF-00x (per row) | text link | Open order | `/member/bookings/:id` | **rewrite** | It is the only clickable thing in a 120 px-tall row, and on a phone it is the only way in. Make the whole row or card the target, and add a "Track" action on moving orders, as the mobile card does (`member_home_screen.dart:465-479`). |
| MEM-01 | "Ongoing orders: scrollable table" | focusable group (tabIndex 0) | Scroll the table | — | **rewrite** | On a phone it hides the Status column off-screen with no scroll cue (mobile/FE-MEM-01 shows Order, Recipient, Delivery date and no status). Use stacked cards below 768 px. |
| MEM-01 | Recent orders → View all orders | text link | See all orders | `/member/orders` | **merge** | **Duplicate:** a second identical "View all orders" link on the same screen, which also duplicates the Orders nav link. Keep one "View all orders" at the bottom of the activity area. |
| MEM-01-guide | How to book and track a delivery | text link | Reopen the guide | `/member/onboarding` | **move** | It floats between the heading and the search with no container (desktop/FE-MEM-01-guide). Move it into the empty-state card (it is shown only to members who skipped the guide), or into Help. |
| MEM-02-empty | (empty state) "No orders yet" | text | — | — | **rewrite** | A 400 px card with a box icon and no action inside it. "Book a delivery" is at the top right. Put the CTA in the card, as the Orders empty state does (`orders-list.tsx:144-148`), and drop the search box above it. |
| MEM-02-error | Try again | text button | Retry | refetch `GET /api/customer/bookings?limit=200&offset=0` | keep, **rewrite** copy | The copy says "could not be refreshed" on a first load that never succeeded, and it hides the backend message that the Orders page shows (`member-dashboard.tsx:62-66` vs `orders-list.tsx:114-120`). |

### 1.6 Pending approval (FE-MEM-03)

| State | Control | Type | Member job | Route / endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| MEM-03 | Home (only nav item) | nav link | — | `/member` | **delete** | A one-item nav whose only item is the current page. The filter at `customer-shell.tsx:58-62` also references `/member/profile`, which is not in `items` (dead condition). |
| MEM-03 | Help, Account | link, button | Get help, profile, sign out | as shell | keep | |
| MEM-03 | Check status | secondary button | Learn if approved | `GET /api/auth/session` then `router.refresh()` | keep | The only action. The page gives no timeline and no next step (see §3). |
| MEM-03 | (bell) | — | — | hidden (`customer-shell.tsx:86`) | **rewrite** | Mobile tells pending members "Notifications and profile updates stay available while you wait" (`pending_approval_screen.dart:121-123`). The website hides the bell, so the approval notice can't be seen here. |

### 1.7 Delivery guide (FE-MEM-04, -04-failed)

| State | Control | Type | Member job | Route / endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| MEM-04 | Book a delivery | primary button | Finish guide and book | `POST /api/customer/me/onboarding/complete` → `/member/bookings/new` | keep | |
| MEM-04 | Go to Home / Continue to your page | secondary button | Finish guide | same POST → `returnTo` | **rewrite** | "Continue to your page" (`member-onboarding.tsx:103`) is vague. Use "Done" or name the destination. |
| MEM-04-failed | Continue without saving | text link | Skip after failure | `/member?onboarding=later` | keep | |
| MEM-04-failed | Book a delivery / Go to Home (retry) | buttons | Retry | same POST | **rewrite** | The alert says "Try again" but there is no Try again control. The member has to guess that the original buttons retry. There are three exits for one decision. |

### 1.8 Orders (FE-MEM-05, -05-empty; also the base page under SHELL-02..06)

| State | Control | Type | Member job | Route / endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| MEM-05 | All / Ongoing / Delivered / Cancelled | toggle buttons inside `<nav>` | Filter | `?view=` URL; Ongoing/Delivered/Cancelled filter the 200 most recent orders on the client (`orders-list.tsx:37-61`) | keep, **rewrite** | They are 52 px-tall bordered buttons, the same weight as primary actions, and they wrap to 2 rows on a phone (mobile/FE-MEM-05: "Cancelled" alone on line 2). Use a compact segmented control or tabs. `returned_to_sender` (`bookings.ts:70`) has no filter, so returned orders appear only under All. Use `role="group"`, not `<nav>`. |
| MEM-05 | Search orders | searchbox | Find by reference/recipient/address | `GET /api/customer/bookings?limit=20&offset=&search=` | keep | It works. Its label is visually hidden while the Home search has a visible label, which is inconsistent. |
| MEM-05 | REF-xx (per row) | link | Open order | `/member/bookings/:id` | **rewrite** | Same as Home: make the whole row the target, and use cards on a phone (Status column hidden, mobile/FE-MEM-05). |
| MEM-05 | Previous / Next + "Page 2" | buttons | Page | `?offset=` | keep, **rewrite** | The total is known (45), but the page says "Page 2" instead of "Page 2 of 3". Show "21–40 of 45". |
| MEM-05-empty | Book a delivery (in empty card) | primary button | Start first booking | `/member/bookings/new` | keep | The button touches the paragraph above it (no gap: `globals.css:733` sets `margin:0 auto`). |
| MEM-05-empty | Filters, search, "0 orders", Previous/Next (both disabled), "Page 1" | — | — | — | **delete** in this state | 9 controls with nothing to act on (desktop/FE-MEM-05-empty: filters, search, "0 orders", two disabled 52 px buttons). Hide the filters, search and pagination when total = 0 and no filter is applied, and hide the pagination whenever there is only one page. |

### 1.9 Verdict counts

Counting distinct controls (a per-row control counts once): **keep 22**, **rewrite 17**, **merge 3**, **move 1**, **delete 6** (Mark as read per item, Refresh, single-item delete confirm, pending one-item nav, search/filters/pagination on an empty Orders page, Home search on 0 orders).

### 1.10 Duplicates on a single screen

| Screen | Same action reachable from |
|---|---|
| Every page (desktop) | Help: header link + account dropdown. |
| Every page | Home: logo + Home nav (acceptable). |
| Inbox open | Close: bell + "Close notifications" + Escape + outside click. Preferences: inbox link + account dropdown. |
| Home | All orders: "View all orders" ×2 + Orders nav. Order search: Home search box and the Orders page search, which the Home box navigates to. |
| Guide (failed) | Leave: Continue without saving + Go to Home (same destination, `/member` vs `/member?onboarding=later`). |
| Guide → Home | Book a delivery appears on the guide and again at the top of Home (acceptable, different moments). |

---

## 2. Heuristic evaluation (Nielsen)

Severity: 0 = not a problem, 1 = cosmetic, 2 = minor, 3 = major, 4 = catastrophe.

| ID | Heuristic | State(s) | Evidence | Finding | Sev |
|---|---|---|---|---|---|
| SH-H1 | Visibility of system status | MEM-01, MEM-05 (phone) | mobile/FE-MEM-01.jpg, mobile/FE-MEM-05.jpg; `order-table.tsx:20,43-47`; `globals.css:456-458,820-826` | On a phone the Status column is pushed off-screen in a horizontally scrolling table with no visible cue. A member looking at Home or Orders on a phone **cannot see whether any order is out for delivery**. | 4 |
| SH-H2 | Match with real world / recognition | MEM-01 | desktop/FE-MEM-01.jpg; `member-dashboard.tsx:30-33,79-95` | Home lists ongoing orders in backend order with only date and status. Nothing surfaces orders that need the member (failed attempt, rescheduled, out for delivery today), and there is no ETA or Track action. The mobile card has a Track button (`member_home_screen.dart:465-479`). Home does not answer "what do I need to do?". | 3 |
| SH-H3 | User control and freedom | MEM-01, -01-guide | `member-dashboard.tsx:20-28` | Typing in "Find an order" navigates away after a 250 ms pause. Focus jumps to a different page mid-entry, and Back returns to an empty Home search. | 3 |
| SH-H4 | Aesthetic and minimalist design | SHELL-04-paged | `inbox.tsx:99-123`; metrics.json (62 interactive); mobile/FE-SHELL-04-paged.jpg | Three text actions per notification, 40 extra tab stops, about 2.5 items per phone screen. | 3 |
| SH-H5 | Consistency and standards (parity) | SHELL-04 | `inbox.tsx:100-104` vs `member_notifications_screen.dart:243-254` | Opening an order from the inbox does not mark the notification read. On mobile, a tap opens it and marks it read. The unread dot stays on until the member also presses "Mark as read". | 3 |
| SH-H6 | Error prevention / efficiency | SHELL-05 | `inbox.tsx:115-122,159-198`; desktop/FE-SHELL-05.jpg | A full modal confirmation to delete one notification. Mobile deletes on swipe with no confirmation. | 2 |
| SH-H7 | Aesthetic and minimalist design | SHELL-04 | `inbox.tsx:139-147` | A Refresh button in a panel that already polls every 60 s and refetches on open. | 2 |
| SH-H8 | Consistency and standards | SHELL-04 | `inbox.tsx:71-78` vs mobile `:272` | "Mark all as read" stays enabled with nothing unread. | 1 |
| SH-H9 | Consistency and standards | all, desktop | `customer-shell.tsx:83-85,125-127`; `globals.css:778-781` | Help appears twice on desktop and once on a phone. Notification preferences appears twice when the inbox is open. | 1 |
| SH-H10 | Match between system and real world | MEM-01 | `member-dashboard.tsx:79-87` | "View all orders" under Ongoing opens the Ongoing filter, so the label is wrong. | 2 |
| SH-H11 | Visibility of system status | MEM-05 | `orders-list.tsx:156-174`; desktop/FE-MEM-05.jpg | "Page 2" with no total, although the total (45) is shown above. | 1 |
| SH-H12 | Aesthetic and minimalist design | MEM-05-empty, MEM-02-empty | desktop/FE-MEM-05-empty (base of FE-SHELL-02.jpg); desktop/FE-MEM-02-empty | Empty pages show filters, search, "0 orders" and two disabled pagination buttons. Home empty shows a search box with nothing to search. | 2 |
| SH-H13 | Help users recover from errors | MEM-02-error | `member-dashboard.tsx:61-67`; desktop/FE-MEM-02-error.jpg | "Orders could not be refreshed." on a first load, and the backend message is dropped. The rest of the page is blank below a working search box. | 2 |
| SH-H14 | Help users recover from errors | MEM-04-failed | `member-onboarding.tsx:80-87`; desktop/FE-MEM-04-failed.jpg | The alert says "Try again" with no Try again control. | 2 |
| SH-H15 | Visibility of system status (parity) | MEM-03 | `pending-approval.tsx:15-46`; `customer-shell.tsx:86`; mobile `pending_approval_screen.dart:81-147` | The pending page has one sentence and one button. Mobile has "What happens next" (3 steps), the registered email and status, and says notifications stay available. The website hides the bell. Help content already states approval "typically takes 1–2 business days" (`support-pages.ts:314`), but the pending page does not say so. | 3 |
| SH-H16 | Error prevention | SHELL-06 | mobile/FE-SHELL-06.jpg; `connectivity.tsx:21-23` | Offline, every write entry point stays enabled and the notice scrolls away with the page. | 2 |
| SH-H17 | Recognition rather than recall | MEM-01, MEM-05 | `order-table.tsx:39-41`; screenshots | Dates are raw ISO "2026-10-02". The inbox uses "Sep 1, 2026 at 8:00 AM" and mobile uses "MMM d". Members have to decode the format, and two formats appear in one view (Orders + inbox). | 2 |
| SH-H18 | Flexibility and efficiency | MEM-01, MEM-05 | `order-table.tsx:26-33` | Only the reference code is clickable. Rows are about 120 px tall and the target is about 90×20 px. | 2 |
| SH-H19 | Consistency and standards | MEM-04 (phone) | mobile/FE-MEM-04.jpg; `member-onboarding.tsx:41-43`; `globals.css:43-50` | The heading focused on mount shows the browser's default blue focus rectangle. The custom teal ring covers only `a`/`button`. It looks like a rendering bug. | 1 |
| SH-H20 | Match between system and real world | MEM-05 | `orders-list.tsx:87-99`; `bookings.ts:70,75-80` | No filter for returned orders. Delivered/Cancelled silently cover only the 200 most recent orders. The page does say so when there are more than 200, which is good. | 1 |
| SH-H21 | Consistency and standards | SHELL-04, -05 | `inbox.tsx:84,90` | Every notification title and the empty state are `<h2>`, the same level as the panel title "Notifications". That produces 20 h2s in the paged state, and the hierarchy is flat for screen-reader heading navigation. | 1 |

---

## 3. Information architecture

**Does Home answer "what is happening with my deliveries and what do I need to do?"** Only half of it. It answers "what orders exist" with two near-identical tables (Ongoing, Recent). It never answers "what do I need to do": failed attempts, reschedules and out-for-delivery orders are not prioritised, there are no ETAs, no Track action and no rating prompt for delivered orders. The greeting and the "Delivery overview" h1 take the top 150 px. On desktop, the email notice (FE-MEM-01) then takes the next 210 px with a heavier border than anything else. The first order row starts about 970 px down on a 1058 px page.

**What a member sees by order count:**

- **0 orders** (FE-MEM-02-empty, FE-MEM-05-empty): Home shows a greeting, h1, Book button, a search box with nothing to search, and a 400 px empty card with no action in it. Orders shows 4 filters, a search box, "0 orders", an empty card with a Book button, and two disabled pagination buttons. Most of what is on screen cannot be used.
- **1 active order**: "Ongoing orders (1)" with a one-row table, then a "Recent orders" panel holding a ~220 px empty state, "No finished orders yet", with an icon. That empty Recent panel is noise. The one thing the member cares about (where is it, when will it arrive) needs a click into the reference link. On a phone the status cannot be seen at all (SH-H1).
- **Many orders**: Ongoing shows the first 5 (`PREVIEW_SIZE`, `member-dashboard.tsx:14`) in backend order, not by urgency or delivery date. The count shows "(n+)" past 200. Recent shows 5 finished orders. Home fetches up to 200 orders every 60 s (`recent-orders.ts:12-23`) to show 10 rows.

**Shown but not actionable:** greeting; "Recent orders" (finished orders, view-only); status badges (no next step); the Home search on 0 orders; the "Pending Verification" badge on the pending page (it says the same thing as the h1); the pending one-item nav; disabled pagination; "0 orders".

**Does Orders support finding an order?** Mostly. Server-side search on reference, recipient and address works and is debounced in place. Weak points: the filters are client-side over the 200 most recent orders, with no Returned filter; there is no sort; dates are ISO; the row target is tiny; pagination has no total; and on a phone the status is invisible. The Home search does not help, because it moves the member here mid-typing.

**Pending state (FE-MEM-03)**: this is a dead end. The page has a badge, a heading, one sentence and a "Check status" button. There is no timeline (Help already says 1–2 business days), no "what happens next" (mobile has three steps), no link to the profile (mobile says profile updates stay available), and no bell.

**Delivery guide (FE-MEM-04)**: the content is fine and short, but it is a wall of muted grey text in grey boxes. On a phone it is 1242 px tall for three tips. Step 3 describes the UI ("The notification bell opens updates over your current page") instead of a member task.

---

## 4. Visual design

**Hierarchy**
- The email confirmation notice is the strongest element on Home. It has a near-black 1 px border because `.notice` sets `border: 1px solid;` with no colour, so it falls back to `color` (#3d2424) (`globals.css:960-967`; desktop/FE-MEM-01). Every other card uses `--border` #f0e8e8.
- Filter chips on Orders use `.button.secondary` (`orders-list.tsx:92`): 52 px tall (`globals.css:91`), 0.95rem bold, heavier than the page's real actions. On a phone they wrap to two rows.
- Inbox: "Refresh" is the only bordered button in the panel (`inbox.tsx:142`) while important actions are underlined text, so the hierarchy is inverted.
- Destructive confirmations ("Sign out", "Delete notification") use the same primary red as "Book a delivery". There is no danger variant.

**Typography scale** (body 15 px; rem = 16 px, so most "small" UI is *smaller than body*): font sizes in this area are 0.72rem (avatar, `:375`), 0.73rem (table th, `:665`), 0.75rem (badge, `:1106`; inbox close at ≤360 px), 0.76rem (address, `:688`), 0.8rem (account trigger `:364`, phone nav `:790`, time `:1423`, phone Book button `:801`), 0.82rem (dropdown items `:411`), 0.83rem (table `:658`), 0.85rem (header Help `:229`, identity `:402`, text-link `:985`, notification body `:335`, empty text `:705`, pagination `:1389`), 0.86rem (nav `:189`, notice `:965`), 0.88rem (greeting `:427`), 0.9rem (inputs `:923`), 0.95rem (button `:98`, notification title `:331`), 1.05rem (empty h3 `:701`), 1.1rem (guide h2 `:1299`), 1.15rem (brand `:74`), 1.2rem (h2 `:33`), 1.4rem (inbox h2 `:292`), plus two h1 rules (`:28` clamp 2–3.5rem and `:709` clamp 1.75–2.4rem). That is **17 sizes between 11.5 px and 22 px**, several only 0.01–0.03rem apart. Nav links (13.8 px, secondary colour) and table text (13.3 px) are smaller than body copy, while the h1 is about 38 px. A scale of 4–5 steps (12/14/15/18/24/32) would cover all of these.

**Spacing and shape**
- Border radii: 6 px (`:410`), 10 px (inputs `:918`, notice `:963`), 12 px (`--radius-sm`, panels `:433,445,652`, dropdown `:390`), 14 px (guide steps `:1283`), 16 px (`--radius-md`, inbox `:280`), 20 px (dialog `:1499`), 24 px (account trigger `:362`), 99 px (badge), 50%. That is 9 values, and only 3 of them are tokens.
- Panel padding: 20/24 (`.dashboard-search` `:431`), 22/24 (`.activity-panel > .page-heading` `:449`), 16/24 (table cells `:670`), 24 (`.card`), 20 (inbox `:279`), 16/12 (notification `:323`), 28 (dialog `:1500`), 60/24/68 (empty `:693`), 48/24 (empty-panel `:731`). The `--space-*` tokens (`tokens.css`) are never used in these rules.
- Vertical rhythm: 24 px `section-gap`, 24 px `page-heading` margin, 20 px filter margin, 20 px result-summary margin, 16 px notice margin. The search card and table panel on Home are 38 px apart (desktop/FE-MEM-01) while the heading-to-notice gap is 36 px.
- The empty-state "Book a delivery" touches the paragraph above it (desktop/FE-SHELL-02 base; `globals.css:733`).

**Alignment**
- The two Home tables have different column positions (Recipient header at x≈386 in Ongoing and x≈418 in Recent; Status at 1533 vs 1603 in desktop/FE-MEM-01) because each auto-sizes. Use a fixed `table-layout` or shared column widths.
- On wide screens the Recipient column takes 42% (`globals.css:678`) and is mostly empty, which pushes Delivery date and Status about 1100 px away from the reference.
- On a phone, the "Book a delivery" button under the h1 is left-aligned at 44 px tall while every other button is 52 px.

**Brand colour**
- Tokens come from `design_tokens.dart`, which is correct, but this area hard-codes colours outside them: `.notice.danger` #fff2ef/#912d25/#eec5bd (`:968-972`), `.status-badge.pending` #fcf0d8/#73500e (`:1113-1116`), even though `--status-pending` exists, `.status-badge.approved` #e8f4ef/#25634f, `.field-error` #a02923, dialog backdrop #21191380, panel shadows #382a2426/#382a241a, while `--shadow` exists.
- Status badges use `text-transform: capitalize` (`:1107`), so "Out For Delivery" and "Pending Verification" are Title Case while every other string is sentence case.

**Desktop vs phone**
- Phone: Status column lost (SH-H1); Home search input 150 px (`globals.css:810-812`); filters wrap; Help disappears from the header; the offline notice takes about 150 CSS px; the inbox covers the nav row, which is acceptable.
- The phone nav is a horizontally scrolling row (`globals.css:782-788`) with three items, which fits. The owner requirement (nav stays at the top) is met.

**Dead or duplicated CSS** (a maintenance smell that makes the inconsistency worse): `.order-row`, `.order-reference`, `.summary-grid`, `.summary-card`, `.booking-banner`, `.nav-icon` and `.workspace-body` are not referenced in `src/`. `.notification-bell` is declared twice (`:232`, `:258`), `.unread-indicator` twice (`:255`, `:1368`), and `.notification.unread` (4 px border, `:1416`) is overridden by the inbox rule (3 px, `:326`).

---

## 5. Copy findings (AGENTS.md "Member-facing copy")

| Where | Text | Problem | Suggest |
|---|---|---|---|
| `member-dashboard.tsx:38-40` | "Good morning, Test" | Decorative subtitle. The rule bans decorative subtitles. The mobile app has a greeting, but the website rule is stricter. | Delete. |
| `member-dashboard.tsx:41` | "Delivery overview" | Not a task heading. | "Your deliveries". |
| `member-dashboard.tsx:63` | "Orders could not be refreshed." | Wrong on a first load. Drops the backend message (the rule says to show it). | "Your orders could not be loaded. {message}" + Try again. |
| `member-dashboard.tsx:126` | "View all orders" (under Ongoing) | Misleading destination. | "View ongoing orders". |
| `onboarding steps`, `member-onboarding.tsx:28,32` | "check Orders before trying again", "Open Orders for delivery updates" | The rule says to write "the Orders page". | "check the Orders page…", "Open the Orders page…". |
| `member-onboarding.tsx:32` | "The notification bell opens updates over your current page." | Describes the UI, not a task. | "Updates about your orders appear under the bell at the top right." |
| `member-onboarding.tsx:82` | "We could not save that you have read this guide. Try again, or continue for now." | Refers to a "Try again" that doesn't exist. Awkward phrasing. | "We could not save your progress. [Try again] or [Continue without saving]." |
| `member-onboarding.tsx:103` | "Continue to your page" | Vague. | "Done" or "Continue to {page name}". |
| `pending-approval.tsx:16-19` | "Pending verification" badge + "Registration submitted" + "Your DCPH membership is being reviewed. Booking access will open after approval." | The badge repeats the h1. There is no timeline or next step, though Help already gives one. | H1 "Your account is awaiting approval". Body: "Approval usually takes 1–2 business days. We'll notify you here and by email." Add a "What happens next" list. |
| `connectivity.tsx:22` | "Changes cannot be sent and will not be queued. Reconnect to refresh." | "queued" is developer language. | "You're offline. You can view what's loaded, but you can't book or change orders until you reconnect." |
| `inbox.tsx:64` | "Close notifications" | Verbose visible label. | Icon "×" with this as the accessible name. |
| `inbox.tsx:172` | "This deletes all your notifications, including ones not shown on this page." | It is a panel, not a page. | "…including older ones not loaded yet." |
| `orders-list.tsx:141` | "No bookings match this search or filter." | Mixes "bookings" and "orders" on the Orders page. | "No orders match…". |
| `order-table.tsx:18` | "Recipient / delivery address" | A slash header for a stacked cell. | "Recipient". The address already sits under the name. |
| `order-table.tsx:45` + `globals.css:1107` | "Out For Delivery", "Returned To Sender" | Raw enum with underscores replaced and Title Case applied by CSS. | Use a label map, sentence case (mobile has `formatStatusLabel`). |
| `delivery-estimate.tsx:9-13` | "Model estimate" / "Standard estimate" | Exposes the ML/rule source (xgboost vs rule_based), which means nothing to a member. | Drop the source. Keep "Calculated at 10:42 AM". |

---

## 6. Top 10 changes, ranked by member impact

1. **Phone order lists as cards, with status visible** (Home + Orders). Below 768 px, replace `OrderTable` with stacked cards (reference · recipient · formatted date · status badge · whole-card link). Fixes SH-H1 (sev 4) and SH-H18.
2. **Make Home an action list.** Above the tables, show a "Needs your attention" group: failed attempt, rescheduled, out for delivery today with ETA, delivered and not yet rated. Sort ongoing orders by urgency, then delivery date. Add a Track action on moving orders. Delete the greeting. Collapse "Recent orders" when it is empty. Fixes SH-H2.
3. **Notification rows become a single link that marks read and opens the order.** Delete per-item "Mark as read", delete Refresh, turn Delete into an icon button with no confirmation (keep the confirmation for Clear all), and hide "Mark all as read" when nothing is unread. This takes the paged state from 62 interactive elements to about 40, about 22 with roving tabindex. Fixes SH-H4–H8.
4. **Stop the Home search from navigating mid-typing.** Submit on Enter or a button, give it full width on a phone, and hide it when the member has 0 orders. Fixes SH-H3 and the 150 px input.
5. **Rebuild the pending page from the mobile content.** Timeline (1–2 business days), "What happens next", registered email, a profile link and the bell. Remove the one-item nav. Fixes SH-H15.
6. **Empty states with one action and no dead controls.** Hide the filters, search, "0 orders" and pagination on an empty Orders page. Put "Book a delivery" inside the Home empty card. Fixes SH-H12.
7. **One type scale and one radius and spacing set, as tokens.** Reduce the 17 font sizes to about 5 and the 9 radii to 3, and use `--space-*`. Give `.notice` a default border colour (fixes the black email box). Replace hard-coded colours with tokens. Delete the dead CSS.
8. **Human dates and status labels.** "Oct 2" / "Thu, Oct 2" in tables (shared formatter with the inbox), and a sentence-case status label map instead of `replaceAll("_"," ")` + CSS capitalize. Fixes SH-H17.
9. **Fix error and recovery copy.** Home load error with the backend message; onboarding failure with a real Try again button; offline bar that is slim and sticky, with write entry points disabled. Fixes SH-H13, SH-H14, SH-H16.
10. **Remove duplicate controls and fix labels.** One Help link (pick header or dropdown on all widths), one "View all orders" on Home, "View ongoing orders" for the filtered link, × close in the inbox, email (not name) in the account menu, "Page 2 of 3", compact filter tabs with a Returned option. Fixes SH-H9–H11 and SH-H20.
