# Cross-client acceptance worksheet

Copy this worksheet into the dated run record. Obtain approval for the named write run before changing staging data. Account aliases are enough; keep credentials and sensitive contact details out of this file. Fixture passes do not fill these rows.

- Run ID and staging environment:
- Website commit / `renier-express` commit:
- Website browser/device/version:
- Member app / rider app / admin app versions:
- Owner/operator and actual test time (Asia/Manila):
- Approved mutations and run-labelled records:
- Evidence location (redacted):
- Cleanup manifest location and final result:

| Cases | Actual observation required | Verdict | Evidence / defect |
| --- | --- | --- | --- |
| WEB-ORD-05, WEB-ACC-06 | Same account, reference/status/dates, complete All paging, Home groups and exact total/recent-status counts agree. | SKIP | |
| WEB-AUTH-08, WEB-ACC-04/07 | Pending/unconfirmed UI; admin approves designated account; Check status updates; confirmation and onboarding remembered in app. | SKIP | |
| WEB-ACC-02, WEB-AUTH-07 | Email-change request/wrong code/cancel/optional confirm; reset emailed code and final sign-in; restore agreed account state. | SKIP | |
| WEB-ACC-03, WEB-RES-04 | Website password change logs app/other browser sessions out; final password verified privately. | SKIP | |
| WEB-ACC-05 | QA avatar preview/cancel/save/refresh is correct in app and website. | SKIP | |
| WEB-BOOK-01/04/08/09 | Website scheduled parcel/COD booking and saved confirmation addresses agree in member/admin apps. | SKIP | |
| WEB-DET-06 | Allowed reschedule stores confirmed delivery date/pickup effect; app/admin agree. | SKIP | |
| WEB-DET-01/02/03/04, WEB-NOTIF-03 | Admin/rider progression appears within one minute; rider/location age/ETA/proof/payment correct, tracking hidden after closure. | SKIP | |
| WEB-DET-07 | Rate delivered QA order exactly once on website; saved rating appears in app. | SKIP | |
| WEB-ADDR-01, WEB-NOTIF-04 | Create/edit/delete labelled addresses in both directions; one preference channel syncs and is restored. | SKIP | |
| WEB-NOTIF-02 | Read/delete run-generated notices and unread dot agree; any bulk action explicitly approved separately. | SKIP | |
| WEB-DET-05 | Cancel a separate run-created order only in an allowed status; all clients show cancelled. | SKIP | |
| WEB-SAME-02 | No nearby rider refusal retains draft and scheduled choice; no duplicate order. | SKIP | |
| WEB-SAME-03 | Nearby available rider receives and accepts labelled same-day request within actual deadline. | SKIP | |
| WEB-SAME-04 | Separate decline/expiry moves pickup to tomorrow with correct server-confirmed dates in every client. | SKIP | |
| WEB-BOOK-07 | Actual restricted Maps key: search, click, location permissions, coverage and phone usability. | SKIP | |
| WEB-SEC-04/06/09 | HTTPS cookie flags/storage, two-account ownership, server-only settings absent from browser assets. | SKIP | |
| WEB-A11Y-02/03/04/05 | Human keyboard/VoiceOver/actual zoom/reduced motion/color review on recorded devices. | SKIP | |
| WEB-BRW-01/02, WEB-PERF-02 | Actual desktop browser/device matrix and slow-connection behavior. | SKIP | |
| WEB-CONT-02 | Owner supplies and verifies working contacts before publication. | SKIP | |

For each FAIL, record expected/actual behavior, reproducible steps, S1–S4 severity, environment and redacted evidence. Website defects belong in the website repository; backend/mobile defects require separate work in `renier-express`. Reconcile every created record and sensitive account change before ending the run. List remaining booking history/notifications explicitly.

Owner sign-off: **PENDING**. Name/date and accepted defect rationale must be supplied by the owner after the release gate is satisfied.
