# UI audit: booking and the order lifecycle

Scope: states FE-MEM-06 to FE-MEM-14. That is booking step 1, the location picker, step 2, review, confirmation, same-day progress, order detail (confirmed, out for delivery with tracking, delivered with proof), the cancel, reschedule and rating dialogs, and the proof viewer.

Code: `src/features/bookings/scheduled-booking.tsx`, `booking-draft.ts`, `save-booked-address.tsx`, `intraday-progress.tsx`, `order-detail.tsx`, `order-actions.tsx`, `order-tracking.tsx`, `order-proof.tsx`, `rider-map.tsx`, `src/components/orders/delivery-estimate.tsx`, `parcel-lines.tsx`, `src/features/addresses/location-picker.tsx`, `src/lib/maps/loader.ts`, `src/app/globals.css`, `src/styles/tokens.css`.

Evidence used:

- Every desktop and phone screenshot for these states. I cut the phone captures into 3000 px strips so I could read them.
- `tests/browser/inventory/desktop/FE-MEM-{06..14}.aria.yml` and `tests/browser/inventory/states.ts`.
- `metrics.json` and `axe-baseline.json`. Axe found no violations in any of these states.
- The backend: `backend/src/modules/booking/booking.service.ts` and `dto/*.ts`, plus `docs/architecture/BUSINESS-RULES-AND-PROTOCOLS.md`. `renier-express` is at `e160a3b`.
- The mobile app: `create_booking_screen.dart` and `booking_detail_screen.dart`.

`ground-truth.md` did not exist while I wrote this.

Fixture caveats. These are not product bugs, but they show up in the screenshots:

- Every order history stops at "Confirmed", even for delivered orders.
- Both proofs carry the remark "Received by recipient".
- The map is forced into its unavailable state.
- On the phone, proof photos below the fold are blank because of `loading="lazy"`.

## Summary

The booking flow is technically careful. It revalidates fee and capacity, refuses to send a write twice, and handles uncertain results. Its weakness is presentation:

- It asks the member for things the app already knows. Default addresses and dates are not filled in.
- It shows the same money box twice on phones.
- It nests a card inside a card inside a card.
- It ends by asking the member to "save" addresses they just picked from their saved list.

The order detail page has the hierarchy upside down:

- The reference code is a 56 px h1.
- The status is a 12 px chip in the corner.
- Four equal-weight cards of static data come next.
- The things that change and matter (ETA, rider, next action) come after them. On a phone, the ETA is about 1,800 CSS px down the page.
- One out-for-delivery page has four separate refresh controls, although the page already polls every 15 to 30 s.

---

## 1. Control inventory

The site header (logo, Home, Orders, Saved addresses, Help, bell, account) is reviewed elsewhere and left out here. The endpoint column gives the website route; the Next server proxies each one to the backend route with the same name.

### FE-MEM-06 Booking step 1 (`scheduled-booking.tsx`)

| State | Control (label) | Type | Member job | Endpoint triggered | Verdict | Reason |
|---|---|---|---|---|---|---|
| 06 | Saved addresses (next to the h1) | link | Manage addresses | navigates to `/member/saved-addresses` | delete | It duplicates the nav link one row above. Clicking it throws away the draft, which lives only in `useState` (scheduled-booking.tsx:53, 250-252). |
| 06 | Schedule a delivery | radio | Choose the service | none | move | A service decision placed above the stepper as an unlabelled fieldset (254-298). Make it the first question inside step 1 as two choice cards, with the cutoff state on the same-day card. |
| 06 | Request same-day pickup | radio | Choose the service | none (later `POST /api/customer/bookings/intraday`) | move | Same as above. |
| 06 | Booking progress 1/2/3 | list (not interactive) | Orientation | none | rewrite | It is not clickable, so you cannot jump back to step 1 from review. On the phone the labels wrap to two lines (CSS 1325-1331). |
| 06 | Saved pickup address | select | Reuse a pickup | `GET /api/customer/addresses` (on load) | rewrite | Starts empty even when a default exists. `choice` starts as `""` (696) and `isDefault` is only used to print " (default)" (720). Mobile auto-applies the default sender address (create_booking_screen.dart:208-226). The placeholder "Choose a saved address or select a location below" is cut off on the phone. |
| 06 | Choose location (pickup) | button | Pick on the map | loads Google Maps; settings `GET /api/customer/settings` | merge | Merge with the select into one "Pickup address" control: saved addresses at the top and "Use a new address" at the bottom. Two controls for one field is the main source of clutter in step 1. |
| 06 | Saved recipient address | select | Reuse a recipient | none (cached addresses) | rewrite | Same as the pickup select. |
| 06 | Choose location (recipient) | button | Pick on the map | loads Maps | merge | Same as the pickup button. |
| 06 | Recipient name | textbox | Who receives | none until submit | keep | Autofilled from a saved recipient (368-378), which is good. |
| 06 | Recipient mobile number | textbox | Contact | none | keep | No format hint (09XXXXXXXXX). The rule exists in `input-rules.ts`, so show it. |
| 06 | Continue | submit | Next step | none (validated locally by `contactError`) | keep | Errors show in one block above the form (307-311), not next to the field. |

