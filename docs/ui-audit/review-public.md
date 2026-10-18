# UI audit: public, sign-in and account-state pages

Scope: states FE-PUB-01 to FE-PUB-12 (sign in, registration, password reset, Help and content pages, rejected account, missing page, route error). Also covers the pending-approval card (`src/features/auth/pending-approval.tsx`, screenshot FE-MEM-03) and the suspended path, because their code lives in `src/features/auth`.

Evidence used: every desktop screenshot in `docs/ui-audit/screenshots/desktop/FE-PUB-*.jpg` plus phone screenshots FE-PUB-01, 03, 05, 07, 09 and 12-missing; `tests/browser/inventory/desktop/FE-PUB-*.aria.yml`; `docs/ui-audit/metrics.json`; `docs/ui-audit/axe-baseline.json`; `src/app/globals.css`; `src/styles/tokens.css`; the mobile screens in `../renier-express/mobile/lib/screens/auth/`. `docs/ui-audit/ground-truth.md` did not exist while this review was written.

Summary: these pages are not "visual trash". They are a plain, mostly correct card-on-a-page layout. The problems are specific:

- **Dead ends.** Contact support has no contact details. The rejected page tells the member to "Register again" but only offers Sign out. The route error on Orders offers "Go to orders", which reloads the page that just failed.
- **Controls that do something other than their label says.** "Request a new code" does not send a code. It goes back to the email step. "Back to website" goes to `/`, which redirects to `/member`, which sends a signed-out visitor to Sign in. On desktop, "Take a photo" opens the same file picker as "Choose File".
- **No shared visual system.** There are three h1 sizes, three card treatments, 13 font sizes between 0.72rem and 0.95rem, and error and success colours hard-coded outside the tokens.

---

## 1. Control inventory

The verdict column uses keep / merge / move / delete / rewrite. The endpoint column lists the website `/api/*` route (which the server proxies to the backend) or the page it navigates to.

### Shared public shell (`src/components/layout/public-shell.tsx`). Present in all 17 FE-PUB states, counted once.

| State | Control (label) | Type | Member job | Endpoint / route | Verdict | Reason |
|---|---|---|---|---|---|---|
| all FE-PUB | Skip to content | link | Keyboard users jump past the header | `#main-content` | keep | Required for accessibility. |
| all FE-PUB | Renier Express home (logo) | link | Go home | `/member` (signed-out visitors are redirected to `/login`) | keep | Matches the design requirement that the logo goes to member Home. Its text fails axe colour contrast on every page (see V7). |
| all FE-PUB | Help | link | Find answers | `/help-faqs` | keep | On `/help-faqs` it links to the current page and has no `aria-current` (FE-PUB-09). |
| all FE-PUB | Delivery guidelines (footer) | link | Read the rules | `/delivery-guidelines` | keep | Needed in a public footer. |
| all FE-PUB | Terms of Service (footer) | link | Legal | `/terms-of-service` | keep | |
| all FE-PUB | Privacy Policy (footer) | link | Legal | `/privacy-policy` | keep | |
| all FE-PUB | Contact support (footer) | link | Get help from a person | `/contact-support` | rewrite | The destination has no contact channel (FE-PUB-10-contact). Either publish real details or stop presenting it as a support route. |

### Sign in: FE-PUB-01, FE-PUB-02-fields, FE-PUB-02-backend (`src/features/auth/login-form.tsx`)

| State | Control (label) | Type | Member job | Endpoint / route | Verdict | Reason |
|---|---|---|---|---|---|---|
| FE-PUB-01/02 | Email | textbox | Identify account | part of `POST /api/auth/login` | keep | |
| FE-PUB-01/02 | Password | textbox | Authenticate | part of `POST /api/auth/login` | keep | |
| FE-PUB-01/02 | Show password | toggle button | Check what was typed | none (client) | keep | |
| FE-PUB-01/02 | Forgot password? | link | Recover access | `/forgot-password` | move | It sits between the last field and the submit button (login-form.tsx:51-53), so it breaks the field-to-submit path. Put it on the Password label row, right-aligned. |
| FE-PUB-01/02 | Sign in | submit button | Sign in | `POST /api/auth/login` | keep | |
| FE-PUB-01/02 | Create an account | link | Register | `/register` | keep | |
| FE-PUB-02-backend | "Invalid email or password." | alert (not a control) | Explain the failure | response of `POST /api/auth/login` | keep | Shows the backend message, as AGENTS.md requires. |

