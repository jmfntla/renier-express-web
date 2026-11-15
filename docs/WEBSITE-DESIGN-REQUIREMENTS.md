# Website design requirements

These requirements record the owner's explicit feedback. Apply them to future UI work alongside AGENTS.md. Feature parity means the same capabilities are available; it does not mean copying mobile screen placement.

## Navigation and placement

- Reuse the mobile app's current look (owner, 2026-11-15): the brand red with navy in place of teal, cool grey neutrals, the status colours, Geist, rounded Material icons, the pin logo and the app's component shapes. Design layout and interaction for a website. The chosen direction is proposal C, map-first (owner, 2026-10-18): where live location exists (an order out for delivery, the address picker), the map fills the page and controls sit on solid white panels over it. Elsewhere pages are plain.
- Type is Geist for headings and body, the app's font (owner, 2026-11-15; it replaces Figtree, chosen 2026-10-18). It is self-hosted from `@fontsource-variable/geist`, and the sizes follow the app's type scale (`--fs-*` in `src/styles/tokens.css`), never under 12px.
- Icons are Material Icons in the variants the app uses (owner, 2026-11-04, renier-express `2e6ff01`): rounded everywhere, except the outlined `inventory_2`, `home` and `delivery_dining`. They are inline SVG from `src/components/ui/icon.tsx` (no icon font or CDN); add one through `scripts/build-icons.mjs`. The brand mark is the pin logo.
- Colours, radii, shadows and spacing come only from `src/styles/tokens.css`, which mirrors `mobile/lib/config/design_tokens.dart` and `app_theme.dart`. Status colours never use the brand red, and the brand red never marks a status or an error.
- Keep Home, Orders and Saved addresses as ordinary top-navigation links. Do not restore a sidebar, bottom mobile tabs or oversized homepage shortcut cards.
- Keep the notification bell and profile/account control at the top right. Profile links belong in the account dropdown.
- Desktop navbar: a refined white pill floating over the map or page (logo, page links, search, bell, account). Phone navbar: a solid bar with logo, bell and account, then a full-width search field, then the page links (owner, 2026-10-18).
- Order search is always visible in the navbar on every page. It searches recent orders by reference or recipient and opens the Orders page with the results; `/` focuses it. It is the only search entry point, so Home has no separate search box.
- The bell opens a floating, scrollable inbox over the current page. It must not navigate to a dedicated Notifications page. Existing `/member/notifications` links redirect to Home with the inbox open.
- The logo takes a signed-in member Home. Do not send an authenticated member to Login through the logo or root URL. Navigation must preserve the session.
- Help must not contain My account or Sign in shortcut buttons. Keep useful FAQ content and task-specific links.
- Home presents delivery activity and real order records; while an order is out for delivery it leads with that order on a live map. Primary task buttons such as Book a delivery remain appropriate; page access should use navigation links.

## Notification inbox

The row-by-row alignment rules that used to be here were replaced by the inbox specification in `docs/ui-structure/shell-and-public.md` §3.3 (shipped in Phase 9.3): the bell opens a floating, scrollable inbox; each row is one link that marks the notification read and opens its order; Mark all as read shows only when something is unread; delete needs no confirmation and Clear all asks first; Load more pages within the panel; Notification settings opens Profile. On small screens the inbox stays inside the viewport with its own scrolling and no page-level horizontal overflow.

## Interaction and copy

- Support keyboard navigation, Escape and outside-click dismissal. Tabbing out closes the inbox without moving focus away from the chosen destination.
- Do not unmount a pending confirmation when controls lose focus or Escape is pressed. Cancellation restores focus; when success removes the initiating control, focus a useful remaining heading or status.
- Keep notification read/delete/clear/paging operations functional inside the panel; do not replace them with a static preview.
- Write task headings, useful instructions, real statuses and actionable errors. No decorative subtitles, developer announcements, demo labels or filler slogans in customer screens.
- Do not invent customer records, unread totals, contacts or legal text. Counts come only from what the backend returns: Home, Orders filters and Profile's three order counts group the most recent orders, and say so when older orders are not covered.

## Visual and copy clichés to avoid (owner, 2026-10-18)

The site must not look like a generic template. None of these may appear in a design or in the built site:

- **Styling:** purple-to-blue gradients or gradient text; glassmorphism (frosted, translucent or backdrop-blur cards); cards marked by a coloured left border; grain or noise textures; a low-contrast dark mode. The only gradient allowed is the one inside the app icon image.
- **Type and copy:** emojis in headings or labels; a badge or pill placed directly above a page's main heading; serif italics used to accent single words (only Geist is used); em dashes in member-facing copy (use a colon, a comma, parentheses or two sentences); buzzwords such as "seamless", "effortless", "unlock", "supercharge", "all-in-one" or "next-level".
- **Layout and components:** "three icon boxes in a row" feature grids; stock icons used everywhere without adaptation (icons are the app's rounded Material set and appear only where they add meaning); untouched component-library defaults (no shadcn/ui or similar default look; every component is built on the Renier tokens); decorative dashboard or interface previews.

How these apply here: status is shown as the heading of a status block, never as a badge above it; callouts and notices use a tinted background with a full 1px border or no border; lists of facts or steps are text lists, not grids of icon cards.

## Review before handoff

Inspect desktop and phone layouts when placement changes. Verify left/right alignment, viewport containment, session-preserving navigation and the affected keyboard interactions. Use fixture tests for mutations unless live actions are explicitly in scope. Update docs/PLAN.md with exact evidence; do not equate fixture checks with live acceptance.

Relevant regression suites: notification-panel, notification-delete, website-navigation, auth, registration-recovery, account-status, content-pages, session-tabs, booking, addresses, profile-validation and order-actions under tests/browser, plus the inventory suite (aria snapshots, axe and the interaction coverage map).