### FE-MEM-07 Location picker, map unavailable (`location-picker.tsx`)

| State | Control | Type | Member job | Endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| 07 | Retry map | text button inside the error | Recover | reloads the Maps JS | keep | |
| 07 | (blank map canvas, 320 px) | group | Pick a point | Maps | rewrite | When the map fails, a 320 px empty grey box still renders (343-348, CSS 1204-1210). Hide it in the error state. |
| 07 | Use center of map | text button | Pick the map centre | none | delete | Dragging the pin already sets the point. A link-styled, centred, disabled control (349-356) with no visible state reads as broken. |
| 07 | Use my current location | text button | Geolocate | browser geolocation, then reverse geocode | rewrite | Useful. Make it a secondary button with an icon beside the search box, not a centred underlined link. |
| 07 | Confirm location | button | Commit the point | none | keep | Disabled with no reason given. Say "Choose a point first". |
| 07 | Cancel | button | Abandon | none | keep | Opening the picker calls `onChange(undefined)` (location-picker.tsx:61), so the old value disappears while the picker is open, and the Continue validation fails if the member then leaves without cancelling. |

### FE-MEM-08 Booking step 2

| State | Control | Type | Member job | Endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| 08 | What are you sending? | textarea (3 rows) | Describe the item | none | keep | Required by the DTO. The only required field on this step, and it looks the same as the optional ones. |
| 08 | Length / Width / Height / Weight | 4 textboxes | Declare size | none | move | Optional. Collapse them under "Add size, weight or handling (optional)". Right now they take 25% of the step's height. |
| 08 | Fragile | checkbox | Handling flag | none | move | Into the same collapsed group. |
| 08 | Keep upright | checkbox | Handling flag | none | move | Into the same collapsed group. |
| 08 | Handling notes | textarea | Instructions | none | move | Into the same collapsed group. |
| 08 | Collect payment for the item on delivery | checkbox | Turn on COD | none | rewrite | Pair it with the amount field and a running total. The copy beneath it ("The delivery fee is collected even when no item payment is due.") belongs in the total box, which already says this. |
| 08 | Item amount (PHP) | textbox (only when COD is on) | COD amount | none | keep | |
| 08 | Pickup date | date | Schedule | none | rewrite | Empty by default. WebKit shows today (10/17/2026) in grey, which looks like a value but is before the stated "Earliest pickup: 2030-10-01". Default it to the earliest pickup date, as mobile does (create_booking_screen.dart:108-109, 165-168). |
| 08 | Delivery date | date | Schedule | `GET /api/customer/ai/capacity/:date` on change | rewrite | Default it to pickup + 1 (mobile does this). Capacity appears only after a date is picked (545-550) and then sits below the time window. |
| 08 | Preferred time window | select | Delivery slot | none | keep | The review step shows the raw value ("morning") (593). |
| 08 | Back | button | Previous step | none | keep | |
| 08 | Review booking | submit | Next | `GET /api/customer/settings` + capacity (114-123) | keep | |

### FE-MEM-09 Review

| State | Control | Type | Member job | Endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| 09 | Delivery option radios (disabled) | radio x2 | none | none | delete | Shown faded at the top of review (255). A disabled control the member cannot act on. Show the service as a line in the review. |
| 09 | Back | button | Edit | none | rewrite | It goes back one step only. Add "Edit" links on each review section (Pickup, Recipient, Parcel) that jump to the right step. |
| 09 | Confirm booking / Send pickup request | submit | Create the booking | `GET /api/customer/settings`, `GET capacity`, `POST /api/customer/bookings` or `/intraday` | keep | |

### FE-MEM-10 Confirmation, and FE-MEM-11 Same-day progress