### Register: FE-PUB-03 (ID photo), FE-PUB-04 (invite code), FE-PUB-05 (uncertain result) (`src/features/auth/registration-form.tsx`)

| State | Control (label) | Type | Member job | Endpoint / route | Verdict | Reason |
|---|---|---|---|---|---|---|
| 03/04/05 | Full name | textbox | Identity | part of `POST /api/auth/register` | keep | |
| 03/04/05 | Mobile number | textbox (placeholder "09XXXXXXXXX") | Contact for riders | part of `POST /api/auth/register` | rewrite | The format is only given as a placeholder, which disappears once the member types (registration-form.tsx:239). Use the `hint` prop of `Field`. |
| 03/04/05 | Email | textbox | Login identity | part of `POST /api/auth/register` | keep | |
| 03/04/05 | Password | textbox | Credential | part of `POST /api/auth/register` | keep | The rule text at :267 is not connected to this field through `aria-describedby`. |
| 03/04/05 | Show password | toggle | Check what was typed | none | keep | |
| 03/04/05 | Confirm password | textbox | Avoid typos | none (client check :132) | keep | A mismatch shows only as a top-of-form banner, not on the field (:133). |
| 03/04/05 | Show confirm password | toggle | Check what was typed | none | merge | Replace the two Show toggles with one toggle that controls both fields. Two toggles side by side are noise (FE-PUB-03 desktop). |
| 03/04/05 | DCPH ID photo | radio | Choose a verification method | none | rewrite | "DCPH" is not explained on this form. The full name appears only in the Terms. A member arriving with an invite link still has to read past this option first. |
| 03/04/05 | Invite code | radio | Choose a verification method | none | rewrite | Rename to "I have an invite code". Without a token, the photo option is preselected (:43). |
| 03 | Choose your DCPH ID photo ("Choose File / no file selected") | native file input | Upload ID | `POST /api/auth/registration-photo` on submit | rewrite | An unstyled native control with lowercase "no file selected" text. It is the only native-looking widget on the site (FE-PUB-03). |
| 03 | Take a photo | label styled as a link, for a hidden camera input | Capture ID on a phone | `POST /api/auth/registration-photo` on submit | merge | Desktop browsers ignore `capture="environment"` (:320), so on desktop this opens the same file dialog as Choose File. Show it only on touch devices, or merge both into one styled picker. |
| 03 (after choosing a photo) | Remove photo | text button | Undo a wrong photo | none | keep | |
| 04 | Invite code | textbox | Enter code | `GET /api/auth/invite?code=` then `POST /api/auth/register` | keep | Prefilled from `?token=`, which is correct. |
| 03/04/05 | I agree to the Terms of Service and the Privacy Policy | checkbox | Consent | part of the submit gate (:136) | keep | The error for not ticking it appears in the top banner, far from the checkbox (:137). |
| 03/04/05 | Terms of Service (inline) | link, new tab | Read the terms before agreeing | `/terms-of-service` | keep | |
| 03/04/05 | Privacy Policy (inline) | link, new tab | Read the policy before agreeing | `/privacy-policy` | keep | |
| 03/04/05 | Create account | submit | Register | `GET /api/auth/invite` or `POST /api/auth/registration-photo`, then `POST /api/auth/register` | keep | |
| 03/04 | Already registered? Sign in | link | Switch to sign in | `/login` | keep | |
| 05 | Sign in to check your account | link inside an alert | Recover from an uncertain result | `/login` | keep | This is the right action, but it is styled as a danger alert, and 23 disabled controls stay on screen around it (metrics: 23 interactive, 1271px tall). |
| 05 | All fields, radios, checkbox, Create account (disabled) | disabled controls | none | none | delete | Replace the form with a result panel. A pink, disabled form at 65% opacity (globals.css:1012-1015) looks broken. |
| 05 | Already registered? Sign in | link | Sign in | `/login` | delete | In this state it is the second link to the same place within one screen. |

