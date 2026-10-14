# Rendered design QA

> Historical record (September 2026). The current plan and progress register is [PLAN.md](../PLAN.md); project rules are in [AGENTS.md](../../AGENTS.md).

## Current owner requirements

Read [WEBSITE-DESIGN-REQUIREMENTS.md](../WEBSITE-DESIGN-REQUIREMENTS.md) before UI changes. It supersedes historical placement descriptions below: notifications now live in the bell dropdown, logo navigation preserves member Home, and Help has no account/sign-in shortcuts. Latest panel checks verify right-aligned Mark all as read, keyboard dismissal and active deletion protection. Historical test counts below belong to their individual batches.

## Full fixture regression after Maps isolation (2026-09-09)

Lint, typecheck, production build, 175 unit/component checks and 180 desktop/mobile fixture browser checks PASS; the two explicitly opt-in live Maps checks were skipped. The browser run used installed Chrome and stored transient profiles/artifacts on D: because the local C: drive was nearly full; an earlier ENOSPC was a test-artifact write failure, not a product assertion failure. No visual behavior changed, no Google request was retried, and live/device acceptance remains pending.

P10 follow-up: desktop/mobile auth regression verifies that the initial keyboard Tab reveals/focuses Skip to content and that reduced-motion media preference disables the application's CSS transitions/animations. 12 checks PASS through the D:-backed runner. This is fixture browser evidence, not screen-reader, zoom or physical-device acceptance.

P10 interactive-control follow-up: Help FAQ disclosures now have an explicit teal focus outline. Desktop/mobile browser coverage walks normal Tab navigation to the disclosure and verifies that rendered indicator, together with existing Skip-to-content and reduced-motion checks. Lint/typecheck/build and all 12 auth checks PASS. No screen-reader, zoom or physical-device claim is made.

P02 cross-tab session follow-up: desktop and mobile Chrome fixture coverage holds a password-rotation response in one tab, queues local browser-only sign-out in another, then releases the replacement cookie. The initiating sign-out remains active rather than reloading on the sibling session broadcast; both tabs finish at Login with the cookie absent. The 186-case desktop/mobile fixture browser run and 175 unit checks PASS (two opt-in Maps-live checks skipped), together with lint/typecheck/build. This is behavioral fixture evidence for supported Web Locks browsers, not native/mobile/server-session revocation acceptance.

## Profile recovery and notification states (2026-09-08)

Inspected desktop long-list inbox and phone pagination/profile-recovery screenshots. Notification long titles wrap, the panel scrolls internally and stays within the viewport (including 320x568). Load more has its own row above left Refresh/right Clear all. Error/loading/empty states retain usable controls; errors do not display a false empty state. Profile unconfirmed-change feedback is keyboard-focused; successful reconciliation moves focus to confirmation. Existing navbar, logo-to-Home and floating inbox placement remain.

46 related browser checks PASS plus 16 B01-off checks; lint/typecheck/build and 118 unit/adapter/component tests PASS. Final evidence is under ignored test-results-continuation/ and test-results-continuation-legacy/. Tests use synthetic fixtures only. Wider accessibility, real devices, live backend/storage and password races remain unverified.

## Avatar upload continuation

Mobile local-photo preview inspected. Choose/Save/Cancel controls stay inside the account overview and wrap on phones. Actual browser PNG decoding/JPEG conversion, cancelling without an upload, errors, save success, in-flight lock and uncertain-result lock covered. Twelve avatar/profile/session checks PASS and ten focused gate-off checks PASS; unit/adapter/component total 118. Screenshots under ignored test-results-avatar/ and test-results-avatar-legacy/. Synthetic images only; real signed storage/cross-client upload remains unverified.

## Profile overview continuation

Desktop profile screenshot inspected: compact identity/photo/member-since panel and four real statistic columns above account forms; phone statistics wrap to two columns. Eight profile/session browser checks and four gate-off checks PASS, covering avatar failure/refresh, membership date, real counts, no gate-off summary requests and page overflow. Evidence is under ignored test-results-profile/ and test-results-profile-legacy/. Live signed storage and device checks remain; avatar upload was implemented in the later continuation above.

## Order detail and session continuation (2026-09-07)

Inspected desktop reschedule/capacity-error and rider-tracking screenshots, phone rating form and enlarged proof viewer. Dialogs retain website styling, fit their viewport with internal scrolling, and support keyboard operation. Full-page screenshots show a viewport-local dialog/backdrop over a taller page; they do not depict a fixed page placement. Signed-media test images contain only synthetic proof.

Evidence: test-results-p08/ contains the 74-check full run; test-results-session-tabs/ contains four added authenticated two-tab checks; test-results-p08-legacy/ contains 30 action/evidence/tracking/session checks with B01 disabled. All PASS. Unit/adapter/component total is 104, including two mocked Google map lifecycle checks. Lint/typecheck/build PASS.

