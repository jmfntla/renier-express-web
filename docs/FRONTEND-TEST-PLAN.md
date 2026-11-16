# Frontend automated test plan

How the website's user interface is tested automatically: every page, every state of each page, and every interactive element on it (buttons, links, fields, checkboxes, menus, dialogs, disclosures, the map picker). It fills in layers L2 and L3 of [QA-PLAN.md](QA-PLAN.md) in detail. Live-backend, cross-client and device testing stay in the QA plan.

Progress is tracked in [PLAN.md](PLAN.md) (Phase 8, items FE1 to FE9).

## 1. Goal

For every interactive element, an automated test proves that:

1. **It is there and identifiable:** found by its role and accessible name, the way a member or screen reader finds it. Tests never use CSS classes or positions.
2. **It is operable:** works by mouse or touch and by keyboard (Tab or Option+Tab, Enter, Space, Escape, arrow keys where relevant), and is large enough to tap on a phone.
3. **Its states are right:** enabled, disabled (with the reason shown), busy ("Sending..."), invalid (message tied to the field), success and error.
4. **It does the right thing:** navigates to the right place, or sends exactly the expected request (method, path, body) exactly once, or sends nothing. Then the page shows the outcome.
5. **It does not break anything else:** no console errors, no unexpected network calls, no sideways scrolling, and no change to its appearance unless intended.

The fixture suite now includes shared support, 53 inventory states with 822/822 controls mapped to tests, axe scans and eight keyboard journeys. There are 384 unit/component tests; the latest full WebKit run passed 529 browser cases with three functional skips and 212 local visual skips (CI only). Linux visual reference review and CI browser verification remain pending (see PLAN.md).

## 2. Tools

| Tool | Used for | Status |
| --- | --- | --- |
| Playwright (`@playwright/test` 1.63) | Page-level interaction tests in a real browser, aria snapshots, screenshots | In use |
| Vitest + Testing Library (`@testing-library/react`, jsdom) | Component tests of shared controls and complex widgets in isolation | In use |
| `@testing-library/user-event` | Realistic typing, clicking and keyboard in component tests (replaces `fireEvent`) | In use: pinned 14.6.7 |
| `@axe-core/playwright` | Accessibility rules on every page and dialog state | In use: pinned 4.13.0 |
| `@vitest/coverage-v8` | Line and branch coverage for unit and component tests | In use: pinned 4.1.11, thresholds enforced |
| Playwright `toMatchAriaSnapshot` | The interaction inventory (section 5) | Built in |
| Playwright `toHaveScreenshot` | Visual regression (section 7) | Built in |

Browsers: WebKit locally (desktop Safari and iPhone 13 sizes), Chromium in CI. FE9 adds WebKit to CI.

## 3. Shared test support (FE1)

Every spec currently repeats its own cookies, route mocks and fixture objects. A shared layer in `tests/browser/support/` makes tests shorter, consistent, and harder to get wrong:

| Helper | What it does |
| --- | --- |
| `factories.ts` | Builders for profile, order summary, order detail, notification, saved address, settings and capacity. Each builder **parses its output with the website's own Zod schema**, so a fixture cannot drift from the contract the website accepts. |
| `mockApi(page, overrides)` | Installs default answers for every `/api/customer/*` and `/api/auth/*` route (an empty but valid member). Tests override only what they need. **Any request without an answer fails the test**, so unexpected calls are caught. |
| `signInAs(context, account)` | Sets the fixture session for named accounts: approved, pending, onboarding not done, email unconfirmed, pending email change. |
| `tab(page)` | Presses Tab, or Option+Tab in WebKit, where macOS only tabs to links with Option. Fixes most of the WebKit baseline (see PLAN.md). |
| `expectRequests(page, method, path)` | Records requests to an endpoint, then asserts the count and body, for example "exactly one POST with this body". |
| `expectNoHorizontalScroll(page)` | The page is no wider than the viewport. |
| `guards` fixture | Automatic in every test: fails on uncaught page errors, `console.error`, requests to any host other than the test server (except Google Maps in the opt-in Maps test), and failed asset loads. |

Existing specs move to the helpers gradually, one file at a time, without changing what they assert.

## 4. Pages, states and their controls

Each row is a page in one state, rendered with fixtures. **Controls** lists the interactive elements in that state. **Covered** shows the existing spec, "partly", or "gap". FE7 closes the gaps.

### 4.1 Public pages