### Reset password: FE-PUB-06, FE-PUB-07, FE-PUB-08 (`src/features/auth/recovery-form.tsx`)

| State | Control (label) | Type | Member job | Endpoint / route | Verdict | Reason |
|---|---|---|---|---|---|---|
| 06 | Email | textbox | Identify account | `POST /api/auth/forgot-password` | keep | |
| 06 | Send code | submit | Request a code | `POST /api/auth/forgot-password` | keep | |
| 06 | Back to sign in | link | Leave | `/login` | keep | |
| 07 | 6-digit code | textbox (`maxLength={7}`) | Prove ownership | part of `POST /api/auth/reset-password` | keep | The label says 6 digits but the field accepts 7 characters (recovery-form.tsx:112). Check whether input-rules allows a space. |
| 07 | New password | textbox | New credential | part of `POST /api/auth/reset-password` | keep | |
| 07 | Show new password | toggle | Check what was typed | none | merge | Use one toggle for both fields, as in registration. |
| 07 | Confirm new password | textbox | Avoid typos | none | keep | |
| 07 | Show confirm new password | toggle | Check what was typed | none | merge | See above. |
| 07 | Set new password | submit | Reset | `POST /api/auth/reset-password` | keep | |
| 07 | Request a new code | full-width secondary button | Get another code | none: `startOver()` returns to the email step (:73-79) | rewrite | The label promises a resend but the button sends nothing. The mobile app calls the same action "Use a different email" (forgot_password_screen.dart:378). Either relabel it, or make it call `POST /api/auth/forgot-password` with the stored email. A full-width button also gives a rare fallback the same weight as the primary action. |
| 07 | Back to sign in | link | Leave | `/login` | keep | |
| 08 | Back to sign in | primary button | Continue to sign in | `/login` | rewrite | Label it "Sign in". It is the next step, not a step back. |

### Help and content pages: FE-PUB-09, FE-PUB-10-* (`src/app/(public)/help-faqs/page.tsx`, `[content]/page.tsx`, `src/components/content/support-content.tsx`)

| State | Control (label) | Type | Member job | Endpoint / route | Verdict | Reason |
|---|---|---|---|---|---|---|
| 09 | 13 FAQ disclosures ("Can I use my existing account?" … "I forgot my password.") | `<details>/<summary>` | Find an answer | none | rewrite | All 13 answers are hidden, so the member needs up to 13 clicks to scan a page whose answers are one to three sentences. There is no search and no expand-all. The default ▶ marker is unstyled. Show answers expanded under section headings, or add an in-page index. |
| 09 | "Request a password reset" (inside the "I forgot my password." answer) | inline link | Recover access | `/forgot-password` | keep | A task-specific link, as the design requirements ask. |
| 09 | Delivery guidelines / Terms / Privacy / Contact support (in-card `SupportLinks`) | 4 links | Move to another info page | the four content routes | delete | Identical to the four footer links about 120px below (FE-PUB-09). |
| 10-guidelines | 8 disclosures (packaging, liquids, weight, dimensions, prohibited items, pickup prep…) | details | Learn the rules before booking | none | rewrite | Reference rules such as prohibited items and weight limits should be visible without clicking. |
| 10-guidelines | in-card SupportLinks (Help, Terms, Privacy, Contact) | 4 links | Navigate | content routes | merge | Only "Help" is missing from the footer. Add Help to the footer and delete this row. |
| 10-privacy | 13 disclosures ("Account information", "Service delivery", "Legal compliance"…) | details | Read the policy | none | rewrite | Legal text hidden behind noun-phrase toggles. Terms (FE-PUB-10-terms) is shown as prose, so the two legal pages use different formats. |
| 10-privacy | in-card SupportLinks | 4 links | Navigate | content routes | merge | Same as above. |
| 10-terms | Contact support (in section 9) | inline link | Ask about the terms | `/contact-support` | rewrite | It leads to a page with no contact details. |
| 10-terms | in-card SupportLinks | 4 links | Navigate | content routes | merge | Same as above. |
| 10-contact | in-card SupportLinks (Help, Guidelines, Terms, Privacy) | 4 links | Navigate | content routes | merge | Same as above. These are the page's only controls because it has no contact method. |