Tests cover action confirmation/fresh-state rejection/capacity/rating/single writes/uncertain response recovery; proof keyboard/Escape/focus, expired URL refresh and lost-access hiding; scoped tracking stale/missing locations, terminal/ownership transitions and deferred map failure; logout/Back and password replacement across tabs. Actual Google rendering/provider fullscreen, real signed media, device screen readers and live backend races remain unverified.

## Order navigation context (2026-09-07)

Orders remains highlighted on /member/bookings/new and /member/bookings/[id]. The link identifies the current section with aria-current=location and the exact Orders page with aria-current=page. Eight targeted desktop/mobile browser tests pass, including one active link and transitions to Orders, Home and Saved addresses. Existing underline/color styling applies to both states. No live booking was created.

## Orders table continuation (2026-09-07)

Orders and homepage use one semantic table with explicit column headers, caption and reference links. Delivery date remains available on phones through contained horizontal scrolling. The scroll group is keyboard-focusable with an inset focus indicator. ArrowRight scrolls and Tab reaches the order detail link. Desktop (1440 px) and narrow (320 px) screenshots with a long recipient name/address were inspected; page width stays contained. The narrow screenshot records the table after keyboard scrolling, so partially clipped edge columns are expected.

Lint/typecheck/build PASS; 16 targeted customer-query/navigation browser checks PASS, plus 6 B01-off home/navigation checks. Evidence: ignored test-results-orders-table/customer-queries-orders-ta*/orders-table-desktop.png and orders-table-narrow.png. Fixture tests only; full screen-reader/real-device and live API acceptance remain.

Updated 2026-09-06. Synthetic fixtures only; screenshots contain no real customer records. These checks validate browser presentation, not deployed service behavior.

## Current website redesign

Owner correction: carry over only brand colors/fonts/identity; website navigation and page placements are independent from mobile. Sidebar and phone bottom tabs removed. Header contains normal Home/Orders/Saved addresses links and top-right bell/account controls. Home contains search, one primary booking action and real order rows; supported aggregate counts remain optional.

44 browser checks PASS with B01 enabled, plus 6 focused checks with it disabled. Header/account keyboard, Escape/focus, outside dismissal, logout cancellation, search, error/retry, actual records and empty states covered. All five home widths (320/390/768/1024/1440) pass page-overflow checks. Desktop populated dashboard and desktop/390/320 empty layouts inspected. Narrow populated tables scroll within their panel; no fixed bottom navigation.

Current ephemeral screenshots are under ignored test-results-website/ (full suite) and test-results-legacy/ (gate off), including website-navigation-home*/website-1440.png and website-390.png, and customer-queries-home*/dashboard.png. Regenerate the legacy suite in PowerShell with `$env:PLAYWRIGHT_CHANNEL='chrome'; $env:TEST_QUERY_V1='false'; npm run test:e2e -- website-navigation --output=test-results-legacy`. Remove TEST_QUERY_V1 before running the default full suite. No real-account, screen-reader or Safari-device acceptance is claimed.

## Historical B01 continuation (layout superseded)

Production build served by Playwright on port 3002 using installed Chrome. Desktop Chrome viewport and iPhone 13-sized Chromium emulation: 18 checks passed. Authenticated routes use a test-only /me preload; customer reads are intercepted in browser tests. Production has no fixture entry point.

Historical screenshots used a sidebar and fixed phone bottom navigation. The owner's subsequent website-layout correction supersedes that design; neither navigation placement remains in the current member shell. Full screen-reader acceptance remains.

Tests verify:

- Server-derived 280/220/20/20 totals and unread count beyond the first page.
- Separate active and recent preview requests; visible failed-attempt status.
- URL-preserved view/search, browser Back updating the search input, page reset on filter change and out-of-range page correction.
- Loading/API failure does not become a false empty state; retry recovers to the real empty result.
- Successful mark-all-read refreshes global unread count.
- No horizontal overflow at the tested desktop and phone sizes.
- Existing login/registration/public/help/anonymous-route checks continue to pass.

Evidence is generated under ignored `test-results/` on every run:

- `customer-queries-home-show-6f67a--active-and-recent-previews-desktop/dashboard.png`
- `customer-queries-home-show-6f67a--active-and-recent-previews-mobile/dashboard.png`
- `customer-queries-filters-a-25f51-d-reset-or-clamp-pagination-desktop/orders.png`
- `customer-queries-filters-a-25f51-d-reset-or-clamp-pagination-mobile/orders.png`

Regenerate with `npm run build`, then `PLAYWRIGHT_CHANNEL=chrome npm run test:e2e` (PowerShell environment syntax is in README). The tests take full-page screenshots; files are local, ephemeral evidence rather than committed product assets.