| State | Control | Type | Member job | Endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| 10/11 | View booking | link | See the new order | `/member/bookings/:id` | keep | Should be the only primary action. |
| 10/11 | Your orders | link | List | `/member/orders` | delete | Duplicates the Orders nav link. "Book another delivery" is the useful second action. |
| 10/11 | Address label (pickup) | textbox, prefilled "Pickup" | Name a saved address | none | delete (conditionally) | Offered even when the pickup came from a saved address. The FE-MEM-10 setup picks `pickup-1` from the saved list (states.ts:109) and the page still says "Save pickup address". Mobile only offers this when no saved address matches (create_booking_screen.dart:400-424). |
| 10/11 | Save address (pickup) | button | Save | `GET /api/customer/addresses` + `POST /api/customer/addresses` | delete (conditionally) | Same as above. When it is shown, use one "Save these addresses" checkbox group, not two forms. |
| 10/11 | Address label (recipient) | textbox, prefilled "Recipient" | | none | delete (conditionally) | Same as above. "Recipient" is a useless default label; mobile defaults to the recipient's name. |
| 10/11 | Save address (recipient) | button | | `POST /api/customer/addresses` | delete (conditionally) | Same as above. |
| 11 | Refresh request status | text button | Poll | `GET /api/customer/bookings/:id` | delete | The query already polls every 15 s (intraday-progress.tsx:56-57). Keep a quiet "Updated hh:mm" line instead. It also sits glued above the money list with no spacing (screenshot FE-MEM-11). |

### FE-MEM-12-active Order detail, confirmed (`order-detail.tsx`, `order-actions.tsx`)

| State | Control | Type | Member job | Endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| 12a | ← Orders | link | Back | `/member/orders` | keep | |
| 12a | Reschedule | button (secondary) | Move the delivery date | opens dialog | move | Put it in a "What you can do" row directly under the status, not after four cards. |
| 12a | Cancel booking | text button | Cancel | opens dialog | move | It sits next to a bordered button, so the baselines and heights differ (screenshot 12-active, y≈1230). Move it with Reschedule. |
| 12a | Refresh (Order history) | text button | Re-fetch | `GET /api/customer/bookings/:id` | delete | The page polls every 30 s (order-detail.tsx:26). |

### FE-MEM-12-moving Out for delivery (`order-tracking.tsx`, `delivery-estimate.tsx`, `order-proof.tsx`)

| State | Control | Type | Member job | Endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| 12m | Refresh tracking | text button | Re-fetch the rider position | `GET /api/customer/bookings/:id/tracking` | delete | It already polls every 15 s (order-tracking.tsx:20-21). |
| 12m | Call rider | `tel:` link | Contact the rider | none | keep | Make it a button. It is the most useful control on the page and is styled as small underlined text. |
| 12m | Open recorded location | external link | See the rider on Google Maps | google.com/maps | merge | With "Show rider map". Two controls for the same point. Keep the embedded map, open by default, with Google Maps as a fallback link only when the map fails. |
| 12m | Show rider map | toggle text button | Embedded map | Maps JS | merge | Same as above. |
| 12m | Refresh proof | text button | Re-fetch | **the same order query** (order-detail.tsx:153) | delete | It does exactly what Order history's Refresh does. |
| 12m | Enlarge pickup proof photo | button (thumbnail) | Inspect the photo | signed media URL | keep | Its caption "Pickup proof photo · Enlarge" is 0.8 rem text inside the thumbnail. Use a visible zoom affordance instead. |
| 12m | View recorded location (pickup proof) | external link | Where the photo was taken | google.com/maps | delete | The member knows their own pickup address. Low value. |
| 12m | Refresh (Order history) | text button | Re-fetch | order query | delete | Same as above. |

### FE-MEM-12-delivered Delivered with proof

| State | Control | Type | Member job | Endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| 12d | Rate delivery | primary button | Rate | opens dialog | move | Correct and gated on `canRate` (order-actions.tsx:53). Place it in the status header ("Delivered. How was it? Rate delivery"). |
| 12d | Refresh proof (x2) | text button | Re-fetch | order query | delete | Three refresh controls on a terminal order, all calling the same query. |
| 12d | Enlarge pickup proof photo / delivery proof photo / recipient signature | buttons | Inspect | signed URLs | keep | Put the delivery proof first. It is the member's evidence; the pickup proof is secondary. |
| 12d | View recorded location (x2) | external links | | google.com/maps | delete | Keep at most one, on the delivery proof. |
| 12d | Refresh (Order history) | text button | | order query | delete | |

### FE-MEM-13 Dialogs

| State | Control | Type | Member job | Endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| 13c | Close | button | Dismiss | none | keep | Gets initial focus (correct for a destructive dialog). On the phone, Close and Confirm stack with different widths (screenshot 13-cancel phone). |
| 13c | Confirm cancellation | primary button | Cancel the booking | `GET /api/customer/bookings/:id`, then `PATCH …/cancel` | rewrite | A destructive action in brand red, which looks the same as every primary button. Use the error/danger style and the label "Cancel booking". Rename "Close" to "Keep booking". |
| 13r | New delivery date | date | Pick a date | none | rewrite | It starts empty and WebKit shows today greyed out. Pre-fill the current delivery date and show the remaining capacity for the chosen date before submit (capacity is only checked on submit, 146-148). |
| 13r | Close | button | | none | keep | |
| 13r | Confirm reschedule | button | Reschedule | `GET` order, `GET /api/customer/ai/capacity/:date`, `PATCH …/reschedule` | keep | |
| 13g | 1 star … 5 stars | 5 radios | Score | none | rewrite | They wrap to a second line ("5 stars" alone, screenshot 13-rating) because of `.rating-options` flex-wrap with 8 px padding (CSS 464-475). Use a single row of 5 star buttons, as mobile does inline (booking_detail_screen.dart:1540). |
| 13g | Comment (optional) | textarea + 0/500 | Feedback | none | keep | |
| 13g | Close | button | | none | keep | |
| 13g | Submit rating | button | Rate | `GET` order, `POST …/rating` | keep | |