### Account states: FE-PUB-11 (rejected), pending (FE-MEM-03), suspended (no screenshot state)

| State | Control (label) | Type | Member job | Endpoint / route | Verdict | Reason |
|---|---|---|---|---|---|---|
| 11 | Sign out | text button (`.text-button`) | Leave the account | opens a dialog, then `POST /api/auth/logout` | rewrite | It is the only action on the page, styled like a footnote (FE-PUB-11). The page text says "Register again with a clear photo" but has no Register action. Make the primary action "Register again" (sign out, then go to `/register`) and keep Sign out as the secondary action. |
| 11 | Sign out? dialog: Stay signed in | button | Cancel | none | delete | A rejected account has nothing to lose by signing out. The mobile app's account-status screen signs out directly (account_status_screen.dart:32). |
| 11 | Sign out? dialog: Sign out | button | Confirm | `POST /api/auth/logout` | delete | Same reason. Sign out directly. |
| pending (FE-MEM-03) | Check status | secondary button | See whether approval has happened | `GET /api/auth/session` | keep | Correct, but the only action on the page is a secondary button. |
| pending | Confirm email (inside `EmailConfirmationNotice`, when the email is unconfirmed) | link | Confirm email | `/member/confirm-email` | keep | |
| suspended | none | n/a | Find out why and what to do | `/account-status/suspended` is never rendered: `pageSession()` throws 401 for an inactive account (session.ts:49) and the page redirects to `/login` | rewrite | Registration accepts `/account-status/suspended` as a destination (registration-form.tsx:184), but the page only handles `rejected` and redirects every other value (account-status/[mode]/page.tsx:13). A suspended member only sees "Your account is suspended." as a sign-in error, with no next step. The mobile app has a dedicated suspended screen (account_status_screen.dart:135). |

### Missing page and route error: FE-PUB-12-missing, FE-PUB-12-error (`src/app/not-found.tsx`, `src/app/error.tsx`)

| State | Control (label) | Type | Member job | Endpoint / route | Verdict | Reason |
|---|---|---|---|---|---|---|
| 12-missing | Go to orders | primary button | Find a delivery | `/member/orders` | rewrite | Make Home the primary target ("Go to Home"). A signed-out visitor who mistypes a URL is sent to Orders and then bounced to Sign in. |
| 12-missing | Back to website | secondary button | Leave | `/`, which redirects to `/member`, which redirects to `/login` when signed out | delete | The label is vague (this is the website), and it ends up at the same place as the primary button. |
| 12-error | Try again | primary button | Retry | reloads the page | keep | |
| 12-error | Go to orders | secondary link-button | Escape | `/member/orders` | rewrite | The FE-PUB-12-error state is an error on `/member/orders`, so this link reloads the page that just failed. Use "Go to Home". |

### Verdict counts (rows above; repeated states counted once)

| Verdict | Count |
|---|---|
| keep | 37 |
| rewrite | 15 |
| merge | 8 |
| delete | 6 |
| move | 1 |
| **Total** | **67** |

Grouped rows count as one row each: the 13 Help disclosures, the in-card SupportLinks sets and the disabled FE-PUB-05 form.

---

## 2. Heuristic evaluation (Nielsen)

Severity scale: 0 = not a problem, 1 = cosmetic, 2 = minor, 3 = major, 4 = catastrophe.

