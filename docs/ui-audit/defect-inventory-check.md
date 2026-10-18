# Defect inventory check against the proposal C prototype

Date: 2026-10-19, updated the same day after the fixes. Source: `Defect-Inventory.xlsx` (14 rows), checked against the Figma prototype pages `Prototype: Desktop` and `Prototype: Phone` and the structure specs in `docs/ui-structure/`.

Status key: **Fixed** (the prototype shows the accepted solution), **Partly** (better, but the accepted solution is not fully met), **Not yet** (the screen is in the prototype but the defect remains), **Not prototyped** (the screen is not in the prototype; the spec position is given), **Needs a decision** (the accepted solution conflicts with an earlier owner decision).

| # | Where | Defect | Status | What the prototype does now | What is left |
| --- | --- | --- | --- | --- | --- |
| 1 | Inbox | Technical IDs and batch codes dominate notifications | **Fixed (website side)** | Each row reads: status title, then the recipient's name and the detail ("Maria Santos · Arriving around 10:25 AM"), then the time and the reference as small secondary text. No batch codes. | The website gets the recipient name from the order (`data.orderId`). Removing internal IDs from the backend-written body text still needs a backend copy change (listed for the backend owner). |
| 2 | Inbox | Mixed date formats | **Fixed** | Every row uses one pattern: `Today, 10:12 AM`, `Yesterday, 11:05 AM`, `Oct 1, 4:10 PM`. | None. |
| 3 | Inbox | Every action is the same red text | **Fixed** | Rows open the order (no per-item links). Notification settings is a neutral grey link, Mark all as read is a small outlined button, Clear all is in the danger colour with a delete icon, and Delete and Close are icons. | None. |
| 4 | Inbox | Inconsistent read/unread styling, red accent bar on one row | **Fixed** | Unread rows have a bold title and a red dot; read rows are regular. Every row has the same single action (delete icon). No accent bars anywhere (owner cliché rules). | None. |
| 5 | Home and Orders | Some orders show a full address, others only a saved label | **Fixed in design** | Order rows, cards and order detail always show the stored delivery address. Saved labels appear only as secondary text in the booking form ("Home" above "12 Mabini St…"). | Implementation note: the website and mobile both send the saved address's full `address` when booking, so an order that shows only "JT's Apartment" most likely has that text stored as its address. Old orders keep what was stored; the build cannot change them. |
| 6 | Book a delivery | No required-field markers | **Fixed** | Required labels end in a red `*`, a key under the title says "Fields marked * are required.", and optional fields say "(optional)" (delivery time, parcel details, notes). Same on the add-address form. | None. |
| 7 | Home | "Find an order" card takes prime space | **Fixed** | Search moved into the navbar on every page (owner decision 2026-10-18); Home has no search card. The Orders page has filter chips (All, Ongoing, Delivered, Cancelled). | None. |
| 8 | Saved addresses | Several addresses with the same label | **Fixed** | The label hint asks for a distinct name, and a new state screen (26) shows the check: "You already have a pickup address called Home. Try “Home, Malolos” or another name." | Build note: the check runs on the website against the member's existing labels; the backend does not enforce it. |
| 9 | Saved addresses | No default address indicator | **Kept as is (owner, 2026-10-19)** | No Default badge or setting, matching the app (owner decision 3). | Revisit if the backend adds a rule that keeps a single default. |
| 10 | Sign in | Keep | **Fixed** | Sign in keeps the same fields and order. | None. |
| 11 | Register | One long form | **Fixed** | Four steps with a progress bar ("Step 2 of 4 · Password"): Your details, Password, Verify membership, Review and submit. Back keeps entries, the review step has Edit links to each step, and Create account leads to the pending approval screen. A separate "Create an account" flow starts from Sign in. | Owner decision 2026-10-19: the website uses the multi-step flow although the app keeps one form. |
| 12 | Register | Password rules are static grey text; Show toggle unlabelled | **Fixed** | A live checklist ticks each rule (8 characters, uppercase, lowercase, number, symbol), "Passwords match" confirms the second field, and the toggle shows "Hide" when the password is visible and "Show" when it is hidden. | Build note: the toggle's accessible name switches with it ("Show password" / "Hide password"). |
| 13 | Help and legal pages | Links repeated inside the page card and in the footer | **Not prototyped; spec agrees** | These pages are not in the prototype. The spec already deletes the in-card links and keeps the footer set (`shell-and-public.md` §4.4–4.6, P3). | Build as specified. |
| 14 | Help and legal pages | Header "Help" link shown on the Help page itself | **Not prototyped** | These pages are not in the prototype. | Add the rule: a link to the current page is shown as the current page, never as a link to itself (applies to Help in the public header and the account menu). |

## Summary

- Fixed: 11 (rows 1 to 8, 10, 11 and 12; row 1 on the website side, row 5 in the design).
- Kept as is by owner decision: row 9 (Default address).
- Not prototyped yet: rows 13 and 14 (Help and legal pages). Row 13 already agrees with the spec; row 14 adds the rule that a link to the current page is shown as the current page.

## For the backend owner

- Notification bodies include internal references and batch codes. The website can add a plain-language lead (recipient name) but cannot rewrite the body text.
- A single default address needs the backend to clear other defaults when one is set.