### FE-MEM-14 Proof viewer

| State | Control | Type | Member job | Endpoint | Verdict | Reason |
|---|---|---|---|---|---|---|
| 14 | Close image | button (secondary) | Dismiss | none | rewrite | A full-size bordered button in the header row. Use an "×" icon button in the top-right corner. The dialog is 1100 px wide but the image is shown small and centred inside it with a large white frame (screenshot 14). |

Control count: 13 states, 66 inventory rows (repeated controls such as the x2 rows are counted once). Verdicts: keep 23, delete 17, move 9, rewrite 13, merge 4. Every refresh control on the order page is a delete.

---

## 2. Booking flow analysis

### Fields and decisions in order (scheduled)

| # | Step | Field / decision | DTO (`create-booking.dto.ts`) | Website default | Mobile default | Could be |
|---|---|---|---|---|---|---|
| 1 | above steps | Service: scheduled / same-day | separate endpoint | scheduled | scheduled toggle | kept, moved into step 1 |
| 2 | 1 | Saved pickup address (select) | – | empty | default sender address applied | default-filled |
| 3 | 1 | Pickup location (map) | `pickupAddress`, `pickupLat`, `pickupLng` **required** | empty | from default | merged with #2 |
| 4 | 1 | Saved recipient address | – | empty | empty | kept |
| 5 | 1 | Recipient location (map) | `dropoffAddress/Lat/Lng` **required** | empty | empty | merged with #4 |
| 6 | 1 | Recipient name | `recipientName` **required** | empty (filled by a saved recipient) | same | kept |
| 7 | 1 | Recipient mobile | `recipientContact` **required** | empty | same | kept |
| 8 | 2 | What are you sending? | `itemDescription` **required** | empty | empty | kept |
| 9–12 | 2 | Length / width / height / weight | optional (dimensions all-or-none) | empty | empty | collapsed |
| 13–14 | 2 | Fragile, keep upright | optional | off | off | collapsed |
| – | – | Perishable | `isPerishable` optional | **not offered** | not offered | parity holds; note for the owner |
| 15 | 2 | Handling notes | optional | empty | empty | collapsed |
| 16 | 2 | Collect payment on delivery | `paymentOnDelivery` optional | off | off | kept |
| 17 | 2 | Item amount | `codAmount`, required when COD is on | – | – | kept |
| 18 | 2 | Pickup date | `preferredPickupDate` **required** | **empty** | earliest bookable | default to earliest |
| 19 | 2 | Delivery date | `preferredDeliveryDate` **required** | **empty** | pickup + 1 | default to pickup + 1 |
| 20 | 2 | Time window | optional | No preference | Morning | kept |
| 21 | 3 | Confirm | – | – | – | kept |

Sender name and contact are not sent by the website. Mobile shows an editable "Sender Name" field (create_booking_screen.dart:907-930) but does not send it either (input at 757-775). The website's "Pickup uses your account name and mobile number." is correct, and could be one line in the review instead of a whole "Sender" section on step 1.

Website-only elements:

- The duplicate "Saved addresses" link.
- The three-step stepper. Mobile is one scrolling form.
- The second phone-only total (`.mobile-booking-total`, 603-613).
- The post-booking save-address forms, which are always shown.

### Counts

- 3 steps, plus the confirmation.
- 21 inputs and decisions in the scheduled flow. 8 are DTO-required (counting each address triplet as one decision). 12 are optional.
- Required decisions the member must make from scratch: 7 (pickup location, dropoff location, name, mobile, description, two dates).
- With mobile-style defaults (default pickup, default dates) this drops to 4 for a repeat member: dropoff, name, mobile, description. A saved recipient covers dropoff, name and mobile in one choice.
- Interactive controls rise from 18 (step 1) to 25 (step 2). The map picker adds 5 more per open picker, and both can be open at once.

### What to default, reorder or remove