| ID | Heuristic | State(s) | Evidence | Sev |
|---|---|---|---|---|
| PUB-H1 | 9 Help users recover from errors / 3 User control | FE-PUB-10-contact, FE-PUB-10-terms §9, FE-PUB-11 | Contact support only says "Support contact details are not available yet." (`[content]/page.tsx:28-29`). The Terms ("see Contact support") and the rejected fallback ("Please contact the Renier Express team…", `account-status/[mode]/page.tsx:17`) both send members to this dead end. The mobile app publishes an email, phone and Viber number (`support_screens.dart:395-441`). The website comment says those do not work yet, so this needs an owner decision, not a placeholder. | 4 |
| PUB-H2 | 2 Match between system and the real world | FE-PUB-07 | "Request a new code" calls `startOver()` and returns to the email step without sending anything (recovery-form.tsx:73-79, 142-149). A member who clicks it expecting an email then has to click Send code again. Mobile's label is "Use a different email". | 3 |
| PUB-H3 | 3 User control and freedom | FE-PUB-11 | The body text says "Register again with a clear photo", but the only control is a small "Sign out" text button that opens a confirmation dialog (logout-button.tsx:33-41). Getting to registration takes 3 clicks plus a URL the member must know. | 3 |
| PUB-H4 | 9 Recover from errors | FE-PUB-12-error | The fixture fails `/member/orders`, and the escape route is "Go to orders" (error.tsx:22-24). The error page also renders `PublicShell` for a signed-in member, so the member navbar (Home, Orders, Saved addresses, bell, account) disappears. The only way back is the logo. | 3 |
| PUB-H5 | 1 Visibility of system status | suspended (no state) | `/account-status/suspended` can never render (page.tsx:13; session.ts:49), and the inventory has no state for it. A suspended member gets a sign-in error and nothing else. | 3 |
| PUB-H6 | 8 Aesthetic and minimalist design | FE-PUB-05 | After an uncertain registration, all 23 controls stay on screen, disabled at 65% opacity, with a pink CTA. The only useful element is the "Sign in to check your account" link, inside a danger-red alert. The outcome is "may have succeeded", which is not a failure. | 3 |
| PUB-H7 | 7 Flexibility and efficiency | FE-PUB-09, 10-guidelines, 10-privacy | 34 collapsed disclosures across three pages. No answer is visible without a click, there is no search, and there is no expand-all. Page heights are 1590, 1281 and 1665px of mostly question titles. | 2 |
| PUB-H8 | 4 Consistency and standards | FE-PUB-09 vs FE-PUB-10-terms | Privacy uses accordions with noun-phrase summaries, while Terms uses numbered prose. The two legal documents are formatted differently for no reason. | 2 |
| PUB-H9 | 5 Error prevention / 9 Recover | FE-PUB-03/04 | Password mismatch, missing consent and missing photo errors all go to the single top banner (registration-form.tsx:132-142). The member then scrolls up to read the error and back down to fix the field. On phone, the banner is about 1000 CSS px from the checkbox (FE-PUB-03 mobile). | 2 |
| PUB-H10 | 4 Consistency | FE-PUB-03 | On desktop, "Take a photo" opens the same file dialog as "Choose File" (desktop browsers ignore `capture`). That is two controls for one job, in two visual styles: a native button and an underlined link. | 2 |
| PUB-H11 | 6 Recognition rather than recall | FE-PUB-07 | The "Check your email" step does not say which address the code went to. The backend message "We sent a 6-digit code." is shown as is. The email is already in component state (`email`, recovery-form.tsx:25). | 2 |
| PUB-H12 | 2 Match the real world | FE-PUB-12-missing | "Back to website": the member is already on the website. Its target `/` silently redirects twice. | 2 |
| PUB-H13 | 4 Consistency | FE-PUB-08 | "Password updated" heading followed by a "Password updated." success box (recovery-form.tsx:84-88). Three headings say the same thing on one card: h1 "Reset password", h2 and the notice. | 1 |
| PUB-H14 | 1 Visibility of system status | FE-PUB-09 | The header "Help" link is a self-link on the Help page with no current-page indicator. The footer and the in-card SupportLinks repeat the same four links, about 120px apart. | 1 |
| PUB-H15 | 10 Help and documentation | FE-PUB-03/04 | "DCPH" is never expanded on the registration form. "Dachshund Club of the Philippines" appears only in Terms §2. | 1 |
| PUB-H16 | 4 Consistency | FE-MEM-03 pending | The badge reads "Pending Verification" because of `text-transform: capitalize` (globals.css:1107), but the source says "Pending verification" (pending-approval.tsx:16). The rest of the site uses sentence case. | 1 |
| PUB-H17 | 5 Error prevention | FE-PUB-07 | "6-digit code" field has `maxLength={7}` (recovery-form.tsx:112). | 1 |

