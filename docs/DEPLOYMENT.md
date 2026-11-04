# Deployment

The website is a Next.js server (standalone output) that talks to the `renier-express` API. It is deployed as its own service, for example on Railway with the standard Node build (no Docker).

## Build and start

Use Node 24.

```bash
npm ci
npm run build
npm start
```

`npm start` runs the generated standalone server on `PORT` (default 3001). On Railway, the build command is `npm run build` and the start command is `npm start`; Railway supplies `PORT`.

Health checks:

- `/api/live`: the process is up (use this as the platform health check).
- `/api/health`: the backend API is reachable from the website server.

## Environment

| Variable | Required | Notes |
| --- | --- | --- |
| `RENIER_API_BASE_URL` | Yes | HTTPS origin of the backend, for example `https://renier-api-staging.up.railway.app`. Server-only. Also read at runtime for the `/download` page (version and size) and the `/download/android` rewrite in `src/proxy.ts`. |
| `WEB_ORIGIN` | Yes | The exact public origin of the website. Must be HTTPS except `http://localhost`. Used for origin checks on writes. |
| `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` | For map selection | A browser key restricted to this website's origin, with Maps JavaScript, Places (New) and Geocoding. See [GOOGLE-MAPS-SETUP.md](GOOGLE-MAPS-SETUP.md). Build-time value. |
| `NEXT_PUBLIC_GOOGLE_MAPS_MAP_ID` | No | Enables advanced map pins. Build-time value. |
| `RENIER_API_INTRADAY_V1` | No | `true` offers same-day pickup. Keep `false` until the staging check in PLAN.md Phase 5 passes. |
| `RENIER_API_PUSH_V1` | No | Keep `false`: the backend cannot remove a browser's push token at sign-out. |
| `NEXT_PUBLIC_FIREBASE_*` | Only with push | Public Firebase web configuration. Not needed while push is off. |

Never put database credentials, `JWT_SECRET` or other backend secrets in the website's environment. `npm start` validates the configuration and refuses to start with missing or unsafe values.

## Adding or changing a domain

The website refuses every write whose browser origin is not `WEB_ORIGIN`. If members use a domain that `WEB_ORIGIN` does not name, the pages still load, but sign-in, registration, password reset and every booking or profile change fail with "Reload this page and try again.".

When you add a custom domain in Railway, or change the domain members use:

1. Set `WEB_ORIGIN` to that domain, for example `https://renierexpress.jmtf.dev`, and let Railway redeploy.
2. Add the domain to the Maps browser key's allowed referrers ([GOOGLE-MAPS-SETUP.md](GOOGLE-MAPS-SETUP.md)).
3. Run this check against the new domain. The empty body fails validation on the website server, so nothing reaches the backend and no account is used:

   ```bash
   curl -sS -i -X POST https://renierexpress.jmtf.dev/api/auth/login -H 'Origin: https://renierexpress.jmtf.dev' -H 'x-renier-request: 1' -H 'Content-Type: application/json' -H 'Sec-Fetch-Site: same-origin' --data '{}'
   ```

   A correct setup returns `400` with `"code":"VALIDATION"`. A `403` with `"code":"ORIGIN"` means `WEB_ORIGIN` still names another domain.

Each refused write writes one line to the service log, for example `[mutation-guard] rejected write reason=origin-mismatch method=POST origin="https://renierexpress.jmtf.dev" expected="https://old.example"`. The reason is `origin-mismatch`, `missing-request-header` or `cross-site-fetch`. Many `origin-mismatch` lines with your own domain as `origin` mean `WEB_ORIGIN` is wrong.

## Before a public release

Track these in [PLAN.md](PLAN.md):

- Phase 5 and Phase 7 staging checks with designated test accounts.
- An HTTPS domain for `WEB_ORIGIN`, and a Maps key restricted to it.
- Working support contact details (the app's are placeholders; see PLAN.md findings).

## Rollback

Redeploy the previous website build. The website stores no data of its own, so rolling back does not affect accounts or orders.
