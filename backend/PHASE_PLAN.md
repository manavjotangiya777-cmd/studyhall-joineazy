# Joineazy Task 1 — implementation plan

The brief sets a deadline of Tuesday 22 December 2026 at 10 PM without specifying a time zone. Aim to finish the submission package by 8 PM local time and confirm the deadline zone with the company if needed.

## Architecture

```mermaid
flowchart LR
    S[Student views] --> UI[React + Tailwind]
    P[Professor views] --> UI
    UI -->|HTTPS /api| API[Express routes]
    API --> Guard[JWT, roles and input checks]
    Guard --> Services[Auth, groups, assignments, confirmations and reports]
    Services -->|pg pool and parameterized SQL| DB[(PostgreSQL)]
    UI -->|Open submission link| OD[OneDrive]
```

Use one Node service. Keep React routes, forms and shared components in frontend. Keep API routes, access checks, business rules, SQL, migrations and tests in backend. Use one eligibility query for listing, confirmation and analytics. Only the backend holds database credentials. OneDrive handles uploads. The platform records declarations without verifying external files.

See the [screen plan](../frontend/ARCHITECTURE.md), [API and relationships](ARCHITECTURE.md) and [SQL schema](db/001_init.sql).

## Phase 0 — Baseline and delivery risks

Local PostgreSQL 17, Adminer and six tables were verified previously. Docker on this Windows laptop remains unresolved. Local and Compose databases have separate storage. Run only one setup at a time on ports 5432 and 8080.

- Keep the local setup for development. Provide a Dockerfile for Express and extend Compose with the API. Test a clean Compose startup on a Docker-capable Linux runner if local WSL remains blocked.
- Start Git history with separate frontend and backend folders. Exclude secrets, local binaries, database files and generated builds. Document each phase in a focused commit.
- **Pass when** the API health check can query PostgreSQL locally. Track Docker separately until a fresh environment can initialize the schema and pass the same check.

## Phase 1 — Authentication and first deployment

- Scaffold React, Vite, TypeScript, semantic HTML and Tailwind. Add Express, validation, error handling and a PostgreSQL pool. Build registration, login, logout and role-based navigation.
- Hash passwords. Issue expiring JWTs in HttpOnly cookies. Check request origin on writes and enforce permissions on the server. Create professors with a private seed command.
- Test the deployment path early with Vercel serving the frontend, a same-origin API proxy, a hosted Express container and managed PostgreSQL. Keep production credentials separate.
- **Pass when** a student can register and log in, a professor can log in, refresh retains the session, and anonymous or student calls to professor routes return 401 or 403. Public signup cannot grant professor access.

## Phase 2 — Groups

- Create a group and add its owner in one transaction. Show the roster and let the owner add registered students by email or ID. Handle unknown users, duplicates and concurrent joins.
- **Pass when** both members see the same roster, an outsider cannot edit it, and a failed creation leaves no orphan group.

## Phase 3 — Assignments

- Build professor list, create and edit screens with title, description, due date and OneDrive URL. Support all students or one or more selected groups. Save assignments and targets atomically.
- Display eligible work to students, including global work for ungrouped students. Protect detail pages and links with the same checks. Store timestamps with time zone and render local time.
- **Pass when** a global assignment reaches every student, a targeted assignment reaches only selected groups, edits appear correctly and direct requests by excluded users fail.

## Phase 4 — Submission confirmation

- Open OneDrive in a new tab. “Yes, I have submitted” opens a confirmation dialog. Only the second confirmation writes a row using the authenticated student ID and server timestamp.
- **Pass when** opening the link or cancelling creates no record, retries return the original timestamp, and an excluded student cannot confirm.

## Phase 5 — Progress and reports

- Display student progress bars with counts and professor totals with assignment, group and individual breakdowns. Include pending students through a left join. Show ungrouped students separately.
- **Pass when** two members take a targeted assignment from 0/2 to 1/2 to 2/2. Refresh both dashboards after each step. Verify an excluded student never enters the denominator. Show an empty state for zero eligible assignments.

## Phase 6 — Release checks

- Test phone and desktop layouts, keyboard navigation, expired sessions, invalid data, slow requests and API errors. Run integration tests against a separate PostgreSQL database.
- Verify Docker startup, migrations, persistence after container restart and frontend production build. Repeat both roles on the live URL with synthetic data.
- **Pass when** a clean checkout follows the README successfully and the deployed demo completes phases 1–5. Record any unresolved Docker issue explicitly.

## Phase 7 — Interview and submission

- Finish README with overview, setup, environment variable names, endpoints, ER diagram, architecture, trade-offs and deployment decisions.
- Record a demo covering group creation, professor targeting, external upload link, two-step confirmation and analytics. Explain why eligibility checks and the unique confirmation key matter.
- Prepare FullName-Task1.pdf with GitHub, video and live platform links. Test all links in a signed-out browser. The brief lists the [submission form](https://forms.gle/Lo4S9AgqmCXJrME28). Submission remains a separate action.

## Proposed defaults where the brief is silent

- One group per student, direct addition by the creator, no email delivery or transfers in the first release.
- Each student confirms individually. A group completes an assignment when all current members confirm. Group progress is completed eligible assignments divided by eligible assignments. New members can change historical percentages.
- Keep late confirmations visible and flagged. Lock audience changes after the first confirmation to keep reports consistent.

## Suggested schedule

20 Dec — phases 0–1 and deployment checks. 21 Dec — phases 2–5 and end-to-end demo rehearsal. 22 Dec — phases 6–7, fixes and submission buffer. If time is tight, use summary counts instead of charts and prioritize the complete two-role workflow.
