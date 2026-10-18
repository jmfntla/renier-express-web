# UI structure: the order lifecycle (Phase 9.1)

Date: 2026-10-17. Branch `docs/ui-audit`. `renier-express` at `e160a3b` (not re-fetched; no network for this task).

Scope: Home, the Orders page, booking (scheduled and same-day), order detail for every status, the cancel, reschedule and rating interactions, and one status-label and date convention. The global shell, route map, layout principles and public pages belong to the shell agent (A). Account, profile, saved addresses, pending approval and onboarding belong to the account agent (C).

Inputs: `AGENTS.md`, `docs/WEBSITE-DESIGN-REQUIREMENTS.md`, `docs/ui-audit.md`, `docs/ui-audit/ground-truth.md` (A.1 endpoints, A.2 status machine, A.3 action matrix, A.4 booking rules, C task flows, E parity), `docs/ui-audit/review-booking-orders.md`, the Home and Orders parts of `docs/ui-audit/review-shell-home-orders.md`, owner decisions of 2026-10-13 and 2026-10-17 in `docs/PLAN.md`. Behaviour was checked in `mobile/lib/screens/member/{member_home_screen,member_orders_screen,create_booking_screen,booking_detail_screen}.dart`, `mobile/lib/utils/status_palette.dart`, `mobile/lib/models/app_models.dart`, `backend/src/modules/booking/{booking.service,intraday.service}.ts` and DTOs, `backend/src/repositories/order.repository.postgres.ts`, and BUSINESS-RULES §11–15.

Rules this document keeps:

- Only endpoints in ground-truth A.1 that are already in `src/lib/server/customer-routes.ts`. No new proxied route is needed.
- Mobile behaviour (rules, validation, statuses, flows) is matched. Mobile placement is not copied.
- Writes are never retried automatically. Every write has one submit, a pending state and an "uncertain result" path that reads the order before offering the action again.
- No manual Refresh controls. Data that changes polls on its own and shows a quiet "Updated 10:25 AM".
- No raw coordinates, GPS accuracy or ETA model names (BUSINESS-RULES §15.2, §15.4).
- Counts and groups only cover the orders the backend returned. The website reads `GET /bookings?limit=200&offset=0` (the backend maximum, `pagination.dto.ts:18`), newest booked first (`order.repository.postgres.ts:280`). When `total > 200`, the screen says so.

---

## 0. URL assumptions (for agent A's route map)

| URL | Screen | Notes |
| --- | --- | --- |
| `/member` | Home | Existing. |
| `/member/orders?view=all\|active\|delivered\|cancelled&search=&page=` | Orders page | `view` and `search` exist today. `page` (1-based) replaces any `offset` in the URL. |
| `/member/bookings/new` | Booking form | Existing. `?service=same-day` preselects same-day when it is available. |
| `/member/bookings/:id` | Order detail | Existing. `?action=reschedule` opens the reschedule dialog on load and `?action=rate` focuses the inline rating. Home's attention cards use these. `?booked=1` shows the one-time "Booking created" notice after a successful booking. |
| `/member/saved-addresses` | Agent C | Linked only from the nav, never from inside the booking form (draft loss, BK-H7). |
| `/member/notifications` | Redirect to Home with the inbox open | Owner rule, unchanged. |

There is no separate booking confirmation page and no review page. Both are removed below (section 3.6).

---

## 1. Shared conventions

### 1.1 Status label map

One module (`src/lib/api/order-status.ts` or similar) maps the backend status to everything a screen shows. No screen uses `replaceAll("_", " ")` or CSS `text-transform` (BK-H9, SH-H17, ground-truth D25).

Labels are the mobile words (`formatStatusLabel` in `app_models.dart:2450`) in sentence case, so a member who switches between the app and the website reads the same status. The explanation line is new and website-only copy; it adds meaning without renaming the status.

| Backend status | Label | Short explanation (status block and attention cards) | Colour role (mobile `status_palette.dart`) | Group |
| --- | --- | --- | --- | --- |
| `order_placed` (scheduled) | Order placed | We received your booking. | pending | ongoing |
| `order_placed` with `intradayExpiresAt` in the future | Order placed | Waiting for a nearby rider to accept. If no rider accepts by {time}, pickup moves to {next day}. | pending | ongoing, attention |
| `confirmed` | Confirmed | Pickup on {pickup date}. Delivery on {delivery date}. | confirmed | ongoing |
| `batched`, before pickup | Batched | Your parcel is on the pickup route for {pickup date}. | in progress | ongoing |
| `batched`, after pickup (history has `picked_up`) | Batched | Your parcel is on the delivery route for {delivery date}. | in progress | ongoing |
| `assigned`, before pickup | Assigned | A rider is assigned to your pickup on {pickup date}. | in progress | ongoing |
| `assigned`, after pickup | Assigned | A rider is assigned to deliver on {delivery date}. | in progress | ongoing |
| `out_for_pickup` | Out for pickup | The rider is on the way to collect your parcel. Have it ready. | in progress | ongoing, attention |
| `picked_up` | Picked up | The rider collected your parcel {pickup proof time}. | in progress | ongoing |
| `in_transit` | In transit | Your parcel is on the way. Delivery is planned for {delivery date}. | in progress | ongoing |
| `arrived_at_hub` | Arrived at hub | Your parcel is at the hub. Delivery is planned for {delivery date}. | in progress | ongoing |
| `out_for_delivery` | Out for delivery | Arriving around {ETA time}. / Running late. It was expected around {ETA time}. / Out for delivery today. (no ETA) | in progress | ongoing, attention |
| `delivered` | Delivered | Delivered {delivery proof time}. | success | closed (attention while `canRate`) |
| `failed_attempt` | Failed attempt | The rider could not deliver on {delivery date}. Choose a new delivery date. (adds "Attempt {n}" when `failedAttemptCount > 1`) | warning | ongoing, attention |
| `rescheduled` | Rescheduled | Delivery moved to {delivery date}. | warning | ongoing |
| `returned_to_sender` | Returned to sender | The parcel could not be delivered and is being returned to the sender. | error | closed |
| `cancelled` | Cancelled | This booking was cancelled {cancelledAt date}. | neutral | closed |
| unknown value | the value in sentence case | none | in progress (mobile default) | ongoing |

Rules:

- "Before / after pickup" for `batched` and `assigned` follows mobile `_resolveHistoryLabel` (`booking_detail_screen.dart:1975-1991`): after pickup when an earlier history entry is `picked_up`. The history list uses the same rule and shows "Batched (pickup)" or "Batched (delivery)".
- Colour is never the only signal: every status chip has the label text and the mobile icon role. Colours come from the status tokens (`design_tokens.dart`), not the brand red.
- `rescheduled` lasts an instant for member reschedules (`booking.service.ts:906-919`). It still gets a label because a rider or admin reschedule can leave it visible for longer.
- Other enums in the same module: time window `morning` → "Morning", `afternoon` → "Afternoon", `evening` → "Evening", none → "Any time". Payment status in sentence case ("Paid", "Unpaid"); missing → "Not recorded yet" (mobile "Not yet recorded").

### 1.2 Date, time and money

All values are shown in Philippine time (Asia/Manila), whatever the browser's zone. The page never says "(Philippine time)" except next to the daily cutoff, where the member compares it with a clock.

| Kind | Format | Where | Mobile reference |
| --- | --- | --- | --- |
| Short date | `Oct 2` (`Oct 2, 2027` when not the current year) | Lists, cards, history | `MMM d` in Home and Orders (`member_home_screen.dart:397`) |
| Long date | `Thu, Oct 2` (`Thu, Oct 2, 2027` when not the current year) | Status block, booking form hints, dialogs, details | `MMM d, yyyy` on detail; the weekday is added because members choose delivery days |
| Time | `10:25 AM` | ETA, deadlines, "Updated" | `h:mm a` |
| Timestamp | `Oct 2, 10:25 AM` | History, proof capture time | `MMM d, h:mm a` (`booking_detail_screen.dart:1926`) |
| Age of live data | `just now`, `2 min ago`, then the timestamp after 60 min | Tracking "Last updated" only | §15.2 "Last updated" |
| Money | `₱1,250.00` (en-PH, two decimals) | Booking summary, details, proof | `_formatPhp` |

ISO strings (`2026-10-02`) never appear in the UI. Native date inputs keep their ISO value but always show the long date as the hint or confirmation text beside them.

### 1.3 Order card (one component for Home and the phone Orders page)

```
┌──────────────────────────────────────────────┐
│ Maria Santos              [● Out for delivery]│
│ 789 EDSA, Quezon City                     ›   │
│ Arriving around 10:25 AM · REF-1042 [ Track ] │
└──────────────────────────────────────────────┘
```