---

## 3. Visual design findings

**V1. Three h1 sizes in one flow.** The global h1 is `clamp(2rem, 4vw, 3.5rem)` (globals.css:27-31). `.auth-card h1` overrides it to 1.9rem (:867-869) and `.prose h1` to 2rem (:1511-1513). `.starter-page` has no override, so "Page not found" and "Unable to load this page" render at about 51px on a 1280px viewport, roughly 1.8× the "Sign in" h1 (FE-PUB-12-missing vs FE-PUB-01). The error page heading is the largest type on the whole site.

**V2. Three card treatments.** `.auth-card` has 36px padding, a shadow (`#382a2410`, a hard-coded colour) and max-width 480/760 (:857-866). `.card.prose` has 24px padding, no shadow and max-width 760 (:116-121, 1507-1510). `.starter-page` is 640px wide, but its padding rule `.starter-page .card` (:741-743) targets a descendant while both classes sit on the same element (not-found.tsx:7, error.tsx:8). The rule never matches, so the padding falls back to 24px. Then `.starter-page h1 { margin-top: 20px }` (:744) adds 44px above the title against 24px at the sides. The title visibly sits low in the card (FE-PUB-12-*). Content pages measure 760px, so cards jump between widths as the member moves from Sign in (480) to Register (760) to Help (760) to 404 (640).

**V3. Font-size soup.** globals.css uses 13 distinct sizes between 0.72rem and 0.95rem: 0.72, 0.73, 0.75, 0.76, 0.78, 0.8 (12 uses), 0.82, 0.83, 0.85 (10 uses), 0.86, 0.88, 0.9 and 0.95. On the sign-in card alone: label 0.86rem (:910), input 0.9rem (:923), Show 0.78rem (:954), field error 0.8rem (:958), notice 0.86rem (:965), text link 0.85rem (:986), form footer 0.86rem (:1001). Body text is 15px (:11), so "Forgot password?" (12.75px) and labels (12.9px) are smaller than the body copy. Collapse these to a 4-step scale (12/14/15/17) defined as tokens.

**V4. Colours outside the tokens.** Error and success colours are hard-coded: invalid border `#ae312b` (:930), field error `#a02923` (:957), danger notice `#fff2ef / #912d25 / #eec5bd` (:969-971), success notice `#eaf6f1 / #25634f / #b7d8ca` (:974-976). tokens.css already defines `--status-error #9f1239` and `--status-success #0f7a42` (tokens.css:20-29) taken from the mobile `design_tokens.dart`, but these pages ignore them. The result is three different reds on one error screen (FE-PUB-02-fields): brand red on the button, `#ae312b` on the border and `#a02923` on the message.

**V5. Focus ring clashes with error state.** In FE-PUB-02-fields, the invalid Email field shows a 3px teal outline (:925-928) around a red border. Two competing accent colours mark one field. Outline offsets also differ: 4px for links and buttons (:46-47), 2px for inputs (:927), 3px for the camera label (:1074).

**V6. Unstyled `.notice` on Contact support.** `<p className="notice">` has no `danger`/`success` modifier, so `border: 1px solid` (:962) inherits the dark text colour. The result is a black-bordered box (FE-PUB-10-contact) that looks like nothing else in the product.

**V7. The brand wordmark fails contrast on every page.** axe reports `color-contrast` on `.brand > span` in all 34 FE-PUB captures (axe-baseline.json). `--primary #d33f49` on `--background #fefcfc` is about 4.3:1, at 1.15rem / 800 weight (:69-77), which is below the large-text size threshold. Use `--primary-pressed` for the text and keep `--primary` for the icon.