| ID | Page and state | Controls | Covered |
| --- | --- | --- | --- |
| FE-PUB-01 | Sign in | Email, Password (+ Show), Forgot password? (carries the typed email in memory), Sign in, Create an account, Help, footer links | auth.spec, keyboard-journeys.spec |
| FE-PUB-02 | Sign in, error | Same, with backend error and field errors; a suspended account opens its own page | auth.spec, account-status.spec |
| FE-PUB-03 | Register, steps 1 and 2 | Progress "Step n of 4", Full name, Mobile number, Email, Next: password; Password with live checklist, Confirm password (+ Show), Back, Next: membership | auth.spec, registration-recovery.spec |
| FE-PUB-04 | Register, steps 3 and 4 | DCPH ID photo (Choose photo; Take photo on touch screens; Remove), Or an invite code (prefilled from the link, checked before review), Back, Next: review; review rows with Edit, Terms consent with Terms and Privacy links, Create account | auth.spec, registration-recovery.spec |
| FE-PUB-05 | Register, uncertain result | The form is replaced by "We couldn't confirm your registration" and Sign in; nothing is sent again | registration-recovery.spec |
| FE-PUB-06 | Reset password, email step | Email (prefilled from Sign in), Send code, Back to sign in | auth.spec |
| FE-PUB-07 | Reset password, code step | 6-digit code, Send a new code, Use a different email, New password with checklist, Confirm new password (+ Show), Set new password | auth.spec |
| FE-PUB-08 | Reset password, done | Sign in (carries the email) | auth.spec |
| FE-PUB-09 | Help | "On this page" index, every answer visible under its question, inline links (Request a password reset, Contact support) | content-pages.spec |
| FE-PUB-10 | Delivery guidelines, Privacy, Terms, Support | Index, visible sections, inline links; Support routes each problem to its page (sign-in aware) with placeholder contact channels (owner decision 7) | content-pages.spec, auth.spec |
| FE-PUB-11 | Account status: rejected; suspended | Rejected: reason (fallback "Your DCPH membership could not be verified."), email and status, Support, Sign out (direct). Suspended: Go to Support, Sign in with a different account | account-status.spec |
| FE-PUB-12 | Missing page; route error | Go to Orders, Help, Try again | route-recovery.spec |

### 4.2 Member shell (on every member page)

| ID | Element | Controls | Covered |
| --- | --- | --- | --- |
| FE-SHELL-01 | Navbar | Logo (to Home), Home, Orders, Saved addresses (with `aria-current`), Help, Skip to content | website-navigation.spec |
| FE-SHELL-02 | Account menu | Account button (expanded state), Your profile, Notification preferences, Help, Sign out; Escape, outside click, Tab out | website-navigation.spec |
| FE-SHELL-03 | Sign-out dialog | Sign out, Cancel; focus, Escape, pending lock | session-tabs.spec |
| FE-SHELL-04 | Notification bell and inbox | Bell (unread dot), Close, Preferences, Mark all as read, each notification's link, Mark read and Delete, Refresh, Clear all, Load more; Escape, outside click, Tab out | notification-panel, notification-delete, keyboard-journeys |
| FE-SHELL-05 | Inbox delete and clear-all dialogs | Delete or Clear all, Cancel; pending lock, failure kept in dialog | notification-delete.spec |
| FE-SHELL-06 | Offline notice | Shown and hidden with connectivity | onboarding-offline.spec |

### 4.3 Member pages

