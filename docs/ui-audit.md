# UI and UX audit (Phase 9.0)

Date: 2026-10-17. Website `origin/main` at `663221c`, `renier-express` at `e160a3b` (no newer upstream commits). Fixture data only; no staging calls.

This is the evidence for the overhaul. It records what is wrong and why. It does not propose screens yet: that is Phase 9.1, after the owner reviews this.

## Evidence

| File | What it holds |
| --- | --- |
| [ui-audit/ground-truth.md](ui-audit/ground-truth.md) | Member endpoints, the order status machine, the action matrix by status, booking rules, account states, mobile screen structure, task flows website vs app with step counts, surface that serves no job, parity checklist |
| [ui-audit/review-public.md](ui-audit/review-public.md) | Sign in, register, reset password, Help and content pages, account status, error pages |
| [ui-audit/review-shell-home-orders.md](ui-audit/review-shell-home-orders.md) | Navigation, account menu, inbox, Home, pending approval, delivery guide, Orders |
| [ui-audit/review-booking-orders.md](ui-audit/review-booking-orders.md) | Booking flow, location picker, same-day progress, order detail, cancel/reschedule/rate, proof |
| [ui-audit/review-account.md](ui-audit/review-account.md) | Saved addresses, Profile, confirm email, notification preferences |
| `ui-audit/metrics.json`, `ui-audit/axe-baseline.json` | Per state and project: page height, interactive element count, overflow, axe violations |
| `ui-audit/screenshots/{desktop,mobile}/*.jpg` | All 53 inventory states (`tests/browser/inventory/states.ts`) in WebKit, Desktop Safari and iPhone 13. Kept locally, not committed (30 MB) |

Each review has a full control inventory (every control, the member job it serves, the endpoint it calls, and a verdict), a Nielsen heuristic evaluation with severities, visual findings with `globals.css` line numbers, and copy findings.

## Diagnosis

The owner's verdict is right, but the cause is not the colours or the brand. Accessibility is clean: axe finds one violation, the wordmark contrast, which the inventory suite exempts as a logotype. Nothing overflows sideways at the project viewports. The problems are structural and come from four sources.

1. **Pages are organised around data, not the member's next step.** Order detail leads with the reference code as a 56px heading and the status as a 12px chip. The ETA is about 1,800px down on a phone. Home shows two tables in backend order with no "needs your attention" group, and the first order row starts about 970px down on desktop. Profile repeats order counts and links that already exist elsewhere.
2. **Controls exist for implementation reasons.** Five manual Refresh buttons sit beside data that already polls. "Refresh profile photo" recovers a lost upload response. "Use center of map", GPS accuracy, raw-coordinates links and "Model estimate" expose internals; business rules §15 says members must not see rider coordinates. "Save address" is offered for addresses that are already saved. Per-notification "Mark as read" exists because "View order" doesn't mark it read.
3. **The same action is reachable from several places on one screen.** Help is in the header and the account menu. Home has "View all orders" twice. Notification preferences has three entry points. The inbox has four ways to close it. Booking has two address controls per leg, and a "Saved addresses" link next to the heading that throws away the draft.
4. **No visual system.** The stylesheet uses 17 to 25 font sizes depending on the area, mostly between 0.72 and 0.95rem. There are 9 border radii. The `--space-*` tokens are defined and used zero times, and status colours are hard-coded beside matching tokens. Each page invents its own card. Dates appear in three formats, and statuses read "Out For Delivery" in one place and "confirmed" in another.

The website was built one complaint at a time. `WEBSITE-DESIGN-REQUIREMENTS.md` shows it: the notification panel has a row-by-row placement spec. The fix is a small set of principles and components, not more point rules.

## Baseline numbers (to compare after the overhaul)