**V8. Phone header.** The wordmark breaks onto two lines on purpose (`Renier<br/>Express`, wordmark.tsx:19-23) next to a 36px icon. On iPhone 13 this makes about 100 CSS px of header for a logo and one link (FE-PUB-01 mobile).

**V9. Buttons on the 404 page on phone.** `.actions` wraps (:111-115), so "Go to orders" and "Back to website" stack at two different natural widths (FE-PUB-12-missing mobile). Auth pages use full-width buttons. Pick one rule for phones: full-width stacked buttons.

**V10. Native controls left raw.** The file input shows the WebKit "Choose File / no file selected" control with `::file-selector-button` only lightly restyled (:1053-1061), and FAQ summaries use the default ▶ marker (`.prose summary`, :1521-1524). These are the two places where the site looks unfinished.

**V11. Hierarchy on content pages.** Section h2 is 1.2rem (:32-35) and FAQ summaries are bold body text, so on Help and Privacy the section headings barely stand out from the questions. In FE-PUB-09, "Getting started" and "Can I use my existing account?" read as the same level. Each `details` has 18px vertical padding (:1517-1520), which gives 13 identical rows with nothing to anchor the eye.

**V12. Duplicate and dead CSS.** `.landing` is declared at :139-143 and again at :871-874. `.public-footer` is declared at :166-173 and :875-879. `.hero`, `.feature-grid` and `.preview-label` (:131-165) have no users in `src/`. They are leftovers from a landing page that no longer exists, and the "preview" label conflicts with the copy rules. Delete them.

**V13. Inconsistent radii.** Values in use are 6, 8, 10, 12, 14, 16, 20 and 24px, 99px and 999px, plus the tokens `--radius-sm/md/lg`. Inputs (:920) and notices (:963) use 10px, which is not a token. Cards use 16px and buttons 12px.

**V14. Pending card versus auth cards.** The pending card (FE-MEM-03) is full-bleed, about 1850px wide on desktop, with a one-line message and a lone secondary button. The rejected card (FE-PUB-11) is a 480px centred auth card. Two sibling account states are shown in two different layouts. The status badge also touches the h1 with no gap (global h1 margin-top 0, :21-26).

**V15. Desktop vs phone.** No horizontal overflow in any FE-PUB state (metrics.json). Registration is 1445 CSS px tall on phone versus 1205 on desktop. The paired grid collapses to one column at 600px (:1529-1532), which is correct. Phone rendering is otherwise sound, so the problems are the system-level ones above, not responsive bugs.

---

## 4. Copy findings (AGENTS.md "Member-facing copy")