| ID | Page and state | Controls | Covered |
| --- | --- | --- | --- |
| FE-MEM-01 | Home with orders | Book a delivery, Find an order (search navigates after typing), order reference links, View all orders ×2, email reminder link, guide link | customer-queries, website-navigation |
| FE-MEM-02 | Home, no orders; error | Book a delivery; Try again | website-navigation.spec |
| FE-MEM-03 | Pending approval | Profile page link, Visit Help; status read every 15 seconds; Check now only after a failed read; email reminder | account-status.spec, email-confirmation.spec |
| FE-MEM-04 | Delivery guide | "You're verified, {first name}.", Book a delivery and Go to Home (or "Continue to {page}" for a known returnTo) at the top, then Booking in 3 steps and Good to know (same-day row only when same-day is on); after a failed save: Try again and Continue without saving | onboarding-offline.spec |
| FE-MEM-05 | Orders, each filter, paging | Filter buttons (`aria-pressed`), search, reference links, Previous, Next, Try again, Book a delivery (empty) | customer-queries.spec |
| FE-MEM-06 | Book, saved pickup preselected | Service choice cards (same-day closed after cutoff), Pickup and Delivery address comboboxes (saved first, then places, More ways), Adjust on map, Change, Recipient name and mobile, What are you sending, parcel disclosure, item payment switch, Pickup and Delivery dates, Delivery time, Summary with Book delivery | booking, intraday, keyboard-journeys, booking-form.test |
| FE-MEM-07 | Map picker (dialog), map unavailable | Search, Use my current location, fixed centre pin, Cancel, Use this address; Try again when the map cannot load; focus return | controls, booking, booking-form.test; live Maps opt-in |
| FE-MEM-08 | Book, filled with item payment and parcel details | Length, Width, Height, Weight, Fragile, Keep upright, Handling notes, Item amount; summary money lines | booking, controls |
| FE-MEM-09 | Book, problems at the fields | Errors at each field, focus on the first one, nothing sent | booking.spec |
| FE-MEM-10 | Book, result unknown | Orders page link, Book delivery disabled (never resent) | booking.spec |
| FE-MEM-11 | Book, same-day selected | Send pickup request (single submit), refusal switches to scheduled | intraday.spec |
| FE-MEM-12 | Order detail | Cancel, Reschedule, Rate (when allowed), proof image buttons, Refresh tracking, Show or Hide rider map, map fullscreen and recenter, rider phone link, recorded location link | order-actions, order-evidence, order-tracking |
| FE-MEM-13 | Cancel, reschedule and rating dialogs | Confirm, Back; New delivery date; stars and comment; pending lock; uncertain result | order-actions.spec, keyboard-journeys.spec |
| FE-MEM-14 | Proof viewer dialog | Close, Escape, focus return | order-evidence.spec |
| FE-MEM-15 | Saved addresses: list, add, edit, after a delete | Pickup addresses and Recipients links with counts (`?type=`), Add pickup address or Add recipient, Edit (link to `/[id]/edit`), Delete (no confirmation, status line takes focus); form: Label (duplicate check per list), Address combobox with Adjust on map and Change, Contact name, Contact mobile, Notes for the rider, Save address, Cancel (asks when changed) | addresses, controls, keyboard-journeys, untrusted-text; address-form.test (add with Places) |
| FE-MEM-16 | Profile | Change photo (uploads on select; Check photo after a lost upload), Full name, Mobile number, Save changes, three plain order counts, Change email (two steps: New email, Password, Send confirmation code; 6-digit code, Confirm new email, Use a different email, Cancel email change), Change password, 8 notification switches saving per row | profile-validation, profile-overview, avatar-upload, preferences, browser-push, controls, keyboard-journeys; profile-forms.test |
| FE-MEM-17 | Profile, email not confirmed (`/member/confirm-email` redirects here) | Confirmation reminder: 6-digit code, Confirm email, Send another code | email-confirmation, profile-overview |
| FE-MEM-18 | Profile, change password open (`/member/notification-preferences` redirects to `#notifications`) | Current, New and Confirm new password with Show toggles, live rule checklist, Update password, Cancel | controls, profile-validation, session-tabs; profile-forms.test |

## 5. Interaction inventory (FE3)

A committed, reviewable list of every interactive element on every page state in section 4. A new or changed control cannot reach `main` without someone looking at it. This works like the backend's access matrix, where a new route fails a test until it is reviewed.

How it works:

1. `tests/browser/inventory.spec.ts` opens each page state from section 4 with fixtures (and opens each menu, inbox and dialog).
2. It records an **aria snapshot** of the page: the role and accessible name of every landmark, heading and control, for example `- button "Confirm booking" [disabled]`. Snapshots are stored as text files in `tests/browser/inventory/`.
3. A changed control (added, removed, renamed, now disabled) makes the test fail with a readable diff. Accepting the change (`npx playwright test inventory --update-snapshots`) is a deliberate, reviewed step in the pull request.
4. In the same pass it checks rules that apply to every control:
   - every button, link, field and checkbox has an accessible name;
   - every visible control can be reached with the keyboard (it appears in the tab order);
   - no duplicate element `id`s, and every field's label and error message are connected (`aria-describedby`);
   - every internal link points at a route that exists and returns 200 or a redirect to sign-in;
   - buttons inside forms declare `type`;
   - on the phone project, tap targets are at least 24 × 24 px (WCAG 2.5.8).