| Measure | Now | Source |
| --- | --- | --- |
| Axe serious or critical violations | 1 rule (wordmark contrast), 17 public states, exempted | `axe-baseline.json` |
| Interactive elements, desktop, all 53 states | 885 (mean 16.7) | `metrics.json` |
| Busiest states | Paged inbox 62, Profile 30, Profile with email code 29, rating dialog 26, booking step 2 25 | `metrics.json` |
| Mean page height on phone | 1,325px | `metrics.json` |
| Longest phone pages | Terms 3,110px; order detail delivered, rating, proof 2,999px; out for delivery 2,907px | `metrics.json` |
| Book a delivery, no saved addresses | Website 17 steps / 7 decisions; app about 13 / 5 | ground-truth C |
| Book a delivery, saved addresses | Website 9 / 5; app about 7 / 3 | ground-truth C |
| Reset password | Website 10 / 5; app 9 / 4 | ground-truth C |
| Register with invite code | Website 9 / 8; app 7 / 6 | ground-truth C |
| Track an order | Website 2 clicks plus a long scroll plus "Show rider map"; app 1 tap with the map open | ground-truth C |
| Read a notification | Website 2–3 (stays unread); app 2 | ground-truth C |
| Control verdicts across the four reviews (approximate) | keep ~130, rewrite ~57, delete ~45, merge ~20, move ~14 | review tables |

## Worst findings by area

Severity 4 is a usability catastrophe and 3 is a major problem. Full lists are in each review.

**Home, Orders, navigation and inbox**
- Sev 4: on phones the order table scrolls sideways and the Status column is off-screen with no cue (`globals.css:456,820-826`).
- Home doesn't say what needs doing: no attention group, no ETA, no Track action.
- The Home search moves to the Orders page 250ms after you stop typing (`member-dashboard.tsx:20-28`), and the input is 150px wide on phones.
- The inbox has 62 controls when paged. "View order" doesn't mark the item read, and deleting one notification needs a dialog.
- The pending approval page is a dead end, with one sentence and the bell hidden.

**Booking and order detail**
- Order detail is upside down (status chip, four static cards, then actions, then tracking).
- Four manual refresh controls on a page that already polls.
- Booking doesn't prefill the default address or the dates, while the app does.
- After every booking, two "Save address" forms appear, even for saved addresses.
- Seven optional parcel fields get as much space as the required ones.
- Destructive buttons look like every other primary button.

**Account and saved addresses**
- Profile is half hub and half settings page, with 30 controls and 2,178px on a phone.
- The address "type" select duplicates the Pickup/Recipients tab and silently moves an address on edit.
- "Default" has no effect: the backend never clears other defaults, and booking doesn't use it.
- Add and edit address forms have no URL, so Back loses the input.
- Preferences spreads 8 checkboxes over four cards. Every failure shows the same generic message.

**Public and sign-in**
- Contact support has no contact details, and 7 links point to it.
- The rejected page says "Register again" but only offers Sign out.
- Suspended accounts have no page; the app has one.
- "Request a new code" sends no code.
- The error page's exit reloads the page that failed and drops the member navbar.

## Parity gaps found

- **Suspended screen:** missing (the app has one).
- **Same-day booking:** members can't use it, because `RENIER_API_INTRADAY_V1` is off (Phase 5 BLOCKED).
- **Profile photo upload:** in both (corrected in Phase 9.1: the mobile app has it in `profile_avatar.dart`).

## Decisions needed from the owner before Phase 9.1

1. **Contact support:** publish real contact channels, or remove the page and its links.
2. **Profile photo upload:** keep it (website-only) or remove it to match the app.
3. **"Default" saved address:** remove it, or ask for a backend rule so it means something.
4. **Screenshots:** keep the 30 MB "before" set out of git (current choice), or commit it.

## For the backend owner (recorded in PLAN.md findings)

- Business rules §12.1/§21.6 say members cannot cancel `batched` or `assigned` orders, but `booking.service.ts:739-747` allows it. The website and the app follow the code.
- Mobile shows Cancel on `out_for_pickup`, which the backend refuses (`booking_detail_screen.dart:710-717`).
- Mobile Home puts `out_for_delivery` and `failed_attempt` orders under "Recent", because of substring matching (`member_home_screen.dart:310`).
- Same-day uses a hard-coded ₱100 fee, while the quote endpoint returns the settings fee, so the quoted fee can differ.

## Limits of this evidence

- Fixture data only. No staging data shapes (long real addresses, large order histories) were checked, because the staging test accounts are still pending.
- No real members were observed. The step counts come from code and aria snapshots, not from timing people.
- No support inbox or analytics were available.
- The inventory has no states for `failed_attempt`, `cancelled`, `returned_to_sender`, an already-rated order, or suspended. Those were reviewed from code only.
- Two items need a live browser check: the delete dialog backdrop on full-page captures, and the map picker open state (two Cancel and two primary buttons in the code).
