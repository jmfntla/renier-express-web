# Website production release package

This package builds the independent website into a self-contained production artifact, with a Linux container variant. The standalone Windows/x64 artifact has passed all acceptance checks; the Linux container check is pending Docker/WSL recovery. It does not deploy the shared API, run migrations or enable pending features. Public launch still requires the acceptance gates in DEPLOYMENT.md.

## Build

From the website directory, run `npm run release:build`. Docker must be running. Dockerfile uses a digest-pinned Node 24 Debian image, npm ci and the repository lockfile, then Next standalone output. The final stage contains only the traced server dependencies, static assets, public assets, public configuration and startup scripts. It runs as the unprivileged node user.

The .dockerignore is an allowlist: environment files, git history, test fixtures, reports and the backend repository are not build inputs. No private credentials are build arguments. Do not add environment files to this allowlist. The initial Linux clean build found missing platform lockfile entries; the lockfile was repaired using the pinned runtime.

Public Maps/Firebase values must be supplied with Docker --build-arg using the NEXT_PUBLIC_* names in .env.example. They are public and fixed in the image. Changing them requires rebuilding. The worker and server use the same recorded public build values; runtime public overrides do not change the bundle. Never supply database, JWT, object-storage or Firebase private keys.

## Start

Supply RENIER_API_BASE_URL and WEB_ORIGIN at runtime through the hosting provider's environment settings. The API must be an HTTPS origin; public WEB_ORIGIN must use HTTPS. Local browser previews may use http://localhost or http://127.0.0.1. PORT defaults to 3000 and accepts the provider's assigned port. Query, same-day and push flags default false and accept only the exact values true/false. Startup fails before serving on missing/invalid origins, port, flags or enabled push without a complete public build configuration.

Local example (single line):

```powershell
docker run --rm --name renier-web-preview --read-only --tmpfs /tmp --cap-drop=ALL --security-opt no-new-privileges -p 127.0.0.1:3001:3000 -e WEB_ORIGIN=http://localhost:3001 -e RENIER_API_BASE_URL=https://renier-api-staging.up.railway.app renier-web:release-local
```

Use an available host port; do not replace an existing preview without stopping its known process first. This command connects to the shared API; use it for an authorized preview, not synthetic mutation tests. Put TLS at the selected hosting ingress and set WEB_ORIGIN to the exact public origin. Preserve request bodies and cookies, private/no-store responses, CSP and sufficient upload limits/timeouts. Trusted ingress throttling is still a public-release blocker.

## Health and shutdown

/api/live reports only process liveness, never customer/configuration data, and makes no upstream call. The Docker health check uses it so an upstream incident does not cause restart loops. /api/health is readiness: it checks the configured API with a bounded timeout and returns sanitized 503 on failure. Configure provider traffic readiness separately if supported. Neither probe performs writes.

Node is the container's main process, so termination reaches the Next server. Stop with a graceful timeout, retain the previous image and runtime configuration, and route new traffic only after readiness checks. Deploy by immutable image digest. Roll back the website by restoring the previous digest/configuration; do not reverse shared database migrations. Browser public configuration changes require the matching prior image. For multiple replicas, deploy the same artifact and verify session/ingress behavior before scaling.

## Acceptance commands

```powershell
node --test scripts/runtime-config.check.mjs
npm run release:build
npm run release:smoke
$env:TEST_CONTAINER='true'
$env:PLAYWRIGHT_CHANNEL='chrome'
npm run test:e2e
```

The smoke runner starts an isolated container on a random loopback port with an invalid fixture API. It checks the rendered login and all referenced static assets, push worker, anonymous member redirect, security/cache headers, independent liveness and failed readiness, non-root execution, absence of environment/test files, read-only filesystem operation and graceful shutdown. It then verifies invalid configuration exits instead of serving. It removes only its own named container.

The full browser runner binds port 3002 and mounts the existing test-only upstream fixture read-only outside the image. It never embeds fixture code in the released image and never points at shared data. Clear TEST_CONTAINER to run the current source build's standalone server with its copied static/public assets; TEST_STANDALONE selects the packaged artifact. Installed Chrome is used locally; CI installs Chromium.

The release-artifact CI job builds, smoke-tests and runs the full browser suite without publishing an image, deploying or using secrets. Hosted execution remains pending until this independent repository is published.

## Evidence

See IMPLEMENTATION-STATUS.md and the master plan for actual completion results. Public hosting, shared backend rollout, Firebase/Maps/storage and real-device/cross-client acceptance are separate from artifact acceptance.

Implementation references: [Next standalone output](https://nextjs.org/docs/app/api-reference/config/next-config-js/output) and [Docker multi-stage builds](https://docs.docker.com/build/building/multi-stage/).

## Verified standalone release

The local standalone release contains 1,516 runtime files and passed all 168 desktop/mobile browser tests, 160 unit tests, lint, typecheck, production build, ten startup-validator checks, manifest integrity verification and standalone startup smoke. A later source-runtime alignment also passes lint/typecheck/build, direct `npm start -- --port 3101` Login smoke, 175 unit checks and the full 186-case fixture browser run through generated standalone output (two opt-in Maps-live checks skipped). It was tested without importing application files from the source tree. The fixture used by browser tests is injected externally and is absent from the artifact.

Build and package on the target OS/architecture with `npm ci`, `npm run build`, `npm run release:package`, `npm run release:verify` and `npm run release:smoke:standalone`. Each packaging run creates a new timestamped folder and leaves older releases intact. `releases/latest.txt` identifies the result. The manifest records build ID, platform, architecture, Node version and SHA-256 for every payload file. Verification rejects changed, missing, extra and symlinked payloads. The manifest detects corruption relative to a trusted manifest; it is not a digital signature.

Start the packaged app with `node scripts/container-entry.mjs` from its release folder after setting the required environment. It uses the same validated entrypoint as the image. Run the full browser suite against this artifact using TEST_STANDALONE=true; use TEST_CONTAINER=true only for the container variant. These flags belong exclusively to the test runner.

The Windows artifact must be deployed to Windows/x64 with a compatible Node runtime. Build a Linux artifact on Linux; do not copy Windows native dependencies into a Linux host. Current Linux verification is incomplete: Docker stalled after npm ci, its basic Node probe stopped responding, restart timed out, and Windows denied restarting WSLService. No Docker volumes or database files were removed. Docker Desktop requires local administrator recovery before completing release:build/release:smoke and container browser checks.
