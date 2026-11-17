# Renier Express member website

## What this project is

The website lets Renier Express **members** (customers) use the whole system in a browser, without installing the mobile app. It is not a separate product. It uses the same accounts, orders, addresses and notifications as the app, through the same backend. A member can book on the website, track the order in the app, and switch back without anything diverging.

## Source of truth: `renier-express`

[`jmfntla/renier-express`](https://github.com/jmfntla/renier-express) (local checkout: `../renier-express`) is the source of truth. This website follows it, never the reverse.

| Question | Where the answer lives |
| --- | --- |
| Which endpoints exist, and their request/response shapes and validation | `backend/src/modules/**` (controllers and DTOs), `backend/src/common/validation/input-rules.ts`, Swagger at `https://renier-api-staging.up.railway.app/docs` |
| Business rules (statuses, cancel/reschedule, capacity, cutoff, same-day) | `docs/architecture/BUSINESS-RULES-AND-PROTOCOLS.md` and the backend services |
| Which member features exist and how they behave | Mobile app: `mobile/lib/screens/member/`, `screens/auth/`, `screens/common/`, and `mobile/lib/services/backend_repository.dart` (every member API call) |
| Brand colours, status colours, type scale, component shapes and icons | `mobile/lib/config/design_tokens.dart`, `mobile/lib/config/app_theme.dart`, `mobile/lib/widgets/app_ui.dart` and `mobile/tool/icon_map.md`; on the website they live in `src/styles/tokens.css` and `src/components/ui/*` (see `docs/WEBSITE-DESIGN-REQUIREMENTS.md`) |
| Help, guidelines, terms, privacy and support text | `mobile/lib/screens/common/support_screens.dart`, `terms_of_service_screen.dart` |

Rules:

- When the website and `renier-express` disagree, change the website.
- Call only endpoints that exist on `renier-express` `main`. Do not invent website-only endpoints or keep features that depend on them.
- Match the mobile member feature set and behaviour (rules, validation, statuses, flows). Do **not** copy mobile screen placement. The website has its own layout (see Design).
- Do not change `renier-express` from this project. If the backend looks wrong or is missing something the website needs, write it down in `docs/PLAN.md` and tell the owner. Backend changes are separate PRs in that repo and follow `../renier-express/AGENTS.md`.
- Before starting work, check for upstream changes:
  `git -C ../renier-express fetch && git -C ../renier-express log --oneline <synced-commit>..origin/main`.
  The synced commit is recorded at the top of `docs/PLAN.md`. Review new member-facing changes before building on old assumptions.

## Scope

In scope (member only): sign-in, registration (ID photo or invite code), password reset, email confirmation, pending/rejected/suspended states, onboarding, Home, Orders, booking (scheduled and same-day), order detail with tracking, proof, cancel, reschedule and rating, saved addresses, notifications and preferences, profile/account settings, and the help/guidelines/legal/support pages.

Out of scope: admin and rider features, the simulation harness, APK downloads. Admin and rider accounts are refused at sign-in and directed to the app.

## Architecture and security (do not weaken)

- Next.js App Router. The browser talks only to this website's `/api/*` routes, and the Next server calls the backend.
- `RENIER_API_BASE_URL` is server-only. Never expose it, and never copy backend or mobile `.env` files.
- The session JWT lives in an HttpOnly cookie. No tokens or account data in `localStorage` or `sessionStorage`.
- Every proxied call must be listed in `src/lib/server/customer-routes.ts` (matched by `customer-policy.ts`), with Zod validation of input and output. Only add routes that exist on `renier-express` main. `npm test` checks them against `tests/contracts/renier-api.openapi.json`, so refresh it with `npm run contracts:update` when the backend changes. No open proxy, no demo accounts or data, no fallback backend.
- Pages are guarded on the server. A client layout is not authorization.
- Mutations check origin and headers, and writes are never retried automatically.

## Design (owner requirements)

Read `docs/WEBSITE-DESIGN-REQUIREMENTS.md` before UI work. In short:

- Use the mobile app's look (brand colours, status colours, Geist, rounded Material icons, the pin logo and component shapes) with a website layout. Type is Geist, the app's font (owner decision 2026-11-15, replacing Figtree). Icons are Material Icons in the rounded variants the app uses, drawn by `src/components/ui/icon.tsx`. Colours, type, radii and shadows come only from `src/styles/tokens.css`. Top navbar with Home, Orders and Saved addresses and an always-visible order search. Notification bell and account dropdown at the top right. Navigation stays at the top on phones.
- The bell opens a floating inbox over the current page. There is no notifications page; `/member/notifications` redirects to Home with the inbox open.
- The logo goes to member Home and keeps the session. Help has no My account or Sign in shortcut buttons.
- Home shows real order activity, not shortcut cards. Order search lives in the navbar on every page.

## Member-facing copy

Write task headings, useful instructions, real statuses and actionable errors. No decorative subtitles, slogans, "preview"/development notes, or text about the website being a browser version of the app. Say "the Orders page", not "the Orders tab". Show backend error messages when they are meant for the member.

## Code

- Components and layouts go under `src/components`. Feature UI goes under `src/features/<area>`. API contracts (Zod) go under `src/lib/api`. Server-only code goes under `src/lib/server`.
- Write readable code: one statement per line, no long one-line chains, and split components that grow past one clear job.
- Validation rules live in `src/lib/api/input-rules.ts`, copied from the backend's `input-rules.ts`, DTOs and mobile `validators.dart`. Use it instead of writing new regexes.
- Add a dependency only when the feature that needs it is being built.

## Workflow

- **Plan and progress:** `docs/PLAN.md` is the single plan and progress register. Update it before starting work and before every handoff or final response. Use NOT STARTED / IN PROGRESS / DONE / BLOCKED, and list what was done, what remains and the test evidence. A page that renders is not a finished feature.
- **Checks for every change:** `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm run build`, `npm test`, and the affected browser suites with `PLAYWRIGHT_BROWSER=webkit npm run test:e2e` (desktop and phone projects). Compare failures with the WebKit baseline in `docs/PLAN.md`. Use Node 24.
- **Tests use fixtures.** Passing fixture tests is not the same as working against the real backend. Live checks run against the Railway staging API with designated test accounts.
- **Shared data:** do not create, change or delete anything on the staging/production API (bookings, accounts, addresses) unless the owner asks for it in this conversation.
- **Git:** branch from `main` (`feature/<area>`, `fix/<area>`, `docs/<area>`), keep commits focused, and open a PR into `main`.