1. Pre-select the default saved pickup address (`isDefault`). Pre-fill the dates with the earliest pickup date and pickup + 1.
2. Merge "Saved … address" and "Choose location" into one address control per leg. Remove the nested `.location-field` border (CSS 1195-1200) that puts a card inside the form card.
3. Collapse the 7 optional parcel fields behind a single disclosure. Optional fields currently take more space than required ones.
4. Show capacity next to the delivery date as soon as the date is set. That is already possible because it is a query (75-85).
5. Remove the disabled delivery-option radios from review and the duplicate total on phones.
6. Show the confirmation's save-address offer only for addresses that do not match a saved one. Use the existing `matchingSavedAddress` helper.

Mobile comparison: mobile reaches the same request with fewer decisions because it pre-fills addresses and dates. The website adds a stepper but no benefit from it: no per-step summary, no jump-back, and the draft is lost on navigation.

---

## 3. Order detail analysis

Reading order on the page (order-detail.tsx):

1. h1 reference with the badge (47-52).
2. Same-day message (53).
3. Four cards: Pickup, Delivery, Package, Payment (54-128).
4. Actions (136).
5. Tracking (137-139).
6. ETA (140-142).
7. Failed attempts (143-148).
8. Pickup proof, delivery proof (149-162).
9. History (163-191).

| Status | Member needs first | What the page shows first | Shown but not actionable | Actions vs backend |
|---|---|---|---|---|
| confirmed (12-active) | "Confirmed. Pickup on 1 Oct, delivery on 2 Oct", then Reschedule / Cancel | 56 px "REF-001" and a 12 px "Confirmed" chip. Dates are grey ISO strings at the bottom of the Pickup and Delivery cards ("2099-10-01"). Actions only appear after four cards; on the phone that is below the first screen (page is 1,517 CSS px). | Package card holding one word ("Test parcel") at half width. Payment "Cash on delivery: Yes" restates the line below it. | Website `canCancel` = order_placed, confirmed, batched, assigned. `canReschedule` = confirmed, batched, assigned, failed_attempt (`src/lib/api/order-actions.ts:16-19`). These match `booking.service.ts:729-834` exactly. **But** BUSINESS-RULES §12.1 says members cannot cancel `batched` or `assigned`. The backend and its own doc disagree. Record this in docs/PLAN.md for the owner. |
| out_for_delivery (12-moving) | "Out for delivery. Expected around 10:25 AM", the rider's name, and Call rider | The same four static cards first. Tracking starts about 1,250 CSS px down on the phone and the ETA about 1,800 CSS px down. On desktop the ETA is at about 1,300 px, below the 720 px viewport. | "Reported accuracy: approximately 12 metres", "Model estimate · Calculated …" (developer wording, delivery-estimate.tsx:8-13). "View recorded location" for the pickup photo. Four refresh controls. | No cancel or reschedule shown. Correct: the backend refuses both. |
| delivered (12-delivered) | "Delivered on …", delivery proof, Rate delivery | Four cards, then Rate delivery, then the **pickup** proof before the delivery proof. | Two "View recorded location" links. Two "Refresh proof" buttons on a terminal order. "Payment: paid" in lower case (order-proof.tsx:160). | Rate is gated on `delivered && canRate && !rating`. Matches the backend. |
| same-day order_placed (11) | Deadline countdown and outcome | Correct heading "Waiting for rider response", but followed by a 3-line policy paragraph and then two "Save address" forms. | The save-address forms. | – |

Other issues on this page:

- **Dates come in three formats on one page.** Cards show ISO (`slice(0,10)`, order-detail.tsx:69, 80). History and proofs show "Sep 1, 2026 at 8:00 AM". Dialogs show ISO again (order-actions.tsx:278).
- **Status text depends on CSS.** The badge is "Out For Delivery" (CSS `text-transform: capitalize`, globals.css:1107). The dialog context says "REF-001 · confirmed" in lower case (order-actions.tsx:262-264). The timeline says "Order Placed". Map statuses to member labels in one place.
- **Proof remarks have no label.** They render as plain text (order-proof.tsx:156). In the fixture this makes the *pickup* proof read "Received by recipient", which is nonsense. Mobile labels it "Remarks" (booking_detail_screen.dart:1635).
- **The phone page is very long.** Delivered and rating pages are 2,999 CSS px, about 4.5 iPhone screens. Two proof cards with 220 px thumbnails, the four static cards stacked, and three refresh rows fill it. Mobile puts the summary (status) first and the ETA second (booking_detail_screen.dart:483-490).

---

## 4. Heuristic evaluation (Nielsen)

