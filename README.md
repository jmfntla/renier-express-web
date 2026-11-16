# Renier Express member website

The member side of Renier Express in a browser, so customers can book and track deliveries without installing the mobile app. It uses the same backend and accounts as the app.

The source of truth is [`jmfntla/renier-express`](https://github.com/jmfntla/renier-express) (backend API and mobile app). Read [AGENTS.md](AGENTS.md) for the project rules and [docs/PLAN.md](docs/PLAN.md) for the current plan and progress.

## Run locally

Use Node 24 (`.nvmrc`). On macOS with Homebrew: `export PATH=/opt/homebrew/opt/node@24/bin:$PATH`.

```bash
npm ci
cp -n .env.example .env.local
npm run dev
```

Open http://localhost:3001.

- `RENIER_API_BASE_URL` is the HTTPS origin of the backend API (staging: `https://renier-api-staging.up.railway.app`). It is used only on the server.
- `WEB_ORIGIN` must match the browser origin exactly. Plain HTTP is allowed only for localhost.
- No database credentials, JWT secrets or mobile `.env` files belong here.
- `npm start` runs the built standalone server on port 3001 (`npm start -- --port 3101` or `PORT` to change it).

## Checks

```bash
npm run lint
npm run typecheck
npm test
npm run build
PLAYWRIGHT_BROWSER=webkit npm run test:e2e
```

Browser tests start their own built server on port 3002 with fixture data. A test-only preload answers for `api.example.invalid`, and production code never imports it.

- **Locally (macOS)** the browser tests run on WebKit (`npx playwright install webkit`). WebKit has a known set of failures that do not occur on Chromium (keyboard Tab focus, mocked `Set-Cookie`, notification-permission emulation). The current list is in [docs/PLAN.md](docs/PLAN.md#webkit-test-baseline).
- **CI** (`.github/workflows/checks.yml`) is kept small to save Actions minutes. Every push to a pull request (not a draft) and to `main` runs lint, formatting, types, unit coverage and the build. The Chromium browser suite (desktop project) runs once per pull request: when it opens ready for review, when a draft is marked ready, or when you add the `run-e2e` label (while the label stays on, every push runs it again). Docs- and Markdown-only changes run nothing. WebKit, the phone project, visual comparisons and performance run only when the workflow is started by hand.
- Neither is Safari/iOS device testing.

## Layout

| Path | Contents |
| --- | --- |
| `src/app` | Routes (pages and `/api/*` handlers) |
| `src/features/<area>` | Member features (auth, bookings, addresses, notifications, profile) |
| `src/components` | Shared layout and UI |
| `src/lib/api` | API contracts (Zod schemas) shared by browser and server |
| `src/lib/server` | Server-only code: session cookie, upstream calls, route allowlist |
| `src/styles/tokens.css` | Brand tokens from the mobile app |
| `tests/unit`, `tests/browser` | Vitest and Playwright suites |

Fonts are served locally through Fontsource. Keep their licences if you extract the assets.

## Documentation

- [AGENTS.md](AGENTS.md): rules for anyone working on this repo.
- [docs/PLAN.md](docs/PLAN.md): plan and progress register.
- [docs/QA-PLAN.md](docs/QA-PLAN.md): how the website is tested, and the release gate.
- [docs/FRONTEND-TEST-PLAN.md](docs/FRONTEND-TEST-PLAN.md): automated testing of every page state and interactive element.
- [docs/WEBSITE-DESIGN-REQUIREMENTS.md](docs/WEBSITE-DESIGN-REQUIREMENTS.md): the owner's layout and copy requirements.
- `src/lib/server/customer-routes.ts`: every backend endpoint the website calls, checked against the backend's Swagger snapshot by `tests/unit/contracts.test.ts` (refresh with `npm run contracts:update`).
- [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md): build, environment and release checklist.
- [docs/GOOGLE-MAPS-SETUP.md](docs/GOOGLE-MAPS-SETUP.md): browser Maps key setup.
- [docs/history/](docs/history/): notes from earlier work (September 2026). They describe website-only backend features that have since been removed; PLAN.md is current.
