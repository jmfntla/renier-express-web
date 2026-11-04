# UI structure (Phase 9.1)

Date: 2026-10-17. Builds on [docs/ui-audit.md](ui-audit.md) and the owner decisions of 2026-10-17 in `docs/PLAN.md`.

This is the structure for the overhaul: principles, routes, and what each screen shows and in what order. Visual design (tokens, components, styling) is Phase 9.2. Three detailed specs hold the per-screen content blocks, control lists, states, wireframes and the audit verdict each change answers:

| Spec | Covers |
| --- | --- |
| [ui-structure/shell-and-public.md](ui-structure/shell-and-public.md) | The 12 layout principles, the route map, navbar, account menu, inbox, offline notice, footer, sign in, register, reset password, Help, document pages, Support, rejected, suspended, missing page and route error |
| [ui-structure/orders-and-booking.md](ui-structure/orders-and-booking.md) | Status label map, date convention, order card, Home, Orders page, booking (scheduled and same-day), order detail for every status, cancel, reschedule and rate |
| [ui-structure/account-and-addresses.md](ui-structure/account-and-addresses.md) | Profile (details, photo, email, password, notifications, email confirmation), saved addresses list, add and edit, the shared address control, pending approval, delivery guide |

Where the three specs disagree, **this document wins**. The reconciled decisions are below.

## The principles in one line each

Every screen must satisfy all twelve (full table in shell-and-public §1):

1. Status and next step come before identifiers.
2. One primary action per view; destructive actions get a danger style.
3. One entry point per destination per screen.
4. No manual refresh where data refreshes itself; a failed load gets one "Try again".
5. Labels say what happens and where you land.
6. Members never see implementation details.
7. Empty states have one action and no dead controls.
8. No dead ends, and signed-in members keep the member navbar everywhere.
9. The row is the target, and opening it finishes the job.
10. Confirm only what is bulk, irreversible and costly.
11. Show answers, not toggles.
12. Errors sit at the field, input survives, and there is one visual system.

These replace the row-by-row placement rules in `WEBSITE-DESIGN-REQUIREMENTS.md` (notification panel alignment). Every other owner rule in that file is kept: top navigation Home / Orders / Saved addresses, bell and account menu top right, floating inbox, `/member/notifications` redirect, logo to Home keeping the session, Help without My account / Sign in buttons, and Home with activity instead of shortcut cards (search moved to the navbar, owner 2026-10-18). The requirements file is rewritten in Phase 9.3, when the change ships.

## Route map (reconciled)

No route is removed and no endpoint is added.

| URL | After the overhaul |
| --- | --- |
| `/` | Redirects directly: signed in → member destination, signed out → `/login` |
| `/login`, `/register`, `/forgot-password` | Kept. A signed-in member is sent to Home. A 403 at sign-in goes to the suspended page |
| `/help-faqs`, `/delivery-guidelines`, `/terms-of-service`, `/privacy-policy` | Kept. Member navbar when signed in |
| `/contact-support` | Kept as the **Support** placeholder: sends each common problem to the page that solves it. No contact details until real ones exist (owner decision 1) |
| `/account-status/rejected` | Kept, rewritten |
| `/account-status/suspended` | **New screen** on the existing route |
| `/member` | Home (approved), pending page (pending). `?notifications=open` opens the inbox |
| `/member/notifications` | Redirect to `/member?notifications=open` (unchanged) |
| `/member/orders` | Kept. `?view=&search=&page=` |
| `/member/bookings/new` | One page, **no review step and no confirmation page**. Success lands on order detail with `?booked=1` |
| `/member/bookings/[id]` | Kept. `?action=reschedule` / `?action=rate` from Home attention items |
| `/member/saved-addresses` | Kept. `?type=pickup|recipients` |
| `/member/saved-addresses/new`, `/member/saved-addresses/[id]/edit` | **New**, so Back and refresh keep the form |
| `/member/profile` | One page with Your details, Sign-in and security, Notifications |
| `/member/notification-preferences` | Redirect to `/member/profile#notifications` |
| `/member/confirm-email` | Redirect to `/member/profile#confirm-email` (no email links to it) |
| `/member/onboarding` | Kept: the delivery guide, shown once after approval |
| `member/error.tsx`, `member/[...missing]` | **New files, no new URL**: errors and missing pages keep the member navbar |

## Reconciled decisions

These settle the open questions the specs raised that the source of truth or AGENTS.md already answers. Where a decision follows the mobile app, the reference is in the linked spec.