- The whole card is one link to `/member/bookings/:id` (SH-H18). The optional action button inside it is a separate control (it does not nest inside the link; the card uses the "stretched link" pattern).
- First line: recipient name (one line, truncated with the full name in the title attribute) with the status chip (label from 1.1) at the right of the same line, so no badge sits above the card's main text (owner cliché rules, 2026-10-18). Then delivery address (two lines maximum), then the fact line: the ETA, the deadline or "Delivery Oct 3", followed by the reference in secondary text.
- On desktop, the Orders page uses a table with the same content (section 2.2). Home uses cards at every width.

### 1.4 Polling and offline

| Data | Interval | Stops when |
| --- | --- | --- |
| Home and Orders list (`GET /bookings`) | 60 s, plus on window focus | Tab hidden |
| Order detail (`GET /bookings/:id`) | 30 s; 10 s while a same-day request is waiting | Status is terminal, tab hidden |
| Tracking (`GET /bookings/:id/tracking`) | 10 s (§15.2; today 15 s) | Status leaves `out_for_delivery` |

A failed poll keeps the last data on screen and shows a quiet line ("Couldn't update. Trying again."), not an alert, until a later poll works. Offline (connectivity notice owned by agent A): Book a delivery, Book delivery / Send pickup request, Cancel, Reschedule and Submit rating are disabled and their hint reads "You're offline." (SHELL-06 rewrite).

---

## 2. Home and the Orders page

### 2.1 Home (`/member`)

**The one job:** see what is happening with my deliveries and do the next thing (track, reschedule, rate, or book).

**Shown first:** the "Needs your attention" group, or, when nothing needs attention, the ongoing orders. The page heading and Book a delivery button sit on one row above it, so the first order card starts within about 200 px of the top on desktop (today about 970 px).

**Data:** one `GET /bookings?limit=200&offset=0` request (existing `useRecentOrders`). The list items are full order rows (`booking.service.ts:960-967` spreads the order), so they carry `estimatedDeliveryMinutes`, `etaComputedAt`, `failedAttemptCount`, `intradayExpiresAt` and `updatedAt`. The website's `orderSummary` Zod schema has to be extended with these as optional fields. That shape is confirmed in code only; the OpenAPI file has no response schemas, so it needs the staging check (open question 8). `canRate` is not in the list; see the rating rule below.

#### "Needs your attention" rules

An order appears in at most one group. Attention cards are not repeated under Ongoing.

| Rank | Condition (from the list item) | Card fact line | Card action | Why (A.3) |
| --- | --- | --- | --- | --- |
| 1 | `currentStatus = failed_attempt` | "Delivery failed on Oct 3. Choose a new date." | **Reschedule** → `/member/bookings/:id?action=reschedule` | Reschedule is allowed only for the member here, and it is the step that moves the parcel again |
| 2 | `currentStatus = out_for_delivery` | ETA = `etaComputedAt + estimatedDeliveryMinutes`: "Arriving around 10:25 AM". If that time has passed: "Running late". With no ETA: "Out for delivery today" | **Track** → `/member/bookings/:id` (the map is open by default there) | Live tracking exists only in this status |
| 3 | `currentStatus = order_placed` and `intradayExpiresAt` is in the future | "Waiting for a rider. Answer by 10:10 AM." | none (card link only) | Same-day outcome is decided within 10 min (A.4) |
| 4 | `currentStatus = out_for_pickup` | "Rider on the way to collect. Have the parcel ready." | none (card link only) | The member has to hand over the parcel; no action is allowed (A.3) |
| 5 | `currentStatus = delivered`, `updatedAt` in the last 7 days, and the order detail says `canRate = true` | "Delivered Oct 3. How was it?" | **Rate** → `/member/bookings/:id?action=rate` | Rating is allowed once, while `canRate` (`booking.service.ts:385-390`) |

Sorting inside the group: by rank, then rank 1 by delivery date (oldest first), rank 2 by ETA (soonest first, no ETA last), rank 3 by deadline, rank 4 by pickup date, rank 5 by `updatedAt` (newest first). Show at most 5 cards. When more qualify, add "{n} more need attention" linking to `/member/orders?view=active`.

The rating rule needs `canRate`, which only `GET /bookings/:id` returns. Home fetches the detail for at most 3 candidate orders (delivered in the last 7 days, newest first), after the list has rendered, and only once per visit (no polling). If a detail request fails, that card is skipped silently. This uses an existing route. If the owner thinks the extra requests are not worth it, drop rank 5 and keep the rating prompt on order detail only (open question 2).

Statuses that never appear under attention: `confirmed`, `batched`, `assigned`, `picked_up`, `in_transit`, `arrived_at_hub` and `rescheduled` (no member action, nothing time-critical), and `cancelled` and `returned_to_sender` (terminal, no action allowed).

Mobile comparison: mobile has no attention group. It has "Ongoing Orders" with Track and "Recent Orders", and it wrongly puts `out_for_delivery` and `failed_attempt` under Recent through substring matching (`member_home_screen.dart:310-316`, already recorded for the backend owner). The website groups by exact status, so it does not copy that bug.

#### Other groups

| Group | Contents | Sort | Shown |
| --- | --- | --- | --- |
| Ongoing | Every non-closed order not in attention | Delivery date ascending, then booked date descending | First 5. Link "View ongoing orders ({n})" → `/member/orders?view=active` only when n > 5 |
| Recent | Closed orders (`delivered`, `cancelled`, `returned_to_sender`) not in attention | `updatedAt` descending (most recently finished first) | First 3 (mobile shows 3). One link "View all orders" → `/member/orders` |

Each group's heading shows a count only for what was loaded: "Ongoing (7)". When `total > 200`, the count shows "200+" and one line under the groups says: "Home shows your 200 most recent orders. Search to find older ones." (owner rule; replaces the technical note in D24.)

#### Search

A `<form role="search">` with a visible label "Find an order", a full-width input on phones, and a "Search" submit button. Enter or the button goes to `/member/orders?search={q}`. Nothing happens while typing (SH-H3, D11). Placeholder: "Reference, recipient or delivery address", the fields the backend searches (`order.repository.postgres.ts:269-275`). Hidden when the member has 0 orders.

#### Ordered content blocks

