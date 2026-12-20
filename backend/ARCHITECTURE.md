# Joineazy Task 1 — Student dashboard design

Original design notes. See the root README for the implemented API and deployment.

## System boundaries

```mermaid
flowchart LR
  R[React + Tailwind in browser] -->|HTTPS /api| E[Express on Node.js]
  E -->|Parameterized queries via pg| P[(PostgreSQL)]
  R -->|Open external upload link| O[OneDrive]
```

Use one Express service. Split auth, groups, assignments and reporting into modules with routes, validation, service logic and SQL queries. Keep transactions in services. One shared eligibility query feeds assignment lists, confirmation checks and reports so their counts agree. No file storage or Microsoft credentials are needed. A confirmation is a student declaration. It cannot prove an upload.

## Data relationships

```mermaid
erDiagram
  users ||--o| memberships : joins
  users ||--o| student_groups : owns
  student_groups ||--|{ memberships : contains
  users ||--o{ assignments : authors
  assignments ||--o{ assignment_groups : targets
  student_groups ||--o{ assignment_groups : receives
  assignments ||--o{ confirmations : has
  users ||--o{ confirmations : records
```

See [initial SQL](db/001_init.sql). Design assumptions to review during the demo follow.

- One group per student. Create the owner membership in the same transaction. Owners directly add registered students by email or account ID. Reject duplicate membership with HTTP 409. No group transfers in the first version.
- Global assignments include ungrouped students. Targeted assignments require at least one group. Save targets and assignment together. Freeze audience after the first confirmation to preserve reporting history. Lock the assignment row during edits and confirmations.
- Each student confirms independently. A group completes an assignment when every current member confirms. New members change the denominator. Show confirmed members / eligible members per assignment and completed assignments / eligible assignments per group. Show “No assignments” for zero eligible work.
- Store timestamps with time zone. Display local dates and flag late confirmations without blocking them. A repeated confirmation returns the original timestamp.

## Proposed API under /api

| Method and path | Access and behavior |
|---|---|
| POST /auth/register | Public, always create student, hash password with Argon2id |
| POST /auth/login | Public, rate limited, issue short-lived JWT |
| GET /auth/me, POST /auth/logout | Read session or clear cookie |
| POST /groups, GET /groups/me | Student creates group or reads own roster and progress |
| POST /groups/:id/members | Owner supplies email or student ID |
| GET /assignments | Student sees eligible work only. Professor sees posted work |
| GET /groups | Professor selects targets |
| POST /assignments, PATCH /assignments/:id | Professor creates work or edits own work |
| PUT /assignments/:id/confirmation | Eligible student only, use authenticated ID |
| GET /reports?assignmentId=… | Professor sees counts and group and student breakdowns |

Provision professors through a private seed command. Verify JWT signature, expiry and subject, and load the database role on protected requests. Use HttpOnly, SameSite cookies with Secure in production and check Origin on writes. Validate OneDrive HTTPS hosts including approved institutional SharePoint domains. Reject unauthorized identifiers even when a client bypasses the UI.

## Local database

From backend, copy .env.example to .env and set independent random secrets. Run docker compose up -d --wait then docker compose exec db psql -U dashboard -d dashboard -c "\dt". Expect seven tables after API startup. Initialization runs only on first volume creation. Use additional migrations for later changes.

## Delivery and tests

1. Bring up PostgreSQL and test constraints, rollback on group creation failure and simultaneous duplicate joins.
2. Implement authentication and role guards. Test forged role input, expired tokens and cross-group access.
3. Build group and assignment screens. Test global and targeted visibility, including direct confirmation attempts from excluded students.
4. Test retrying confirmations, late work and a two-member group going from 0/2 to 1/2 to 2/2. Verify matching professor totals.
5. Deploy frontend to Vercel with a same-origin Express function and managed PostgreSQL. Keep credentials server-side. Smoke-test both roles on mobile and desktop.
6. Complete repository README, setup, API examples and demo video. Submit FullName-Task1.pdf with repository, video and live links by 22 December 2026 at 10 PM. Brief gives no time zone.