| Where | Text | Problem | Suggested |
|---|---|---|---|
| Contact support (`[content]/page.tsx:29`) | "Support contact details are not available yet." | A development note. The rules ban "preview"/development notes. | Publish the real channels after owner sign-off, or remove the page and every link to it. |
| Contact support h2 | "When you contact support, include" | Instructions for contacting a channel the page does not provide. | Show only when a channel exists. |
| Rejected fallback (`account-status/[mode]/page.tsx:17`) | "Please contact the Renier Express team that provided your registration details." | Not actionable: no channel is given. | Pair it with a real contact method and a "Register again" action. |
| Rejected (fixture reason) | "…Register again with a clear photo." | The page offers no way to register again. | Add the action. |
| 404 (`not-found.tsx:17`) | "Back to website" | Vague. The member is on the website. | "Go to Home". |
| 404 body | "Check the address, or go to your orders to find a delivery." | Assumes the visitor wanted an order. | "Check the address, or go to Home." |
| Route error button | "Go to orders" (on an Orders failure) | Sends the member back to the failing page. | "Go to Home". |
| Reset, step 2 | "Request a new code" | Misdescribes the action, which returns to the email step without sending. | "Use a different email" (the mobile label) or make it really resend. |
| Reset, step 2 heading | "Check your email" + "We sent a 6-digit code." | Does not say which email. | "We sent a 6-digit code to name@example.com." |
| Reset, done | "Password updated" (h2) + "Password updated." (notice) | Says the same thing twice. | Keep the h2, show "Other devices have been signed out." as the body, and drop the notice. |
| Reset, done button | "Back to sign in" | It is the next step, not "back". | "Sign in". |
| Register, uncertain | "Your account may have been created. Sign in to check before registering again." + "Sign in to check your account" | The sentence and the link repeat each other, inside a danger alert. | Heading "We could not confirm your registration", one sentence, and one primary "Sign in" button. |
| Help FAQ | "Can I use my existing account?" / "Yes. Sign in with the email and password you use for Renier Express." | This question only exists because the site frames itself against the app. The rules ban text about the website being a browser version of the app. The answer is also circular. | Delete it, or rewrite as "Do I need a separate account for the website?" only if members actually ask. |
| Help FAQ | "I forgot my password." | A statement in a list of questions. | "What if I forgot my password?" |
| Pending badge | "Pending Verification" (rendered) | Title case from CSS `capitalize`, while the site uses sentence case elsewhere. | Remove `text-transform: capitalize` (globals.css:1107) and use the backend status label. |
| Register | "DCPH ID photo" | Unexplained acronym. | "DCPH (Dachshund Club of the Philippines) ID photo" the first time it appears. |
| Register mobile number | placeholder "09XXXXXXXXX" | Format hint hidden in a placeholder. | Hint: "11 digits, starting with 09". |

What passes: task headings ("Sign in", "Create account", "Reset password", "Registration not approved") and backend errors shown as is ("Invalid email or password."). There are no slogans or decorative subtitles anywhere in this area.

---

## 5. Top 10 changes for this area (ranked by member impact)

1. **Fix Contact support.** Owner decision needed: publish the working channels or remove the page and the 7 links to it (footer on 17 pages, Terms §9, SupportLinks). Right now every "contact support" instruction in Help, Terms and the rejected page leads to a dead end. (PUB-H1)
2. **Give the rejected page a way forward.** Make "Register again" the primary action (sign out, then `/register`), add a real contact route, and drop the sign-out confirmation dialog. (PUB-H3)
3. **Render a suspended state.** Make `/account-status/[mode]` handle `suspended`, as the mobile app does, instead of redirecting to Sign in, and add an inventory state for it. (PUB-H5)
4. **Fix the error and missing-page exits.** Use "Go to Home" as the target for both pages, delete "Back to website", and render the member shell on route errors for signed-in members so navigation survives. (PUB-H4, PUB-H12)
5. **Fix "Request a new code".** Make it resend to the stored email via `POST /api/auth/forgot-password`, with a short cooldown, and add a separate "Use a different email" link. Show the destination email in the step heading. (PUB-H2, PUB-H11)
6. **Replace the uncertain-registration screen.** Swap the disabled form for a neutral result panel with one "Sign in" button. (PUB-H6)
7. **Make Help and Guidelines scannable.** Show answers expanded under section headings (or add an in-page index), render Privacy as prose like Terms, and delete the in-card SupportLinks after adding Help to the footer. (PUB-H7, PUB-H8, PUB-H14)
8. **One type scale and one card component.** Collapse the 13 small font sizes into tokens, set a single h1 size for public pages (about 1.9–2rem), and fix the dead `.starter-page .card` selector and the extra h1 margin. (V1, V2, V3)
9. **Move status colours to tokens.** Use `--status-error` and `--status-success` for notices, field errors and invalid borders, and fix the unstyled `.notice` on Contact support. Use `--primary-pressed` for the wordmark text to clear the axe failure on all 34 captures. (V4, V6, V7)
10. **Registration form clean-up.** Show field-level errors for password mismatch and consent. Use one styled photo picker, with "Take a photo" only on touch devices. Use one Show toggle per password pair. Turn the mobile format placeholder into a hint and explain DCPH. Move "Forgot password?" onto the Password label row on Sign in. (PUB-H9, PUB-H10, PUB-H15)
