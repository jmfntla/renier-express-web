# Renier Express website

Read `../PLANFORAGENTS.md` and `docs/IMPLEMENTATION-STATUS.md` before continuing.
This is a sibling project, not a subfolder of the existing app repository.

Before UI work, read `docs/WEBSITE-DESIGN-REQUIREMENTS.md`. It consolidates the owner's explicit placement, navigation, alignment and copy requirements; preserve these in subsequent changes.

- Use the existing Nest backend; do not create another identity/database/business service.
- Read the current status document for implemented routes and outstanding integration checks.
- MEMBER-FACING COPY: no decorative subtitles/eyebrows, preview/development announcements, filler slogans, or explanations about bringing an app to a browser. Write only useful task headings, instructions, statuses and errors. Customer screens address members, not the developer. Progress belongs in the plan, not the product.
- Implement server-side access guards and the allowlisted cookie adapter (P02) BEFORE connecting customer data. A client layout is not authorization.
- Do not use localStorage tokens, demo accounts/data, open proxies, or a fallback backend.
- Keep `RENIER_API_BASE_URL` server-only. Never copy backend/mobile environment files.
- Preserve the brand tokens; components and layouts live under `src/components`.
- Owner design direction: reuse mobile colors/fonts/brand only, never mobile placements. Use a website top navbar with Orders/Saved addresses links, top-right notification bell and account dropdown. Home shows real order activity/search, not large page-shortcut cards. Responsive navigation stays at the top.
- The notification bell opens a floating inbox over the current page; do not restore a dedicated notification page. Legacy notification URLs redirect to Home with the panel open. The logo goes to member Home, preserving sessions. Help must not have My account / Sign in shortcut buttons.
- Install feature dependencies when their package starts; do not add unused infrastructure.
- ALWAYS update the live progress register in `../PLANFORAGENTS.md` before starting work and before every handoff/final response. Use NOT STARTED / IN PROGRESS / MOSTLY DONE / DONE / BLOCKED, with completed work, remaining work and test evidence. Keep the local status document synchronized; it does not replace the master plan update. A starter route is not a completed feature.
- Build a real customer website connected to the shared backend, not a mobile simulator or fake-data demonstration.
- Run `npm run lint`, `npm run typecheck`, and `npm run build` for changes to this skeleton.
- Read `../renier-express/AGENTS.md` before any separately scoped backend changes.
