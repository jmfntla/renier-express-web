# Website design requirements

These requirements record the owner's explicit feedback. Apply them to future UI work alongside AGENTS.md. Feature parity means the same capabilities are available; it does not mean copying mobile screen placement.

## Navigation and placement

- Reuse the Renier Express brand colors, typography and identity. Design layout and interaction for a website.
- Keep Home, Orders and Saved addresses as ordinary top-navigation links. Do not restore a sidebar, bottom mobile tabs or oversized homepage shortcut cards.
- Keep the notification bell and profile/account control at the top right. Profile links belong in the account dropdown.
- The bell opens a floating, scrollable inbox over the current page. It must not navigate to a dedicated Notifications page. Existing `/member/notifications` links redirect to Home with the inbox open.
- The logo takes a signed-in member Home. Do not send an authenticated member to Login through the logo or root URL. Navigation must preserve the session.
- Help must not contain My account or Sign in shortcut buttons. Keep useful FAQ content and task-specific links.
- Home presents delivery activity, search and real order records. Primary task buttons such as Book a delivery remain appropriate; page access should use navigation links.

## Notification panel alignment

- Use explicit rows instead of floats or incidental wrapping.
- First row: Notifications left, Close right.
- Second row: Preferences left, Mark all as read right, sharing the right edge with Close.
- Footer: Refresh left, Clear all right when available. Keep paging controls orderly when more results exist.
- Use consistent padding and spacing. Check empty, populated, loading and error states; disabled controls retain their alignment.
- On small screens, keep the panel within the viewport with its own scrolling. Do not introduce page-level horizontal overflow.

## Interaction and copy

- Support keyboard navigation, Escape and outside-click dismissal. Tabbing out closes the inbox without moving focus away from the chosen destination.
- Do not unmount a pending confirmation when controls lose focus or Escape is pressed. Cancellation restores focus; when success removes the initiating control, focus a useful remaining heading or status.
- Keep notification read/delete/clear/paging operations functional inside the panel; do not replace them with a static preview.
- Write task headings, useful instructions, real statuses and actionable errors. No decorative subtitles, developer announcements, demo labels or filler slogans in customer screens.
- Do not invent customer records, unread totals, contacts or legal text. Counts come only from what the backend returns: Home, Orders filters and Profile group the most recent orders, and say so when older orders are not covered.

## Review before handoff

Inspect desktop and phone layouts when placement changes. Verify left/right alignment, viewport containment, session-preserving navigation and the affected keyboard interactions. Use fixture tests for mutations unless live actions are explicitly in scope. Update docs/PLAN.md with exact evidence; do not equate fixture checks with live acceptance.

Relevant regression suites: notification-panel, notification-delete, website-navigation, auth, session-tabs, shipping and order-actions under tests/browser.