| ID | Heuristic | State(s) | Evidence | Sev |
|---|---|---|---|---|
| BK-H1 | 1 Visibility of system status | 12-moving | The ETA and rider are below four static cards. Phone ETA is about 1,800 CSS px down (12-moving phone). order-detail.tsx:54-142 | 4 |
| BK-H2 | 1 Visibility of system status | 12-* | The status is a 0.75 rem chip; the h1 is the reference code at up to 3.5 rem. globals.css:27-31, 1099-1108 | 3 |
| BK-H3 | 8 Aesthetic and minimalist design | 12-moving, 12-delivered | Four refresh controls; three call the same query. order-detail.tsx:153, 160, 166-173; order-tracking.tsx:45-52 | 3 |
| BK-H4 | 2 Match with the real world | 10, 11 | Offers to "Save pickup address" for an address just chosen from saved addresses. scheduled-booking.tsx:222-237; states.ts:109 | 3 |
| BK-H5 | 7 Flexibility and efficiency | 06, 08 | The default address is not pre-selected and the dates are empty. Mobile fills both. scheduled-booking.tsx:696, 497-516 | 3 |
| BK-H6 | 5 Error prevention | 08, 13-reschedule | An empty date input shows today greyed out, which looks like a value but is below `min`. Screenshots 08 and 13-reschedule. | 2 |
| BK-H7 | 3 User control and freedom | 06–09 | The "Saved addresses" link next to the h1 discards the whole draft (useState only). scheduled-booking.tsx:250-252 | 3 |
| BK-H8 | 3 User control and freedom | 09 | Review has only "Back" (one step) and no per-section edit. The stepper is not clickable. scheduled-booking.tsx:299-306, 614-626 | 2 |
| BK-H9 | 4 Consistency and standards | 12-*, 13-* | Three date formats and three status capitalisations on one page (see section 3). | 2 |
| BK-H10 | 8 Aesthetic and minimalist design | 08, 09 (phone) | The total box appears twice: `.mobile-booking-total` inside the form and the aside below it (09 phone strip). globals.css:1305-1322 | 2 |
| BK-H11 | 6 Recognition rather than recall | 07 | Map failure leaves a blank 320 px canvas and disabled "Use center of map". The error says "use your saved locations", but those are in a select above the picker. loader.ts:34; location-picker.tsx:343-356 | 2 |
| BK-H12 | 9 Help users recover from errors | 06, 08 | All validation shows as one message above the form (`report`, scheduled-booking.tsx:89-92, 307-311), not on the field. `aria-invalid` is never set in this form. | 2 |
| BK-H13 | 5 Error prevention | 13-cancel | The destructive confirm is styled exactly like every other primary button and paired with a neutral "Close". | 2 |
| BK-H14 | 2 Match with the real world | 12-moving | "Model estimate", "Reported accuracy: approximately 12 metres", "Last recorded: … (Philippine time)" next to "This is an older or unverified location." delivery-estimate.tsx:8-13; order-tracking.tsx:105-119 | 2 |
| BK-H15 | 8 Aesthetic and minimalist design | 06, 07 | Card inside card inside card: form `.card` > `.location-field` bordered box > `.map-canvas` bordered box. globals.css:116-121, 1195-1210 | 2 |
| BK-H16 | 10 Help and documentation | 08 (same-day), 11 | A 3-sentence policy paragraph is shown at the moment of choosing a date and again while waiting. scheduled-booking.tsx:563-568; intraday-progress.tsx:24-27 | 1 |
| BK-H17 | 4 Consistency and standards | 13-rating | The rating control wraps "5 stars" to its own line; mobile uses stars. globals.css:464-475 | 1 |
| BK-H18 | 8 Aesthetic and minimalist design | 14 | The 1100 px dialog shows a small centred image inside a large white frame. "Close image" is a full button. globals.css:508-519 | 1 |
| BK-H19 | 1 Visibility of system status | 09 | Disabled, faded delivery-option radios at the top of review (scheduled-booking.tsx:255). | 1 |

---

## 5. Visual design findings