1. Account notices owned by agents A/C (email confirmation, offline). An info variant with a neutral border, above the heading.
2. Heading row: h1 "Your deliveries" left, **Book a delivery** (primary) right. No greeting (copy rule; the review's delete).
3. Search form.
4. Needs your attention (h2), when not empty.
5. Ongoing (h2), when not empty. When it is empty but Recent is not: one line "No deliveries in progress." under the attention group, with no empty card.
6. Recent (h2), when not empty. Hidden otherwise (no empty "No finished orders yet" panel).
7. The 200-order line, when `total > 200`.

#### Controls

| Control | Type | Primary |
| --- | --- | --- |
| Book a delivery | button link → `/member/bookings/new` | **yes** |
| Find an order + Search | form | |
| Order card (each) | link | |
| Reschedule / Track / Rate on attention cards | button links (secondary, small) | |
| "{n} more need attention", "View ongoing orders ({n})", "View all orders" | text links | |
| Try again (error state only) | button | |

#### States

| State | What the member sees |
| --- | --- |
| Loading (first load) | Heading row and Book button render at once. Three card skeletons in place of the groups. Search is shown but disabled until the list arrives. |
| 0 orders | Heading row without the Book button. One empty card: h2 "Book your first delivery", one sentence "Your orders and their status will show here.", **Book a delivery** inside the card (the one primary), and, for a member who skipped the guide, a text link "How booking works" → `/member/onboarding` (moved here from above the search, MEM-01-guide; agent C owns the guide). No search, no groups. |
| 1 active order | One card in Needs your attention or Ongoing. No Recent heading when nothing is closed. |
| Several active, mixed statuses | Attention (ranked), then Ongoing (by delivery date), then Recent. |
| Only past orders | "No deliveries in progress." then Recent (3) and "View all orders". Book a delivery stays in the heading row. |
| Orders cannot load | Heading row and Book button stay. Alert in place of the groups: "Your orders could not be loaded. {backend message}" and **Try again**. Search stays usable (it leads to the Orders page). Wording works for a first load (SH-H13). |
| Poll fails after a good load | Cards stay; quiet line "Couldn't update. Trying again." under the heading. |
| Long content | Recipient names truncate to one line on cards; addresses clamp to two lines; the full text is on order detail. More than 5 attention cards → the "{n} more" link. |

#### Wireframe, desktop (≥1024 px)

```
[logo] Home  Orders  Saved addresses                         [bell] [Account ▾]
──────────────────────────────────────────────────────────────────────────────
 Your deliveries                                         [ + Book a delivery ]
 Find an order
 [ Reference, recipient or delivery address           ] [ Search ]

 Needs your attention
 ┌───────────────────────────┐ ┌───────────────────────────┐ ┌──────────────┐
 │[● Failed attempt] REF-1040│ │[● Out for delivery]REF-1042│ │[● Delivered] │
 │Juan Dela Cruz             │ │Maria Santos               │ │Ana Reyes     │
 │Delivery failed on Oct 3.  │ │Arriving around 10:25 AM   │ │Delivered Oct3│
 │Choose a new date.         │ │                           │ │How was it?   │
 │             [Reschedule]  │ │                  [ Track ]│ │      [Rate]  │
 └───────────────────────────┘ └───────────────────────────┘ └──────────────┘

 Ongoing (4)
 ┌───────────────────────────┐ ┌───────────────────────────┐ ┌──────────────┐
 │[● Confirmed]      REF-1050│ │[● Batched]        REF-1047│ │ ...          │
 │Leo Cruz · Delivery Oct 6  │ │Mia Tan · Delivery Oct 7   │ │              │
 └───────────────────────────┘ └───────────────────────────┘ └──────────────┘

 Recent (3)                                                 View all orders
 ┌───────────────────────────┐ ┌───────────────────────────┐ ┌──────────────┐
 │[● Delivered]      REF-1031│ │[● Cancelled]      REF-1029│ │ ...          │
 └───────────────────────────┘ └───────────────────────────┘ └──────────────┘
```

Cards sit in a 3-column grid on desktop, 2 on tablet, 1 on phone.

#### Wireframe, phone (375 px)

```
[logo]                    [bell][avatar]
Home  Orders  Saved addresses
─────────────────────────────────────────
Your deliveries     [+ Book a delivery]
Find an order
[ Reference, recipient or addr… ]
[ Search ]

Needs your attention
┌─────────────────────────────────────┐
│[● Out for delivery]        REF-1042 │
│Maria Santos                         │
│789 EDSA, Quezon City                │
│Arriving around 10:25 AM   [ Track ] │
└─────────────────────────────────────┘
┌─────────────────────────────────────┐
│[● Failed attempt]          REF-1040 │
│…                     [ Reschedule ] │
└─────────────────────────────────────┘
Ongoing (4)
┌─────────────────────────────────────┐
│[● Confirmed]               REF-1050 │
│Leo Cruz · Delivery Oct 6            │
└─────────────────────────────────────┘
…
```

#### Removed or changed on Home

| Item | Source | Change |
| --- | --- | --- |
| "Good morning, Test" greeting | shell review §5 | Deleted (decorative). |
| "Delivery overview" h1 | shell review §5 | "Your deliveries". |
| Find an order navigating after 250 ms | SH-H3, D11, MEM-01 rewrite | Submit-only form, full width on phones, hidden at 0 orders. |
| Two "View all orders" links | D12, MEM-01 merge, SH-H10 | One "View all orders" under Recent; the Ongoing link is "View ongoing orders ({n})" and only appears when more than 5. |
| Reference link as the only target | SH-H18, MEM-01 rewrite | Whole card is the link; Track, Reschedule and Rate actions on attention cards. |
| Scrolling table hiding Status on phones | SH-H1 (sev 4), MEM-01 rewrite | Cards at every width on Home; status chip is the first line. |
| No attention view, no ETA, no Track | SH-H2 | Needs your attention with the rules above. |
| Backend-order lists | shell review §3 | Sorted by rank, delivery date, finish time. |
| Empty Recent panel with one active order | shell review §3 | Hidden. |
| "How to book and track a delivery" floating link | MEM-01-guide move | Moved into the 0-orders card. For members with orders it lives in Help (agent A). |
| Empty state with the CTA outside the card and a search box | MEM-02-empty rewrite, SH-H12 | CTA inside the card; no search. |
| "Orders could not be refreshed." without the backend message | MEM-02-error rewrite, SH-H13 | New copy with the backend message. Try again kept. |
| Raw ISO dates, Title Case statuses | SH-H17, D25 | Section 1. |
| Two tables with different column positions | shell review §4 | Gone (cards). |
| Email notice with a black border | MEM-01 rewrite container | Info variant; component owned by agent A/C. |

### 2.2 Orders page (`/member/orders`)

**The one job:** find a specific order, or look through orders by status.

**Shown first:** the filter tabs and search, then the first page of orders.

**Data:**

- **All:** server paging, `GET /bookings?limit=20&offset={(page-1)*20}&search=`. The total is exact.
- **Ongoing, Delivered, Cancelled:** the backend has no status filter (PLAN, "Orders filters via view= query"). These views filter the 200 most recent orders (`GET /bookings?limit=200&offset=0&search=`) in the page, then page through them 20 at a time in the browser. This is the same approach as mobile, which filters its loaded list.
- Search is server-side on reference, recipient name and delivery address. On this page it filters in place as the member types (debounced 300 ms) and updates the URL with `replace`, so it never navigates away. Mobile also searches pickup address locally; the backend does not, so the website says "Reference, recipient or delivery address".

**Filters:** All, Ongoing, Delivered, Cancelled, as mobile (`member_orders_screen.dart:324-326`).

- Ongoing = every non-closed status (closed = `delivered`, `cancelled`, `returned_to_sender`, A.2). Mobile's Ongoing filter also leaves out `failed_attempt` (`member_orders_screen.dart:246-251`). That looks like the same mistake as its Home grouping, because a failed attempt still needs the member. The website keeps it under Ongoing; record it with the Home finding for the backend owner.
- Returned to sender appears under All only, as on mobile. No Returned filter (SH-H20 suggestion rejected for parity; open question 4).
- Each tab shows its count from the loaded orders, for example "Ongoing 4". All shows the backend total.
- A segmented control (`role="group"`, `aria-pressed`) of compact tabs that fits one row at 375 px (labels are short). It is not a `<nav>`, and it is not styled like the 52 px primary buttons.

**Sort:** newest booked first, which is the backend order. No sort control (mobile has none).

#### Ordered content blocks

1. Heading row: h1 "Orders"; **Book a delivery** as a secondary button at the right (task button allowed; it is not the page's primary job).
2. Filter tabs.
3. Search field with a visible label "Search orders".
4. Result line: "45 orders" (All) or "4 ongoing orders" (filtered). With a search: "3 orders match "REF-10"" and a "Clear search" text button.
5. Desktop: a table. Phone (< 768 px): the order cards from 1.3.
6. Paging: "21–40 of 45" with Previous and Next. Hidden when there is one page.
7. When a filtered view is cut at 200: "This list covers your 200 most recent orders. Search by reference to find older ones." Shown only when `total > 200` and the filter is not All.

Desktop table columns: Status (chip), Order (reference over recipient name), Delivery address (two-line clamp), Delivery date (short date). The whole row is the link, and the reference is the accessible name. Fixed column widths, so the Status column sits at the left where the eye starts.

#### Controls

| Control | Type | Primary |
| --- | --- | --- |
| Filter tabs ×4 | toggle buttons in a group | |
| Search orders | searchbox | **yes** (the page's job) |
| Clear search | text button, only with a search | |
| Order row/card | link | |
| Previous / Next | buttons, only with more than one page | |
| Book a delivery | secondary button link | |
| Try again | button, error state only | |

#### States

| State | What the member sees |
| --- | --- |
| Loading | Tabs and search render; 5 row or card skeletons. |
| Member has 0 orders (All, no search) | Only the heading (no Book button in the heading) and one empty card: "No orders yet", **Book a delivery** inside it with spacing above. No tabs, no search, no result line, no paging (MEM-05-empty delete, SH-H12, D10). |
| Filter or search with no matches | Tabs and search stay. "No orders match this search." or "No cancelled orders." plus "Clear search" or "Show all orders". No paging. |
| Error | Alert "Your orders could not be loaded. {backend message}" and Try again; tabs and search stay. |
| More than 200 orders | The note in block 7 on filtered views. All pages through everything. |
| Long content | Address clamps to two lines, names to one, full text on detail. |

#### Wireframe, desktop

```
 Orders                                              [ Book a delivery ]
 [ All 45 | Ongoing 4 | Delivered 38 | Cancelled 3 ]
 Search orders
 [ Reference, recipient or delivery address                         ]
 45 orders
 ┌──────────────────┬────────────────────┬──────────────────────┬───────────┐
 │ Status           │ Order              │ Delivery address     │ Delivery  │
 ├──────────────────┼────────────────────┼──────────────────────┼───────────┤
 │ ● Out for deliv. │ REF-1042           │ 789 EDSA, Quezon     │ Oct 3     │
 │                  │ Maria Santos       │ City                 │           │
 │ ● Confirmed      │ REF-1050 Leo Cruz  │ …                    │ Oct 6     │
 └──────────────────┴────────────────────┴──────────────────────┴───────────┘
                                         1–20 of 45   [ Previous ] [ Next ]
```

#### Wireframe, phone

```
Orders               [Book a delivery]
[All 45|Ongoing 4|Delivered 38|Canc. 3]
Search orders
[ Reference, recipient or addr…      ]
45 orders
┌─────────────────────────────────────┐
│[● Out for delivery]        REF-1042 │
│Maria Santos                         │
│789 EDSA, Quezon City                │
│Delivery Oct 3                       │
└─────────────────────────────────────┘
┌─────────────────────────────────────┐
│[● Confirmed]               REF-1050 │
│…                                    │
└─────────────────────────────────────┘
1–20 of 45          [Previous] [Next]
```

If "Cancelled 3" does not fit at 320 px, the tabs scroll sideways inside their own row with a fade at the edge. The page never overflows.

#### Removed or changed on the Orders page

| Item | Source | Change |
| --- | --- | --- |
| 52 px bordered filter buttons that wrap, inside `<nav>` | MEM-05 rewrite | Compact segmented tabs in a `role="group"` with counts. |
| No Returned filter | SH-H20 | Rejected for mobile parity; Returned stays under All (open question 4). |
| Hidden search label | MEM-05 keep note | Visible label. |
| Reference as the only target; Status off-screen on phones | MEM-05 rewrite, SH-H1, SH-H18 | Whole-row link on desktop; cards on phones. |
| "Page 2" with no total | MEM-05 rewrite, SH-H11 | "21–40 of 45"; hidden for one page. |
| Filters, search, "0 orders" and disabled paging on an empty account | MEM-05-empty delete, D10, SH-H12 | Hidden; the empty card has the only control. |
| Empty-state button touching the paragraph | MEM-05-empty keep | Spacing token above the button. |
| "This filter covers your 200 most recent orders…" | D24 | Kept but reworded as a member instruction and shown only when it applies (owner rule: say so when older orders are not covered). |
| "No bookings match this search or filter." | shell review §5 | "No orders match this search." |
| "Recipient / delivery address" header | shell review §5 | Separate Order and Delivery address columns. |

---

## 3. Booking (`/member/bookings/new`)

**The one job:** send a parcel: tell us where from, where to, what it is, and when.

**Shown first:** the service choice and the pickup address, already filled with the member's pickup address when one is saved.

### 3.1 Decision: one page, no review step

Mobile is one form with no review step (`create_booking_screen.dart:882-885`: "No step counter… this is one page that ends in Create Booking"). The website's three steps add no benefit: no per-step summary, no jump back, and the draft is lost on navigation (review-booking-orders §2). The "writes never retried automatically" rule does not need a review step. It needs one deliberate submit, a disabled button while it is pending, and an uncertain-result path, all kept below. The summary panel shows every value the member is about to send, next to the submit button, which does the job the review page did.

So: one page, six sections in mobile's order, a summary with the single primary button.

### 3.2 Fields and decisions, in order

DTO references: `create-booking.dto.ts` (scheduled), `create-intraday.dto.ts` (same-day). Validation copies `src/lib/api/input-rules.ts`. Errors show on the field (`aria-invalid`, message under it), and on submit focus moves to the first invalid field (BK-H12).

| # | Section | Field / decision | Required by the backend | Default | Notes |
| --- | --- | --- | --- | --- | --- |
| 1 | Service | Scheduled pickup / Same-day pickup | separate endpoint | Scheduled | Two choice cards. Same-day is only shown when same-day is turned on (open question 6). After the cutoff the same-day card is disabled with "Same-day pickup closes at 8:00 PM (Philippine time). Book a scheduled pickup." |
| 2 | Pickup | Pickup address (one control) | `pickupAddress`, `pickupLat`, `pickupLng` (same-day: `pickupLatitude/Longitude`) | The saved pickup address mobile would pick (below) | Sender line under it: "Sender: {account name} · {account mobile}" (not sent; mobile does not send it either). |
| 3 | Recipient | Delivery address (one control) | `dropoffAddress`, `dropoffLat`, `dropoffLng` | empty | Choosing a saved recipient also fills 4 and 5 (and its notes). Must differ from pickup (backend refusal). |
| 4 | Recipient | Recipient name | `recipientName` (name pattern) | empty, or from the saved recipient | |
| 5 | Recipient | Recipient mobile | `recipientContact` (`09XXXXXXXXX`) | empty, or from the saved recipient | Hint "Format: 09XXXXXXXXX". |
| 6 | Parcel | What are you sending? | `itemDescription` (3–500) | empty | The only required parcel field, shown first and full width. |
| 7 | Parcel | "Add size, weight or handling (optional)" disclosure, collapsed | – | collapsed | Opens: length, width, height (all three or none), weight, Fragile, Keep upright, handling notes. Perishable is not offered, as on mobile (open question 5). The disclosure opens automatically if any value inside it is set or invalid. |
| 8 | Payment | Collect item payment on delivery (switch) | `paymentOnDelivery` | off | |
| 9 | Payment | Item amount (₱) | `codAmount` > 0, ≤ 1,000,000 when on | – | Appears under the switch when on. |
| 10 | Schedule (scheduled only) | Pickup date | `preferredPickupDate` | `earliestBookablePickupDate` from `GET /settings` | Hint: "Earliest Thu, Oct 2. Bookings after 8:00 PM (Philippine time) start a day later." Range: earliest to today + 90 (mobile `:262-282`). |
| 11 | Schedule | Delivery date | `preferredDeliveryDate` (scheduled required; same-day optional, default today) | Scheduled: pickup + 1 day. Same-day: today | Must be on or after pickup. Moving pickup past it moves it to pickup + 1 (mobile `:270-273`). Capacity from `GET /ai/capacity/:date` shows inline as soon as the date is set: "Space available" or "Fully booked. Choose another date." (error state on the field). |
| 12 | Schedule (scheduled only) | Delivery time | `timeWindowPreference` optional | Morning (mobile default) | Select: Morning, Afternoon, Evening, Any time. See open question 7. |
| 13 | Before submit, only for unsaved addresses | "Save pickup address" / "Save recipient" checkbox with a label field | – (separate `POST /addresses`) | unticked; label prefilled "Home" for pickup and the recipient's name for the recipient (mobile uses the recipient's name) | Shown under an address control only when no saved address matches it (mobile `_findMatchingSavedAddress`, `:401-424`; website `matchingSavedAddress`). Recipient adds an optional "Notes for the rider" field saved to the address notes (mobile "Remarks", saved with the recipient address only). |
| 14 | Summary | **Book delivery** / **Send pickup request** | – | – | The single primary. |

Same-day differences: pickup date shows as fixed text "Today, Thu, Oct 2" (no input); the time window is hidden (not in the intraday DTO); delivery date defaults to today and can be later.

#### What mobile preselects for pickup (owner decision 3: no Default flag)

The website removes "Default" from saved addresses. The booking form does what mobile does in `_applyDefaultSenderAddress` (`create_booking_screen.dart:205-226`):

1. Take the member's saved pickup addresses: `addressType = sender`, or no type (mobile `backend_repository.dart:1551-1554`), in the order `GET /addresses` returns them, which is oldest first (`created_at ASC`).
2. Use the first one whose label contains "default" or "home" (case-insensitive).
3. Otherwise use the first one.
4. With no saved pickup address, leave the field empty.
5. Never overwrite a pickup address the member has already chosen in this draft.

The control shows "Saved address: Home" so the member can see where the value came from.

#### One address control per leg

The saved-address select and the "Choose location" map button are merged into one combobox per leg (BK-H15, review merge verdicts):

```
Pickup address
┌───────────────────────────────────────────────┐
│ Home · 12 Mabini St, Malolos, Bulacan      ▾  │
└───────────────────────────────────────────────┘
  Sender: Test Member · 09171234567
                    ── opened ──
┌───────────────────────────────────────────────┐
│ [ Search an address                         ] │
│ SAVED                                          │
│  ● Home · 12 Mabini St, Malolos               │
│  ○ Office · 5 Ayala Ave, Makati               │
│ SEARCH RESULTS (when typing)                   │
│  ○ 789 EDSA, Quezon City                      │
│ ───────────────────────────────────────────── │
│  ⌖ Use my current location   (pickup only)    │
│  ⌗ Choose on the map                          │
└───────────────────────────────────────────────┘
```

- Focus or click opens the list. Saved addresses of that leg's type come first. Typing searches places (the existing Maps loader; no new dependency).
- Choosing a saved address or a search result commits it straight away. A small map preview with the pin appears under the field with a text button "Adjust pin", which opens the map dialog. This drops mobile's extra "Use Address" step for the common case and still lets the member check the pin.
- "Use my current location" (pickup leg) asks for browser location, reverse-geocodes and commits. It is a list option, not a centred link (picker rewrite).
- "Choose on the map" opens the map dialog: search box, map with a draggable pin, **Use this address** (primary, disabled with "Choose a point first" until there is a point), Cancel. Cancel restores the previous value; opening the dialog no longer clears it (picker Cancel keep, bug fix).
- When Maps fails: the combobox still lists saved addresses and shows "Address search is unavailable. Choose a saved address, or try again." with **Try again**. The map dialog shows no blank canvas (picker rewrite, BK-H11).
- "Use center of map" is gone (delete verdict).

#### Summary panel

Desktop: a sticky right column. Phone: the same block at the end of the form, the only total on the page (BK-H10, D14).

```
Summary
From   Home · 12 Mabini St, Malolos
To     Maria Santos · 789 EDSA, Quezon City
When   Pickup Thu, Oct 2 · Delivery Fri, Oct 3, morning
─────────────────────────────
Delivery fee                 ₱120.00
Item amount (COD)            ₱500.00
Recipient pays               ₱620.00
Paid by the recipient on delivery.
[        Book delivery         ]
```

Rows fill in as the member completes the form; an incomplete row reads "Not chosen yet". The fee comes from `GET /settings` (`deliveryFeePhp`), as mobile shows it for both services (see open question 9 on the same-day ₱100). Before submitting, the website re-reads settings and capacity (existing behaviour, kept) and, if the fee or capacity changed, stops and says what changed instead of sending.

### 3.3 Submitting, results and errors

| Result | What happens |
| --- | --- |
| Scheduled success | Ticked addresses are saved (`POST /addresses`, one each), then the member goes to `/member/bookings/:id?booked=1`. The detail page shows a dismissible notice "Booking created. Reference REF-1050." with "Book another delivery". If an address save failed: "The booking is made, but {label} wasn't saved. [Save address]" (a manual retry, never automatic). |
| Same-day success (order created, `order_placed` with `intradayExpiresAt`) | Same redirect. Order detail shows the same-day waiting status block (section 4). |
| Same-day 409 (no rider on a route, or none close enough) | No order exists. The form stays with everything entered. The service switches to Scheduled, dates go to the earliest scheduled dates, and the backend message shows on the same-day card ("Riders are out today, but none is close enough…"). The button now reads Book delivery. The member presses it to book scheduled. Nothing is resent automatically. This is mobile's `_applyIntradayRefusal` (`:697-707`). |
| Same-day 400 after the cutoff | Same, with the cutoff message, and the same-day card is disabled. |
| 400 validation or capacity | Backend message on the matching field when it can be matched (date at capacity → delivery date), otherwise at the top of the form. Focus moves there. |
| Uncertain result (timeout or network loss after sending) | The button stays disabled. Notice: "We couldn't confirm whether your booking went through. Check the Orders page before booking again." with a link to `/member/orders` (opens in the same tab; the draft is kept in memory until the page is left). The website does not resend. This is the existing recovery panel with simpler wording (ground-truth D, "worth keeping"). |
| Approval or account errors (403, pending) | Server guard (agent C's pending page). Not designed here. |

### 3.4 Controls

| Control | Type | Primary |
| --- | --- | --- |
| Scheduled pickup / Same-day pickup | radio cards | |
| Pickup address, Delivery address | combobox (+ map dialog) | |
| Adjust pin | text button | |
| Recipient name, Recipient mobile, What are you sending? | text inputs | |
| Add size, weight or handling (optional) | disclosure | |
| Length, width, height, weight, Fragile, Keep upright, Handling notes | inputs inside the disclosure | |
| Collect item payment on delivery, Item amount | switch, number input | |
| Pickup date, Delivery date, Delivery time | date, date, select | |
| Save pickup address / Save recipient (+ label, notes) | checkbox (+ inputs) | |
| Book delivery / Send pickup request | submit | **yes** |

Removed: Back, Continue, Review booking, the stepper and the "Saved addresses" heading link.

### 3.5 States

| State | What the member sees |
| --- | --- |
| Loading settings and addresses | The form renders at once. Address controls show "Loading saved addresses…" for up to a second. Dates show the fallback (tomorrow and the day after) and update when settings arrive, as mobile does (`:155-167`). |
| Settings fail to load | The fee row reads "Shown before you book". Submit re-reads settings and stops with a message if they still fail (no booking without a known fee). |
| No saved addresses | The combobox opens straight to search. |
| Past the cutoff | Pickup hint says the earliest date is the day after tomorrow; the same-day card is disabled with the reason. |
| Delivery date fully booked | Field error and the submit button stays enabled; submit focuses the date. |
| Submitting | Button "Booking…" and disabled; all fields read-only. |
| Offline | Submit disabled with "You're offline." |
| Long content | Address lines wrap (up to 250 characters); description up to 500 with a counter after 400. |

### 3.6 Step counts (shortest successful path from Home)

Counted the same way as ground-truth C (clicks, taps and field entries; decisions are values the member supplies).

| Job | Website now | App | Website after | After, path |
| --- | --- | --- | --- | --- |
| Scheduled, saved addresses (pickup preselected, saved recipient) | 9 / 5 | about 7 / 3 | **5 / 2** | Book a delivery; open delivery address; choose saved recipient (fills name and mobile); type description; Book delivery |
| Same, but a different saved pickup | – | about 7 / 3 | **7 / 3** | as above plus open pickup and choose |
| Scheduled, no saved addresses | 17 / 7 | about 13 / 5 | **9 / 5** | Book a delivery; type pickup address; choose result; type delivery address; choose result; recipient name; recipient mobile; description; Book delivery. +1 per pin adjustment, +1 per "Save" tick |
| Same-day, saved addresses | blocked (9 / 5 when on) | about 8 / 3 | **6 / 3** | Book a delivery; choose Same-day; open delivery address; choose saved recipient; description; Send pickup request |
| Reschedule | 3 / 1 | 4 / 1 | **2–3 / 0–1** | Reschedule; (change the prefilled date); Reschedule to {date} |
| Cancel | 2 / 0 | 2 / 0 | **2 / 0** | Cancel booking; Cancel booking (confirm) |
| Rate | 3 / 1 | 2 / 1 | **2 / 1** | choose stars inline; Submit rating |
| Track | 2 + scroll + "Show rider map" | 1 + scroll | **1, no scroll on desktop** | Track on Home; status block and open map are in the first screen |

The no-saved-address path reaches 9 because the address control commits on the first choice and the dates are prefilled. Without the commit-on-choice behaviour (a separate confirm per leg, as mobile does) it is 11 / 5, still below the app's 13.

### 3.7 Wireframe, desktop

```
 Book a delivery
 ┌───────────────────────────────────────────────┐  ┌──────────────────────────┐
 │ Service                                       │  │ Summary                  │
 │ (●) Scheduled pickup   ( ) Same-day pickup    │  │ From  Home · 12 Mabini…  │
 │     From Thu, Oct 2        Today, rider       │  │ To    Not chosen yet     │
 │                            answers in 10 min  │  │ When  Thu Oct 2 → Fri    │
 │ Pickup address                                │  │       Oct 3, morning     │
 │ [ Home · 12 Mabini St, Malolos            ▾ ] │  │ ───────────────────────  │
 │ Sender: Test Member · 09171234567             │  │ Delivery fee    ₱120.00  │
 │                                               │  │ Recipient pays  ₱120.00  │
 │ Recipient                                     │  │                          │
 │ Delivery address                              │  │ [   Book delivery    ]   │
 │ [ Choose a saved recipient or search      ▾ ] │  └──────────────────────────┘
 │ Recipient name        Recipient mobile        │
 │ [               ]     [ 09XXXXXXXXX     ]     │
 │                                               │
 │ Parcel                                        │
 │ What are you sending?                         │
 │ [                                           ] │
 │ ▸ Add size, weight or handling (optional)     │
 │                                               │
 │ Payment                                       │
 │ [○ ] Collect item payment on delivery         │
 │                                               │
 │ Schedule                                      │
 │ Pickup date      Delivery date    Delivery time│
 │ [Thu, Oct 2]     [Fri, Oct 3]     [Morning ▾] │
 │ Earliest Thu,    Space available              │
 │ Oct 2…                                        │
 └───────────────────────────────────────────────┘
```

Sections are separated by headings and spacing inside one card. No nested bordered boxes (BK-H15).

### 3.8 Wireframe, phone

```
Book a delivery
Service
┌──────────────────┐┌──────────────────┐
│(●) Scheduled     ││( ) Same-day      │
│From Thu, Oct 2   ││Today             │
└──────────────────┘└──────────────────┘
Pickup address
[ Home · 12 Mabini St, Malol… ▾ ]
Sender: Test Member · 0917…
Delivery address
[ Choose a saved recipient…  ▾ ]
Recipient name
[                              ]
Recipient mobile
[ 09XXXXXXXXX                  ]
What are you sending?
[                              ]
▸ Add size, weight or handling (optional)
[○ ] Collect item payment on delivery
Pickup date
[ Thu, Oct 2                   ]
Delivery date
[ Fri, Oct 3                   ]  Space available
Delivery time
[ Morning                    ▾ ]
── Summary ──────────────────────
From  Home · 12 Mabini St…
To    Maria Santos · 789 EDSA…
Delivery fee            ₱120.00
Recipient pays          ₱120.00
[          Book delivery          ]
```

### 3.9 Removed or changed in booking

| Item | Source | Change |
| --- | --- | --- |
| "Saved addresses" link next to the h1 | FE-MEM-06 delete, BK-H7, D3 | Deleted. |
| Service radios above the stepper | FE-MEM-06 move | First section, two choice cards; cutoff state on the same-day card. |
| Stepper 1/2/3, Continue, Back, Review booking | FE-MEM-06 rewrite, FE-MEM-09 Back rewrite, BK-H8 | Removed with the steps (one page, 3.1). Per-section "Edit" links are not needed because every field stays editable on the page. |
| Saved select + Choose location per leg | FE-MEM-06 rewrite ×2, merge ×2, BK-H15 | One combobox per leg. |
| Pickup not preselected | FE-MEM-06 rewrite, BK-H5 | Mobile rule (3.2). The `isDefault` flag is not used (owner decision 3). |
| Placeholder "Choose a saved address or select a location below" | copy | "Choose a saved address or search". |
| Blank 320 px map when Maps fails | FE-MEM-07 rewrite, BK-H11 | No canvas in the error state; saved addresses stay usable. |
| Use center of map | FE-MEM-07 delete, D7 | Deleted. |
| Use my current location as a centred link | FE-MEM-07 rewrite | List option in the combobox and a button in the map dialog. |
| Confirm location disabled without a reason | FE-MEM-07 keep | "Use this address", with "Choose a point first". |
| Cancel clears the old value | FE-MEM-07 keep (bug) | Opening the dialog no longer clears the value; Cancel restores it. |
| Optional parcel fields at full weight | FE-MEM-08 move ×4, review §2 | One collapsed disclosure. |
| COD checkbox with duplicated fee copy | FE-MEM-08 rewrite, copy | Switch with the amount under it; fee copy only in the summary. |
| Empty dates (today shown greyed) | FE-MEM-08 rewrite ×2, BK-H6 | Prefilled; long date shown beside the input. |
| Capacity below the time window, only after a choice | FE-MEM-08 rewrite | Inline on the delivery date as soon as it has a value (it always has one now). |
| Raw "morning" in review | FE-MEM-08 keep, copy | Label map. |
| Disabled service radios on review | FE-MEM-09 delete, BK-H19 | Gone with the review page. |
| Duplicate total on phones | BK-H10, D14 | One summary block. |
| Confirmation page: "Your orders" | FE-MEM-10 delete, D16 | No confirmation page; the detail notice offers "Book another delivery". |
| Two "Save address" forms after every booking | FE-MEM-10/11 delete (conditional) ×4, BK-H4, D15 | A checkbox per leg before submit, only for addresses with no saved match; recipient label defaults to the recipient's name. |
| "Refresh request status" | FE-MEM-11 delete, D6 | Deleted; detail polls every 10 s while waiting. |
| 3-sentence same-day policy at date choice and while waiting | BK-H16 | One line on the same-day card ("Today, rider answers in 10 min") and one in the waiting status block. |
| Errors in one block above the form | BK-H12 | Errors on fields, focus to the first one. |
| "The fee and availability are checked again before booking." | copy | "Paid by the recipient on delivery." The re-check stays, silently, and speaks only when something changed. |
| Same-day behind an off flag | D26, parity "MISSING in practice" | Designed in; it is shown when same-day is turned on after the Phase 5 staging check (open question 6). |

---

## 4. Order detail (`/member/bookings/:id`)

**The one job:** know where my parcel is and what I can do about it now.

**Shown first:** the status block: the status as the heading, what it means, the time that matters (ETA, deadline or date), the rider when there is one, and the actions the backend allows.

**Data:** `GET /bookings/:id` (30 s; 10 s while a same-day request waits; stops at a terminal status) and, only while `out_for_delivery`, `GET /bookings/:id/tracking` (10 s). Actions use the existing routes: `PATCH /bookings/:id/cancel`, `PATCH /bookings/:id/reschedule`, `POST /bookings/:id/rating`, `GET /ai/capacity/:date`. Each write reads the order first, as today, and is sent once.

### 4.1 Block order (every status)

1. **Status block.** h1 = status label. Under it: reference and booked date in secondary text ("REF-1042 · Booked Oct 1"), the explanation from 1.1, then the key fact, then the rider row (`out_for_delivery` with tracking only), then the actions. A quiet "Updated 10:25 AM" sits at the bottom right of the block. One-time notices (booked, same-day outcome, action result) appear at the top of the block.
2. **Live tracking.** Only `out_for_delivery`. The map is open by default.
3. **Proof.** Delivery proof first, then pickup proof. Only when one exists.
4. **History.** Newest first.
5. **Details.** Route, schedule, parcel, payment.

On desktop (≥1024 px), blocks 2–4 are in the main column and block 5 is a right-hand column beside them; the DOM order stays 1→5, so screen readers and phones read it in the order above. On phones everything is one column in that order.

### 4.2 Per-status content

"Key fact" is the line under the explanation. Actions follow A.3 exactly (`booking.service.ts:739-747` cancel, `:807-818` reschedule, `:385-390` rate). "Primary" marks the one filled button; other actions are secondary (outline); Cancel uses the danger role.

| Status | Heading | Key fact | Rider row | Actions (primary first) | Tracking | Proof |
| --- | --- | --- | --- | --- | --- | --- |
| `order_placed` (scheduled) | Order placed | Pickup Thu, Oct 2 · Delivery Fri, Oct 3 | – | Cancel booking (danger) | – | – |
| `order_placed`, same-day waiting | Order placed | "Rider answer due by 10:10 AM (in 7 min)." Countdown updates each minute. After the deadline: "Checking for the rider's answer…" until the status changes | – | Cancel booking (danger) | – | – |
| `confirmed` | Confirmed | Pickup Thu, Oct 2 · Delivery Fri, Oct 3, morning | – | Reschedule delivery (secondary) · Cancel booking (danger) | – | – |
| `confirmed` after a same-day answer | Confirmed | Accepted: "A rider accepted your same-day pickup. Pickup today." Declined or expired: notice "No rider accepted in time, so pickup moved to Fri, Oct 3." | – | as `confirmed` | – | – |
| `batched` | Batched | Pickup or delivery date (phase rule in 1.1) | – | Reschedule delivery · Cancel booking (danger) | – | pickup proof if after pickup |
| `assigned` | Assigned | as `batched` | – (the detail only has `hasAssignedRider`; rider identity comes only from tracking) | Reschedule delivery · Cancel booking (danger) | – | pickup proof if after pickup |
| `out_for_pickup` | Out for pickup | "Pickup today, Thu, Oct 2. Have the parcel ready." | – | none. No Cancel (the backend refuses it; mobile shows it wrongly, A.3) | – | – |
| `picked_up` | Picked up | "Collected Oct 2, 9:14 AM" (pickup proof time) · Delivery Fri, Oct 3 | – | none | – | pickup proof |
| `in_transit` | In transit | Delivery Fri, Oct 3 | – | none | – | pickup proof |
| `arrived_at_hub` | Arrived at hub | Delivery Fri, Oct 3 | – | none | – | pickup proof |
| `out_for_delivery` | Out for delivery | Large: "Arriving around 10:25 AM". Late: "Running late. It was expected around 10:25 AM." No ETA: "Out for delivery today." | Rider photo or initial, full name, plate, rating "4.8 (120)", **Call rider** (primary, `tel:`) | Call rider (in the rider row). No cancel or reschedule | yes | pickup proof |
| `delivered`, `canRate` | Delivered | "Delivered Oct 3, 10:31 AM" (delivery proof time) | – | **Rate delivery** (primary, inline, 4.4) | – | delivery proof, then pickup proof |
| `delivered`, rated | Delivered | as above, plus "You rated this ★★★★☆" and the comment | – | none | – | delivery proof, then pickup proof |
| `delivered`, not rateable (no rider on the proof) | Delivered | as above | – | none | – | as above |
| `failed_attempt` | Failed attempt | "The rider could not deliver on Fri, Oct 3." "Attempt {n}" when n > 1 | – | **Reschedule delivery** (primary) | – | pickup proof |
| `rescheduled` | Rescheduled | "Delivery moved to Mon, Oct 6." | – | none (A.3) | – | pickup proof if any |
| `returned_to_sender` | Returned to sender | "Returned Oct 4" (latest history time) | – | none | – | whatever proof exists, delivery first |
| `cancelled` | Cancelled | "Cancelled Oct 1, 3:02 PM" | – | **Book a delivery** (secondary link; the order itself allows nothing) | – | whatever proof exists |

Same-day outcome detection keeps the existing history-remark rule (`intraday-progress.tsx`: "Intra-day insertion accepted", "declined", "timed out"). That matches on backend text, which can change; see open question 10.

### 4.3 Tracking block (`out_for_delivery`)

- Shown only when `tracking.available`; otherwise, while `out_for_delivery`: "Live location appears once the rider starts the delivery route." No map toggle.
- Map open by default with the rider marker and the destination marker (§15.2). Status pill "GPS active" or "Waiting for GPS". "Last updated 2 min ago". When the location is older than 5 min: "The rider may have moved since then."
- Destination shown as the delivery address text. "Open in Google Maps" opens the delivery address as a search query (text, not coordinates). It is the only external map link.
- Map unavailable: the card shows "Map unavailable. Your delivery details are shown below." with the pill and "Last updated" kept (§15.4).
- Not shown: GPS accuracy, raw coordinates, "Open recorded location", "Refresh tracking", "Model estimate" or any ETA source (D8, D9, BK-H14).
- The ETA and the rider row are in the status block, not here, so they are visible without the map.

### 4.4 Actions and their interactions

**Cancel booking (dialog).** Cancelling cannot be undone, so it uses a modal `alertdialog`, as mobile does.

```
┌──────────────────────────────────────────────┐
│ Cancel booking?                               │
│ Cancel REF-1050 to Maria Santos? This can't   │
│ be undone. You would need to book again.      │
│                                               │
│        [ Keep booking ]  [ Cancel booking ]   │
└──────────────────────────────────────────────┘
```

- The trigger and the confirm use the **danger role**: a "danger" button variant in the component set (danger text and outline for the trigger, a filled danger style for the confirm). This is a role, not a colour picked per screen, and it is never the brand-red primary (BK-H13).
- Initial focus on Keep booking. Escape or Keep booking closes and returns focus to the trigger. On success, the dialog closes, the status block re-renders as Cancelled, and focus moves to the h1, with the notice "Booking cancelled." (owner interaction rule).
- If the read before the write shows the status has changed and cancel is no longer allowed: "This booking can no longer be cancelled. It is now {label}." and the dialog closes.

**Reschedule delivery (dialog).** A date needs choosing and the result needs explaining, so it is a dialog.

```
┌──────────────────────────────────────────────┐
│ Reschedule delivery                           │
│ Currently Fri, Oct 3                          │
│ New delivery date                             │
│ [ Sat, Oct 4                       ]          │
│ Space available                               │
│ Pickup stays on Thu, Oct 2.                   │
│                                               │
│        [ Keep date ]  [ Reschedule to Oct 4 ] │
└──────────────────────────────────────────────┘
```

- Prefill: the day after the current delivery date, or tomorrow, whichever is later (mobile falls back to tomorrow too). The backend refuses the current date ("Select a different date", `booking.service.ts:824-826`), so the current date is shown as text and is not a valid choice. Mobile opens its picker on the current date (`booking_detail_screen.dart:297-303`); the rule is the same and the website saves the member a refusal.
- Range: today to today + 60 days (mobile cap; the backend has no upper limit).
- Capacity via `GET /ai/capacity/:date` on every date change, shown under the field. A full date disables the confirm button with "Fully booked. Choose another date."
- The pickup line uses mobile's `_projectedPickupDate` logic: "Pickup stays on Thu, Oct 2.", "The pickup on Oct 1 no longer fits, so it moves to Oct 4.", or "The parcel is already picked up, so nothing changes for the pickup." The double-negative policy paragraph is removed (copy finding).
- Confirm label names the date. On success: notice "Delivery moved to Sat, Oct 4." using the date the server returned (mobile does the same), focus to the h1.
- Opened automatically by `?action=reschedule` from Home.

**Rate delivery (inline).** Rating is safe and optional, so it opens inline in the status block, as mobile shows it inline (`_RateDeliveryCard`).

```
 Delivered
 REF-1031 · Booked Sep 29
 Delivered Oct 3, 10:31 AM
 How was your delivery?
 [☆][☆][☆][☆][☆]
 Comment (optional)
 [                                   ]  0/500
 [ Submit rating ]
```

- Five star buttons in one row (a radio group with arrow-key support; label "4 of 5 stars"). Never wraps (BK-H17).
- Submit is disabled until a star is chosen. On success the block shows "You rated this ★★★★☆" and the comment; focus moves to that text.
- `?action=rate` scrolls to and focuses the first star.

**Uncertain result for any of the three:** "We couldn't confirm whether this went through." The page reads the order again (a GET) and shows the real status. The action button only comes back if the backend still allows it. Nothing is resent automatically.

### 4.5 Proof block

- Delivery proof (h3 "Delivery proof"): photo and signature as thumbnails with a visible zoom icon, captured time, "Amount collected ₱620.00" when present, "Payment: Paid", "Rider note: …" when present (mobile "Remarks" label). One "View delivery spot on map" link (mobile shows a map of the spot; parity).
- Pickup proof (h3 "Pickup proof"): photo, captured time, "Rider note: …". No location link.
- Viewer: a dialog where the image fills the viewport (contained), with a × close button at the top right (accessible name "Close photo").
- Expired signed image URLs: on an image load error the page re-reads the order once, silently (a GET). If it fails again: "Photo unavailable right now." No Refresh proof or Refresh image link controls.

### 4.6 History block

- h2 "History". Newest first (mobile reverses). Each row: label (with the pickup/delivery phase for batched and assigned), timestamp, and the backend remark as secondary text when present (mobile shows remarks).
- No Refresh button (polling).
- Long histories show all rows; they are short in practice (one row per status change).

### 4.7 Details block

| Group | Rows |
| --- | --- |
| Route | Pickup address; Booked by {orderedByName} · {orderedByContact}; Recipient {name} · {contact}; Delivery address |
| Schedule | Pickup {long date}; Delivery {long date}; Delivery time {label} |
| Parcel | What's inside; size and weight; handling tags (Fragile, Keep upright, Perishable as tags); handling notes. Only declared values, as mobile `_HandlingSummary` |
| Payment | Delivery fee; Item amount to collect (only with COD); Recipient pays (total); Payment {status} |

Removed: "Cash on delivery: Yes" (the amount row says it), "Flat delivery fee" → "Delivery fee".

### 4.8 Controls

| Control | Where | Primary |
| --- | --- | --- |
| Orders (back link, keeps the filter and search the member came from) | above the status block | |
| Call rider | status block, `out_for_delivery` | **yes** in that status |
| Reschedule delivery | status block | **yes** for `failed_attempt`; secondary for confirmed, batched, assigned |
| Cancel booking | status block | danger, never primary |
| Rate delivery (stars, comment, Submit rating) | status block | **yes** for delivered with `canRate` |
| Book a delivery | status block, cancelled only | |
| Open in Google Maps | tracking | |
| Photo thumbnails (zoom), View delivery spot on map | proof | |
| Book another delivery, Save address | one-time notice after booking | |

Statuses with no action (out_for_pickup, picked_up, in_transit, arrived_at_hub, rescheduled, returned_to_sender, delivered and rated) have no primary button. The status block is then read-only, which is the honest state.

### 4.9 States

| State | What the member sees |
| --- | --- |
| Loading | Status block skeleton (heading bar, two lines), then skeleton details. |
| Not found or not the member's order (404) | h1 "Order not found", "Check the reference, or find it on the Orders page." and a link to `/member/orders`. |
| Load error | h1 "This order could not be loaded", the backend message and Try again. |
| Poll error after a good load | Data stays; "Couldn't update. Trying again." replaces "Updated…". |
| Tracking error | Inside the tracking block: "Live location is unavailable right now. We'll keep trying." The ETA in the status block stays. |
| Action pending | The button shows "Cancelling…", "Rescheduling…" or "Submitting…" and is disabled. |
| Long content | Addresses and notes wrap. Remarks up to 500 characters wrap. |

### 4.10 Wireframe, desktop (`out_for_delivery`)

```
 ‹ Orders
 ┌──────────────────────────────────────────────────────────────────────────┐
 │ Out for delivery                                                          │
 │ REF-1042 · Booked Oct 1                                                   │
 │ Arriving around 10:25 AM                                                  │
 │ ┌──────────────────────────────────────────────┐                          │
 │ │ (JD) Juan Dela Cruz · ABC 1234 · ★ 4.8 (120)  │   [ Call rider ]         │
 │ └──────────────────────────────────────────────┘                          │
 │                                                     Updated 10:12 AM      │
 └──────────────────────────────────────────────────────────────────────────┘
 ┌───────────────────────────────────────────────┐ ┌───────────────────────┐
 │ Live tracking        [GPS active] 1 min ago   │ │ Details               │
 │ ┌───────────────────────────────────────────┐ │ │ Route                 │
 │ │            map: rider ● → destination ◆   │ │ │ Pickup 12 Mabini…     │
 │ └───────────────────────────────────────────┘ │ │ Recipient Maria       │
 │ To 789 EDSA, Quezon City  Open in Google Maps │ │ Santos · 0918…        │
 ├───────────────────────────────────────────────┤ │ Delivery 789 EDSA…    │
 │ Pickup proof                                  │ │ Schedule              │
 │ [photo 🔍]  Oct 2, 9:14 AM · Rider note: …    │ │ Pickup Thu, Oct 2     │
 ├───────────────────────────────────────────────┤ │ Delivery Fri, Oct 3   │
 │ History                                       │ │ Parcel  Documents     │
 │ Out for delivery          Oct 3, 9:40 AM      │ │ Payment               │
 │ Batched (delivery)        Oct 3, 6:00 AM      │ │ Delivery fee ₱120.00  │
 │ Picked up                 Oct 2, 9:14 AM      │ │ Recipient pays ₱620   │
 │ …                                             │ └───────────────────────┘
 └───────────────────────────────────────────────┘
```

### 4.11 Wireframe, phone (`confirmed`)

```
‹ Orders
Confirmed
REF-1050 · Booked Oct 1
Pickup Thu, Oct 2 · Delivery Fri, Oct 3,
morning
[ Reschedule delivery              ]
[ Cancel booking                   ]  (danger outline)
                    Updated 10:12 AM
─────────────────────────────────────
History
Confirmed            Oct 1, 3:00 PM
Order placed         Oct 1, 3:00 PM
─────────────────────────────────────
Details
Route
Pickup   12 Mabini St, Malolos
Recipient Maria Santos · 0918…
Delivery 789 EDSA, Quezon City
Schedule …
Parcel   Documents
Payment  Delivery fee ₱120.00 …
```

Phone (`out_for_delivery`): status block (heading, "Arriving around 10:25 AM", rider row with a full-width Call rider), then the map at 240 px tall, all within about 700 px from the top (today the ETA is about 1,800 px down).

### 4.12 Removed or changed on order detail

| Item | Source | Change |
| --- | --- | --- |
| Reference as a 56 px h1, status as a 12 px chip | BK-H2, review §5.1 | Status label is the h1; the reference is secondary text. |
| ETA and rider below four static cards | BK-H1 (sev 4) | In the status block. |
| Four equal cards before anything that changes | review §3, §5.2 | One Details block, last (right column on desktop). |
| Actions after the cards; mixed button styles | FE-MEM-12a move ×2, review §5.3 | Actions in the status block with one button system. |
| Refresh (history), Refresh tracking, Refresh proof ×2, Refresh image link | FE-MEM-12a/12m/12d delete, BK-H3, D5, D6 | Deleted; polling and one silent re-read for images. |
| Show rider map toggle + Open recorded location | FE-MEM-12m merge ×2 | Map open by default; one "Open in Google Maps" for the address. |
| Reported accuracy, raw location links, "Model estimate" | D8, D9, BK-H14 | Deleted (§15.2, §15.4). |
| Call rider as small underlined text | FE-MEM-12m keep | Button, primary in that status. |
| View recorded location on pickup proof | FE-MEM-12m delete | Deleted. |
| View recorded location ×2 on delivered | FE-MEM-12d delete | One "View delivery spot on map" on the delivery proof (mobile parity). |
| Pickup proof before delivery proof | FE-MEM-12d keep note | Delivery proof first. |
| Rate delivery after the cards, in a dialog | FE-MEM-12d move | Inline in the status block. |
| "Confirm cancellation" in brand red with "Close" | FE-MEM-13c rewrite, BK-H13 | Danger role; "Cancel booking" / "Keep booking". |
| Empty reschedule date | FE-MEM-13r rewrite, BK-H6 | Prefilled (4.4); capacity before submit. |
| Wrapping star radios | FE-MEM-13g rewrite, BK-H17 | One row of five stars. |
| Proof viewer "Close image" button and small image | FE-MEM-14 rewrite, BK-H18 | × icon; image fills the viewport. |
| "REF-001 · confirmed", "Payment: paid", Title Case badges | BK-H9, copy | Label map. |
| Three date formats | BK-H9 | Section 1.2. |
| Unlabelled proof remarks | copy | "Rider note: …". |
| "Cash on delivery: Yes", "Flat delivery fee" | copy | Removed / "Delivery fee". |
| "The expected time has passed… check the tracking above." | copy | "Running late. It was expected around 10:25 AM." |
| Same-day message: heading plus 3-line policy | FE-MEM-11, BK-H16 | Status block with deadline and countdown, one line of policy. |
| "← Orders" link | FE-MEM-12a keep; D30 (repeats the nav) | Kept, because it returns to the filtered, searched list the member came from, which the nav link does not. |

---

## 5. Verdict coverage check

Every delete, merge, rewrite and move verdict in `review-booking-orders.md` §1 and in `review-shell-home-orders.md` §1.5 and §1.8 is handled above. The rows below are the ones not handled as the review proposed.

| Verdict | Decision | Reason |
| --- | --- | --- |
| FE-MEM-09 Back, rewrite: add per-section Edit links on review | Rejected (made obsolete) | The review step is removed (3.1); every field stays editable. |
| FE-MEM-10/11 "Use one Save these addresses checkbox group" after booking | Changed | Moved before submit, as mobile does (`_promptSaveAddressesBeforeSubmit`, `:713-726`), as one checkbox per unsaved leg. |
| FE-MEM-13r "Pre-fill the current delivery date" | Changed | Prefill the next valid date; the backend refuses the current one. |
| FE-MEM-12a "← Orders" (keep) against D30 (duplicate) | Kept | Restores the list state. |
| SH-H20 / MEM-05 "Returned filter" | Rejected for now | Mobile has four filters; returned orders show under All. Open question 4. |
| MEM-01 Find an order "(or delete)" | Rewrite chosen | The owner requirement asks Home to present search. |
| D24 "200 most recent" note (described as technical) | Rewritten, not deleted | The owner rule requires saying when older orders are not covered. |
| MEM-01 "Confirm email" notice container, SHELL-06 offline | Handed off | Agent A/C components; this document only reserves their place and disables writes offline. |
| BK review top-10 #10 (tokens, type scale) | Handed off | Agent A's layout principles. |

---

## 6. Findings for `docs/PLAN.md` (backend and mobile, not website changes)

1. **Cancel after pickup.** `cancelBooking` allows `batched` and `assigned` (`booking.service.ts:739-747`). An order goes back to `batched` after `arrived_at_hub` (A.2), so a member can cancel a parcel that is already at the hub, and the stop-removal code only handles batches. BUSINESS-RULES §12.1 says members cannot cancel `batched` or `assigned` at all. The website follows the code. Add this case to the existing finding.
2. **Mobile Orders "Ongoing" leaves out `failed_attempt`** (`member_orders_screen.dart:246-251`), and counts `returned_to_sender` as ongoing. The website uses the backend's closed set.
3. **List response shape.** Home's attention rules read `estimatedDeliveryMinutes`, `etaComputedAt`, `failedAttemptCount`, `intradayExpiresAt` and `updatedAt` from `GET /bookings` items. The service spreads the order row, but the OpenAPI file has no response schemas, so the contract test cannot check them. Needs the staging check.
4. **Same-day outcome is read from history remark text.** A machine-readable field (for example an intraday outcome on the order) would be safer. Backend request, not a website change.

---

## 7. Open questions for the owner

1. **One-page booking.** Approve dropping the three steps and the review page (3.1), and choosing an address straight from search with an "Adjust pin" option instead of a confirm step per leg (3.2).
2. **Rating prompts on Home.** They need up to 3 extra `GET /bookings/:id` requests per Home visit, because the list has no `canRate`. Keep them, or keep the rating prompt on order detail only?
3. **Status words.** Keep the app's words in sentence case ("Batched", "Assigned", "Arrived at hub") so both clients match, with the explanation line underneath? Friendlier words would need the same change in the app.
4. **Returned filter.** Add a fifth "Returned" filter on the Orders page (website only), or keep mobile's four?
5. **Perishable.** The DTO accepts `isPerishable`, but neither client offers it. Keep it out?
6. **Same-day.** It stays hidden until the Phase 5 staging check passes. Confirm it should then show as the second choice card, with no "coming soon" state before that.
7. **Default delivery time.** Mobile sends Morning by default. Match it (this design), or default to Any time so no preference is sent unless the member picks one?
8. **Staging check of list fields** (finding 3). Home's ETA and failed-attempt cards depend on it.
9. **Same-day fee.** The backend charges a flat ₱100 for same-day, but the settings fee is what both clients quote. Until the backend is fixed, should the same-day summary say "Fee confirmed on the order" instead of a number?
10. **Address notes in booking.** Mobile's "Remarks" field is saved only with a saved recipient address. This design shows it only when "Save recipient" is ticked. Confirm that is enough.