| Question | Decision | Why |
| --- | --- | --- |
| Account menu contents | Email (identity line), **Profile**, **Help**, **Android app**, **Sign out**. No separate Notification preferences item | Preferences becomes a section of Profile (account spec §1). Shell spec §3.2 is superseded |
| Inbox "Preferences" link | Kept, pointing to `/member/profile#notifications` | Owner requirement for the panel; inbox and account menu are never open together (P3) |
| Sign-out confirmation | Kept from the account menu (mobile confirms). No dialog on the rejected page | Mobile parity; on the rejected page Sign out is the only way forward |
| Address control in booking vs saved addresses | One shared `AddressField` per leg. Typing searches **saved addresses first, then places**. Picking a result commits it. "Adjust on map" opens the shared `LocationPickerDialog` (fixed centre pin, one Cancel, one "Use this address") | Merges the booking spec's "saved plus search" control with the account spec's field and dialog contract. One control per leg (BK-H15) |
| Delete a saved address | **No confirmation**, as on mobile. The deleted card is replaced by a status line naming what was removed | Mobile deletes without confirmation; P10 |
| Delete one notification | No confirmation (mobile swipe). Clear all keeps its confirmation | Mobile parity; P10 |
| Profile order stats | **Keep three compact, non-link stats** as on mobile `member_profile_screen.dart:252-270`. Drop "Member since" | Mobile parity, and `WEBSITE-DESIGN-REQUIREMENTS.md` describes them. They stop being links that duplicate the Orders filters |
| Profile photo | The avatar is the control. **Upload on select**, as mobile `profile_avatar.dart` does; errors and retry live inside the upload state. No "Refresh profile photo" | Owner decision 2, mobile parity |
| Saved-address contact name and mobile | **Required**, as on mobile. Existing incomplete addresses are asked for them on their next edit | Mobile parity |
| Saved-address label length | 40 characters (mobile). The backend has no limit | Mobile is the stricter source |
| Address search on the Saved addresses page | Removed (website-only) | Not in mobile |
| Delivery guide redirect | Every member page redirects to the guide until it is finished or skipped, as mobile's shell does | Mobile parity |
| Pending members and the bell | Bell shown. No navigation links on the pending page | Mobile tells pending members notifications stay available |
| Rating prompts on Home | **Not in "Needs your attention".** The orders list doesn't say whether an order can be rated, and checking costs extra requests per visit. Delivered orders show under Recent, and rating is on order detail | Avoids extra requests per Home visit |
| Status words | Mobile's labels in sentence case ("Batched", "Assigned", "Out for delivery"), one map for the whole site | Same words in the app and on the website |
| Orders filters | Mobile's four filters. Returned and other closed orders appear under All | Mobile parity |
| Perishable | Not offered (neither client offers it) | Mobile parity |
| Default delivery time | Morning, as mobile sends | Mobile parity |
| Default pickup address | The saved pickup address mobile would pick (label contains "default" or "home", otherwise the oldest) | Owner decision 3 removes the Default flag; this is mobile's rule |
| Sign-in email carried to reset password | Kept in memory only, so a reload loses it | AGENTS.md bans account data in `localStorage`/`sessionStorage`, and the privacy rules keep it out of the URL |
| Delete buttons in a paged inbox | One icon button per row, in tab order | Simple and predictable; a paged inbox shows 20 rows |

## Target numbers

The Phase 9.4 check is against these, using the same capture method as the audit.

| Measure | Audit baseline | Target |
| --- | --- | --- |
| Book a delivery, saved addresses | 9 steps / 5 decisions (app about 7 / 3) | 5 / 2 |
| Book a delivery, no saved addresses | 17 / 7 (app about 13 / 5) | 9 / 5 (11 / 5 if every address is adjusted on the map) |
| Track an order | 2 clicks, long scroll, "Show rider map" | 1 click from Home, map open, status block first |
| Read a notification | 2–3 clicks, stays unread | 2 clicks, marked read |
| Profile controls (profile, preferences, confirm email) | 35 across three pages | 14 on one page (6 plus 8 switches) |
| Paged inbox interactive elements | 62 | about 40 |
| Status visible on phone order lists | No (off-screen) | Yes, on every card |
| Axe serious or critical | 1 exempted wordmark rule | 0, without the exemption |

## Questions only the owner can answer

1. **Rejected members.** The backend refuses a second registration with the same email (`auth.service.ts:137`), so "Register again" can never work. Should the rejected page change its wording to say how to reach the team instead, or should the backend change?
2. **Same-day fee.** The backend charges a flat ₱100 for same-day, while both clients quote the settings fee. Which should the booking summary show until the backend owner resolves it?
3. **Support channels.** When real channels exist, which ones (phone, email, chat), and what hours?

## For the backend owner (added to PLAN.md findings)

- A parcel goes back to `batched` after it reaches the hub, and members can cancel `batched` orders, so a member can cancel a parcel that is already at the hub.
- The mobile saved-address form has no map picker and saves new addresses at coordinates 0,0.
- Saved-address labels have no length limit in the backend; mobile caps them at 40.

## Correction to the audit

Profile photo upload is **not** website-only. The mobile app has it (`mobile/lib/widgets/profile_avatar.dart`, used in `member_profile_screen.dart`). The audit's parity section and owner decision 2 are corrected.

## Visual rules (owner, 2026-10-18)

The owner's list of clichés to avoid is recorded in `WEBSITE-DESIGN-REQUIREMENTS.md` ("Visual and copy clichés to avoid") and applies to every screen. Changes it caused here:

- Order card: the recipient's name comes first, with the status chip on the same line (no badge above the main text).
- Delivery guide: "Good to know" is a plain text list, without an icon per row.
- Support: the contact block uses lorem ipsum placeholder text for now (owner decision 7).
- Icons: no stock icon set used as-is. The brand kit defines a small Renier set drawn on a 24px grid with solid, rounded shapes like the scooter in the app icon. Icons appear only where they carry meaning: the bell, the account menu, status chips, the map pin and the call action.

## What Phase 9.2 does next

The visual design system and wireframes:
- tokens from `mobile/lib/config/design_tokens.dart`: one type scale of about 6 steps, spacing, 3 radii, status colours;
- components: button roles, field, `AddressField` and picker dialog, order card, status block, status badge, dialog, inbox row, notice, empty state;
- high-fidelity wireframes in Figma for Home, booking, order detail (out for delivery), Profile and the inbox, desktop and phone.

It stops for owner approval before any code changes.