1. **Inverted type hierarchy on order detail.** The h1 uses `clamp(2rem, 4vw, 3.5rem)` with `letter-spacing: -0.045em` (globals.css:27-31) for "REF-001". The status chip is 0.75 rem (1104). Section h2s are 1.2 rem (33). The most important fact is the smallest text in the header (12-active).
2. **Four equal cards for unequal content.** `.settings-grid` is 2×2 with no regard to content (globals.css:897-901). The Package card holds one line and has a large empty area (12-active, desktop y 800-1150). On the phone the four cards stack to about 1,250 CSS px before anything that changes.
3. **The action row mixes button styles.** A bordered "Reschedule" button (52 px tall, 0.95 rem, globals.css:86-99) sits beside an underlined "Cancel booking" text button (0.85 rem, 8 px padding, 981-993). The baselines and heights do not match (12-active, y≈1230).
4. **Booking step 2: the summary floats in the middle of the column.** The sticky aside (`.booking-summary { position: sticky; top: 24px }`, 1253-1256) is captured mid-column in 08 desktop. The two columns do not relate.
5. **Phone duplicate total.** Under 1,100 px both `.mobile-booking-total` (1315-1322) and the full aside render (09 phone).
6. **The confirmation card is narrow and long.** `.booking-success { max-width: 680px }` (1261-1263) holds three stacked sub-tasks (money, navigation, two forms). The right half of the desktop is empty (10, 11).
7. **No spacing rhythm in the same-day card.** The "Refresh request status" text button sits 8 px above the money `dl`, which has no top margin (11 desktop, y≈785-830). `.section-gap` is 24 px elsewhere.
8. **Map picker buttons are centred text links in a left-aligned form** ("Use center of map", "Use my current location", 07). They look like disabled links (`--primary-pressed` at reduced opacity).
9. **Proof thumbnails.** A fixed 220 px height with `object-fit: contain` (497-502) letterboxes portrait photos on a grey `--surface-alt` field. The caption is 0.8 rem (503-507).
10. **Dialog backdrop and buttons.** The backdrop is a hard-coded `#21191380` (1504-1506). Phone dialogs stack Close and the confirm button at different widths (13-cancel phone strip).
11. **The destructive colour is the brand colour.** "Confirm cancellation" uses `--primary` (#d33f49). The tokens define `--status-error` (#9f1239), but nothing uses it for destructive buttons.

### Inconsistent values (globals.css)

| Kind | Values in use | Tokens available |
|---|---|---|
| Body-scale font sizes in this area | 0.75 (badge, `.order-reference`), 0.8 (`.proof-thumbnail span`, `.booking-summary p`, `.timeline time`), 0.82 (`.booking-steps li`), 0.85 (`.text-link`, `.check-label`), 0.86 (`.field label`, `.notice`), 0.88 (`.detail-list`, `.mobile-booking-total`), 0.9 (inputs, select), 0.95 rem (`.button`) | none. 23 distinct font sizes in the file, 13 of them below 1 rem. |
| Spacing (px) | 2, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36… | `--space-1…8` are defined in tokens.css:35-40 and used **0 times** |
| Radius (px) | 6, 8, 10 (inputs, notice, map, proof), 12 (`.location-field`, button token), 14, 16 (card token), 20 (dialog), 24, 99, 999 | `--radius-sm/md/lg` used 4 times |
| Gaps inside one form | `.form-stack` 20, `.form-grid` 20, `.parcel-size` 12, `.field` 7, `.check-label` 9, `.actions` 12, `.rating-options label` 6 | |
| Hard-coded colours | `.notice.danger` #fff2ef / #912d25 / #eec5bd (968-972), `.notice.success` #eaf6f1 / #25634f / #b7d8ca (973-977), `.field-error` #a02923 (956), `aria-invalid` #ae312b (929), backdrop #21191380 (1505) | the status tokens exist (tokens.css:20-33) |

---

## 6. Copy findings (AGENTS.md: task headings, useful instructions, real statuses, actionable errors)

| Where | Text | Problem | Suggest |
|---|---|---|---|
| step 1, scheduled-booking.tsx:340 | "Pickup uses your account name and mobile number." | A useful fact, but given a whole "Sender" section | One line in the review: "Sender: Test Member, 0912…" |
| step 1 select, :714 | "Choose a saved address or select a location below" | Describes the layout, not the task. Cut off on the phone. | "Choose a saved address" |
| location field, location-picker.tsx:54 | "Choose a location." | Repeats the button label underneath it | Remove |
| picker, :313-316 | "Search for an address, choose a point on the map, or use your current location. Check the pin before confirming." | OK, but it shows even when search and map are both unavailable (07) | Show only the methods that work |
| loader.ts:34 | "Location search is currently unavailable. You can still use your saved locations." | "saved locations" means the select above, which the member has to find | "Search is unavailable. Pick a saved address above or try again." |
| step 2, :420 | "Enter all three sides, or leave them blank." | Fine | Keep |
| step 2, :486-488 | "The delivery fee is collected even when no item payment is due." | Repeats the summary box | Delete |
| step 2, :493-494 | "Earliest pickup: 2030-10-01. Daily cutoff: 20:00 Philippine time." | Instruction text detached from the field; ISO date | Use as the date field hint: "Earliest: Wed 1 Oct" |
| summary, :672-673 | "Collected from the recipient. The fee and availability are checked again before booking." | The second sentence is implementation detail | "Paid by the recipient on delivery." |
| review, :593 | "No time preference" / raw "morning" | Raw enum | "Any time" / "Morning" |
| confirmation | "Your orders" | Says the same as the nav link | "Book another delivery" |
| same-day, intraday-progress.tsx:24-27 | "If the deadline passes, wait for the updated booking before making another request. A declined or expired pickup moves to the next day; the requested delivery date is kept when it still fits." | Three clauses of policy while waiting | "If no rider accepts by 10:10 AM, we'll schedule pickup for tomorrow." |
| same-day, :70-77 | "Refresh request status" | It already polls | Remove |
| status badge, order-detail.tsx:50 | "Out For Delivery" (CSS capitalize) | Title Case from CSS | "Out for delivery" |
| dialogs, order-actions.tsx:263 | "REF-001 · confirmed" | Raw status in lower case | "REF-001 · Confirmed" |
| cancel, :267-268 | "This cancels the booking. You will need to create a new booking if you still need the delivery." | OK | Keep. Button: "Cancel booking" / "Keep booking" |
| reschedule, :273-275 | "Delivery will move to the selected date. Pickup stays on its current date unless it has not happened and that date no longer fits the new delivery schedule." | A double negative of backend logic | Show only the computed result (already at 281-288): "Pickup stays on 1 Oct." |
| delivery-estimate.tsx:8-13 | "Model estimate" / "Standard estimate" | Internal ETA source, means nothing to the member | Delete the source line |
| :33-35 | "The expected time has passed. The rider may still be on the way; check the tracking above." | Fine, but "above" relies on layout | "Running late. See the rider's location." |
| order-tracking.tsx:116-118 | "Reported accuracy: approximately 12 metres" | Sensor detail | Delete |
| :111-113 | "This is an older or unverified location. The rider may have moved." | Fine. Pair it with the age: "Last seen 5 min ago" | Use relative time |
| order-proof.tsx:66 | "Pickup proof photo · Enlarge" | An instruction glued to a caption | Caption "Pickup photo" plus a zoom icon |
| :160 | "Payment: paid" | Raw enum, lower case | "Payment: Paid" |
| :156 | (unlabelled remarks, e.g. "Received by recipient" under *Pickup* proof) | No label | "Rider note: …" |
| order-detail.tsx:92 | "Cash on delivery: Yes" | Redundant with the amounts below it | Delete the row |
| order-detail.tsx:98 | "Flat delivery fee" | "Flat" is pricing jargon | "Delivery fee" |

No slogans, "preview" labels or "browser version" text were found in this area.

---

## 7. Top 10 changes, ranked by member impact

1. **Rebuild the order detail header as a status block**, so the member sees status, ETA and next action without scrolling. Use the status label as the h1 ("Out for delivery") with the reference as secondary text. Below it put the ETA, rider name with Call rider, and the allowed actions (Reschedule, Cancel, Rate). Move Pickup, Delivery, Package and Payment into one compact "Details" section below. (BK-H1, BK-H2; order-detail.tsx:47-142)
2. **Remove all four manual refresh controls** on order detail and same-day progress. Polling already exists. Show "Updated hh:mm" instead. (BK-H3)
3. **Stop offering to save addresses that are already saved.** Hide `SaveBookedAddress` when `matchingSavedAddress` finds a match. When it is shown, use one checkbox per leg, labelled with the recipient's name. (BK-H4; scheduled-booking.tsx:222-237)
4. **Pre-fill the booking:** default pickup address, pickup date = earliest bookable, delivery date = pickup + 1. Show capacity inline on the date. This brings a repeat booking down to about four decisions, matching mobile. (BK-H5, BK-H6)
5. **Merge the saved-address select and the map picker** into one address control per leg, and remove the nested bordered boxes. (BK-H15; scheduled-booking.tsx:683-736, globals.css:1195-1210)
6. **Collapse the 7 optional parcel fields** behind "Add size, weight or handling (optional)". Pair the COD toggle with a live total. Delete the duplicate phone total. (BK-H10)
7. **Remove the draft-losing "Saved addresses" link** from the booking header and the disabled radios on review. Add per-section "Edit" links on review. (BK-H7, BK-H8, BK-H19)
8. **Map statuses, dates and enums to member labels in one module.** Use one date format ("Wed 1 Oct") and one status label set; stop relying on `text-transform: capitalize` and `replaceAll("_"," ")`. (BK-H9)
9. **Give destructive actions a danger style and clear labels** ("Cancel booking" / "Keep booking"). Pre-fill the reschedule date. Use a 5-star control for rating. (BK-H13, BK-H17)
10. **Adopt the existing tokens.** Replace 23 font sizes with a 5-step scale and the raw px spacing with `--space-*`. Use `--radius-*`, and status tokens for notices. Then put the delivery proof before the pickup proof and drop the "View recorded location" links. (Section 5)

### For the owner (backend, not website)

BUSINESS-RULES-AND-PROTOCOLS.md §12.1 says members cannot cancel `batched` or `assigned` orders. `booking.service.ts:737-747` allows it, and the website follows the service. One of them is wrong. Record this in docs/PLAN.md.
