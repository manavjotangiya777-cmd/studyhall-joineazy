# Joineazy Task 1 verification

The backend suite passed 20 reported tests including parent suites. The Edge test exercised a mobile student and desktop professor, switched screen sizes and checked for overflow. The production journey used separate browser sessions and temporary synthetic records. Those records were removed after testing.

| Brief requirement | Verification | Result |
|---|---|---|
| Student signup and login | New student, wrong credentials, duplicate address, show/hide password, redirects, refresh, retry after failed dashboard request, logout | Pass |
| JWT and role boundaries | Tampered, expired and revoked tokens, cross-origin requests, restricted reports and unauthorized edits | Pass |
| Student groups | Owner creation, email and numeric ID addition, unknown and duplicate accounts, non-owner, simultaneous joins, refresh | Pass |
| View assignments | Global, ungrouped and selected-group cases, direct access denial and refresh | Pass |
| OneDrive | The existing production link opened Microsoft OneDrive and displayed a sign-in prompt in an unauthenticated browser. Both roles also opened a controlled test destination. Opening the link did not confirm submission | Navigation passed. Upload permissions and file contents unverified |
| Two-step confirmation | Cancel, confirm, reload, late confirmation, concurrent requests and original timestamp | Pass |
| Visual progress | Two members at 0/2, 1/2 and 2/2. Personal and team progress checked separately | Pass |
| Professor assignments | Create, edit, close, cancel, invalid URL, missing targets, multiple groups, all students, local time and audience lock | Pass |
| Professor reports | Student, group, assignment and status filters, search, empty result, pending, overdue, late and confirmed states | Pass |
| Docker and hosting | Local Compose stack, Vercel static frontend, live Express function and Neon PostgreSQL | Pass |

The live test in frontend/tests/live.mjs exercises both demo logins, student registration, group creation, membership by ID, professor targeting and editing, student confirmations, report filtering and logout. It requires LIVE_URL, isolated demo credentials and the matching Neon connection. Use a dedicated QA environment for routine reruns.

Scope excludes verification of OneDrive file contents, real email delivery, load testing and the hiring submission itself. The demo video and final submission PDF remain separate deliverables.

## Production regression check

The live browser run covered both role dashboards, Back and Forward navigation, reloads, sign-in and sign-out, password visibility, new student signup, a private group, owner actions, duplicate prevention, assignment editing and targeting, external navigation, cancel and confirm, a two-member team, status and group filters, search and mobile layout. Temporary accounts and their test records were removed. Publishing global work, late deadlines and forced API failures were tested in an isolated database to avoid affecting actual users. Existing assignments and submissions were left unchanged.