5. Each inventory file lists, beside every control, the ID of the test that exercises it, for example `# covered by: shipping.spec › parcel details are optional…`. A small check (`npm run test:inventory-coverage`) fails if a control has no covering test, or the named test no longer exists.

Result: a measured "interaction coverage" number (controls with a covering test, out of all controls), with a target of 100% for P1 pages before release.

## 6. What every control type must be tested for

These checklists define a "complete" test for a control. Section 4's gaps are closed against them.

| Control | Required checks |
| --- | --- |
| Button | Name; when it is disabled and why; click and Enter or Space do the same thing; double click sends one request; busy label while pending; focus after success (as WEBSITE-DESIGN-REQUIREMENTS.md says) |
| Link | Correct `href`; navigation keeps the session; `aria-current` in navigation; opens in the same tab unless it is a document (Terms, Privacy from registration) |
| Text field | Label; the shared rule from `input-rules.ts` on submit; message tied with `aria-invalid` and `aria-describedby`; value kept after a server error; `maxlength`, `inputmode` and `autocomplete` correct; normalisation (`+63` becomes `09`) |
| Password field | Show or Hide toggles visibility with `aria-pressed`; the value never appears in a URL or page text; cleared after an uncertain password change |
| Checkbox and radio | Clicking the label toggles it; Space toggles it; disabled state has a visible reason; the right value is sent |
| Select | Options come from data; choosing fills related fields (a saved address fills recipient name and number) |
| File picker | Type and size limits; preview; Cancel clears it; a stale decode cannot replace a newer choice |
| Dialog | Focus moves in; Tab stays inside; Escape closes unless a request is pending; focus returns to the opener, or to a heading if the opener is gone; the page behind is inert |
| Menu and inbox | Open and close with button, Escape and outside click; Tab out closes; items in a logical Tab order; position stays inside the viewport at 320 px |
| Disclosure | Enter and Space toggle; visible focus outline; content hidden when closed |
| Table | Caption; a focusable scroll area at narrow widths; reference links work |
| Pagination and filters | Disabled at the ends; the URL reflects the state; Back restores it |
| Status and error messages | `role="status"` or `role="alert"`; focused when the page says so; wording comes from the backend where the backend wrote it for members |
| Map picker | Search result, map click, drag, Use center, Use my location (allowed and denied), Confirm and Cancel, focus return, stale results ignored |

## 7. Visual regression (FE5)

- `toHaveScreenshot` for the key state of each page in section 4 at 390 px and 1440 px, plus open menus, the inbox and each dialog. That is about 60 images.
- Dates, times and avatars are frozen or masked so that images are stable.
- Images differ between operating systems, so the reference images are generated and compared in CI (Linux, one browser). Updating them is a reviewed step, as with the inventory.
- Threshold: a small pixel tolerance for font smoothing; anything larger fails with a diff image in the report.

The visual spec covers all 53 inventory states at both widths (106 images), including menus, inbox and dialogs. It freezes the clock and masks date/time fields, avatars and the Home greeting. References are separate per platform, browser and project; local runs skip the visual tests unless `VISUAL=1` is set.

**First CI baseline and intended updates:** run the `Website checks` workflow manually with `update_visual_baselines` enabled. Download `visual-references-for-review`, inspect every image and commit the reviewed `desktop/` directory under `tests/browser/visual/linux/chromium/`. A normal visual run uses `--update-snapshots=none`, so missing references fail. Baseline generation is evidence for review, not regression acceptance. References are not yet generated; Linux appearance and the workflow can only be verified in CI.

## 8. Accessibility automation (FE4)

- `@axe-core/playwright` runs in every inventory state (section 5), including open menus and dialogs, with WCAG 2.2 A and AA rules.
- Serious and critical findings fail the test. Moderate ones are listed in the report and fixed or recorded in PLAN.md.
- Keyboard-only journeys run for the core flows: sign in, book (both modes), cancel, reschedule, inbox actions, address CRUD and profile edits. Each journey only presses keys after the first navigation.
- The phone project checks 320 CSS px reflow (the WCAG 400% equivalent for a 1280 px viewport) and reduced motion. Actual browser zoom, VoiceOver and real devices still need manual checks.

## 9. Component tests (FE6)

Some widgets are easier to test thoroughly in isolation with Vitest and Testing Library, using `user-event` for real typing and keyboard:

| Component | Focus |
| --- | --- |
| `Field`, `PasswordField`, `FormMessage` | Labels, error wiring, Show and Hide |
| `ChangeEmailCard` | Both steps, the same-email check, cancel |
| `OrderTable`, `ParcelLines`, `DeliveryEstimate` | Every status colour, empty parcel, past estimate |
| `LocationField` and the picker | Already covered with a mocked Maps SDK; move to `user-event` |
| `RecoveryForm`, `ConfirmEmailForm`, `EmailConfirmationNotice` | Each step and message |
| Booking draft helpers | Already unit-tested; keep at 100% branches |

Unit and component coverage is measured with `@vitest/coverage-v8`. Targets: `src/lib/**` 90% branches, `src/features/**` logic files (non-JSX helpers) 90%. JSX layout is covered by the browser tests rather than by line coverage.

## 10. Running it

| Command | Runs |
| --- | --- |
| `npm test` | Unit, contract and component tests |
| `npm run test:coverage` | The same tests with branch thresholds and coverage reports |
| `npm run test:client-boundary` | Server-only settings absent from built browser assets |
| `npm run test:live:safety` | Live runner safety and missing-account preflight, no staging access |
| `npm run test:live` | Staging-only live cases, designated accounts required |
| `npm run test:performance` | Linux CI Lighthouse and synthetic interaction budgets |
| `npm run test:performance:network` | WebKit synthetic slow-response journeys |
| `npm run test:e2e` | All fixture browser tests (WebKit locally with `PLAYWRIGHT_BROWSER=webkit`) |
| `npm run test:e2e -- inventory` | Interaction inventory |
| `npm run test:e2e -- accessibility keyboard-journeys` | Axe scans, reflow, reduced motion and keyboard journeys |
| `VISUAL=1 npm run test:e2e -- --grep @visual --project=desktop --update-snapshots=none` | Visual comparisons against reviewed Linux references (CI only) |
| `npm run test:inventory-coverage` | Every control has a covering test |

**CI** (kept small to save Actions minutes): every push to a non-draft pull request and to `main` runs lint, formatting, types, unit coverage, inventory coverage, build and runtime configuration. The Chromium fixture browser suite (desktop project, 3 workers) runs once per pull request: when it is opened ready for review, when a draft is marked ready, and when the `run-e2e` label is added; while the label stays on, every push runs it again. The default-off feature-flag check runs with it only when the pull request touches flag-related files. Docs- and Markdown-only changes run nothing. WebKit, the phone project, the Linux Chromium visual comparisons and the performance budgets run only from a manual run (`full`, `visual`, `update_visual_baselines`); WebKit and the phone project also run locally on macOS. Failure artifacts include the Playwright HTML report, traces and screenshots, kept for 7 days.

**Flaky tests:** CI retries a failed browser test once, reports it as flaky and fails the job even if the retry passes. A flaky test gets an issue and is fixed within a week. It is never silently skipped.

## 11. Work items

| ID | Work | Depends on | Size |
| --- | --- | --- | --- |
| FE1 | Shared support: factories (schema-checked), `mockApi` with unhandled-call failure, `signInAs`, `tab`, `expectRequests`, `guards` | none | M |
| FE2 | Move existing specs onto FE1, file by file; fix the WebKit baseline and the load timeouts on the way | FE1 | M |
| FE3 | Interaction inventory: page-state visits, aria snapshots, control rules, coverage map and check | FE1 | M |
| FE4 | Axe scans in every inventory state; keyboard-only journeys | FE3 | S |
| FE5 | Visual regression in CI with masked dynamic content | FE1 | S |
| FE6 | Component tests with `user-event` for the components in section 9; coverage thresholds | none | S |
| FE7 | Close section 4 gaps: Terms checkbox, account-status pages, Pending "Check status", every Help and content disclosure, text with HTML shown as text, no tokens in browser storage | FE1 | S |
| FE8 | Coverage reporting in CI (`@vitest/coverage-v8`) and the inventory coverage number in the run record | FE3, FE6 | S |
| FE9 | WebKit project in CI next to Chromium | FE2 | S |

Order: FE1, FE2 (WebKit green), FE7, FE3, FE4, FE6, FE8, FE5, FE9.

## 12. Done when

- Every page state in section 4 is in the inventory, and every control in it has a covering test (100% interaction coverage for P1 pages, 90% overall).
- Axe reports no serious or critical issue in any state.
- The full fixture suite passes on Chromium and WebKit with no known failures and no flaky tests.
- Visual references exist for every key state, and CI compares against them.
- Unit and component coverage meets the section 9 targets.