## Earlier milestone

Desktop sign-in and mobile registration were inspected; hidden skip-link clipping was fixed. The original 10 auth/public checks are included in the current 18-test run. No decorative developer captions were added.

## Outstanding

Real account/data and deployed B01 checks; full-site width matrix (home has 320/390/768/1024/1440 coverage); 200% zoom; full keyboard and screen-reader navigation; long names/addresses; virtual keyboards; actual Safari/iOS/Android devices; reduced motion/contrast audit; offline/stale/cache isolation; Maps/push/media permissions and failures when those features exist. Mobile viewport emulation is not Safari device testing.

## Shipping/preferences continuation

Inspected desktop/mobile scheduled-booking review and mobile saved-address screenshots. Added a compact collection total before the action buttons on narrow screens after visual review. Notification preferences have responsive category cards and eight labelled controls. Browser tests cover address metadata edits, location edit invalidation/cancel, missing Maps configuration, delete confirmation/failure, COD on/off, single submission, changed quote, capacity loss, preserved Back values, uncertain results and independent address-save failures.

New unit/component coverage includes seven mocked Google SDK coordination cases; no rendered real Google map or live place lookup is claimed. Actual provider keyboard/geolocation/referrer/CSP verification remains. See shipping-browser.log locally and IMPLEMENTATION-STATUS.md for final counts. Screenshots under ignored test-results include shipping*/review-cod.png, shipping*/addresses.png and preferences*/preferences.png. These contain only synthetic records.

Final shipping/preferences verification (2026-09-06): lint, typecheck, production build and 88 unit/adapter/component tests PASS; 38 installed-Chrome browser checks PASS across desktop and mobile-sized Chromium. Test assertions corrected for immediate rollback and exact offset matching; no product workaround. Mobile preferences screenshot inspected. No live Maps/account/shared-data acceptance claimed. Local production preview restarted on port 3001 with B01 query gate disabled.

## Same-day request flow

Desktop and phone pending-request screenshots inspected: existing website navbar and bell placement preserved; request sent is distinct from pickup acceptance, real deadline and amounts remain visible, and saved-address actions stay below the result. Screenshots are in ignored test-results-intraday/ and test-results-b02-full/. The new mode uses existing form styling, hides scheduled dates and restores them on switching back. No live map/rider/notification acceptance is claimed.

## Member recovery verification (2026-09-08)

Full desktop/mobile-emulation Chrome suite: 142 passed. Eight onboarding/offline checks also passed with B01 and intraday flags disabled. Desktop guide/mobile offline-detail screenshots inspected: navbar and bell placement preserved, guide heading focus follows steps, offline details show last-loaded time and omit actions/tracking/proof. Per-account completion, blocked storage, safe return, reconnect/no replay and lost-access cache removal tested. Website lint/typecheck/build and 123 unit checks passed. Evidence and limitations: [MEMBER-RECOVERY-AND-PUSH.md](MEMBER-RECOVERY-AND-PUSH.md).

## Registration and security continuation (2026-09-08)

132 unit and full 162 desktop/mobile Chrome checks PASS; lint/typecheck/build PASS. Sixteen new registration browser checks cover image decode/resize/removal, stale selection, retry/reuse, invite failure, duplicate submission, invalid-field focus, safe destinations and uncertainty. Four security checks verify nonce hydration/navigation, injected-script blocking, fresh nonces and API/404 headers. Desktop failed-upload and mobile uncertain-registration screenshots inspected. Evidence: ignored test-results-registration-recovery and test-results-release-security-full. Real Maps/Safari/camera/HTTPS acceptance remains; see RELEASE-SECURITY.md.

Final compatibility verification (2026-09-08): 38 auth/onboarding/registration/security desktop/mobile checks PASS with B01 and intraday flags disabled. Production preview rebuilt/restarted on port 3001 with both flags disabled. Full security suite: 162 browser checks; unit: 132. Hosted CI and real-device/Maps/HTTPS acceptance remain.

## Browser push continuation (2026-09-09)

F27/B03 browser implementation now includes explicit opt-in/disable, bundled worker, owner-checked generic delivery/clicks, token renewal and login/logout cleanup. Backend web payloads are data-only; mobile payloads stay compatible. Keep RENIER_API_PUSH_V1=false until Firebase web/VAPID, real-device delivery and target-domain checks pass. This supersedes earlier statements that browser lifecycle code is absent. [Contracts, setup, evidence and limits](BROWSER-PUSH.md).

Saved-address completion: desktop recovery and mobile search screenshots inspected; clear field label, category controls, no viewport overflow, spacing between search/results, and existing top navbar/bell/account placement preserved. Thirty shipping browser checks and full 180 website checks PASS.
