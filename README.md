# Studyhall

[Live portal](https://studyhall-joineazy.vercel.app) · [Health check](https://studyhall-joineazy.vercel.app/api/health) · [Verification matrix](backend/PHASE6.md)

Studyhall is a group assignment portal for Joineazy Task 1. Students form groups, open OneDrive links and confirm their own submissions. Professors publish assignments and track progress by student and group. A confirmation is a declaration, not proof of file upload.

## Live demo accounts

[Sign in to Studyhall](https://studyhall-joineazy.vercel.app) with either account.

| Role | Email | Password |
| --- | --- | --- |
| Professor | `professor@studyhall.example` | `Teach!74Maple` |
| Student | `student@studyhall.example` | `Learn!62River` |

These public accounts share a separate demo workspace. Use sample data only. Other reviewers can see changes, so avoid personal information and private OneDrive links.

To try the full workflow, publish an assignment for Data Lab as the professor. Sign in as the student to confirm submission, then check Analytics as the professor. You can also [watch the walkthrough](https://studyhall-demo-manav.vercel.app).

## Run with Docker

From backend, copy .env.example to .env. Set POSTGRES_PASSWORD and JWT_SECRET to separate random values of at least 32 characters. Use Docker Compose v2 with Linux containers.

```sh
docker compose --profile tools up -d --build --wait
docker compose --profile tools ps
```

Visit http://127.0.0.1:5174 and register a student. Optional Adminer runs at http://127.0.0.1:8081 using PostgreSQL server db, database dashboard, user dashboard and POSTGRES_PASSWORD. The PostgreSQL port on the host is 5433. Stop with docker compose --profile tools stop. Preserve the named database volume.

To create a professor, put PROF_NAME, PROF_EMAIL and PROF_PASSWORD in a private backend/.env.professor file. Use an unused email and a strong password. From backend run:

```sh
docker compose run --rm --no-deps --env-from-file .env.professor api node src/professor.ts
```

Only student signup is public. Never commit or share the secrets files.

## Architecture

```mermaid
flowchart LR
  R[React + TypeScript + Tailwind] -->|same-origin /api| E[Express on Node 24]
  E -->|pg pool| DB[(PostgreSQL 17)]
  R -->|external link| O[OneDrive]
```

Docker serves the frontend through nginx and proxies API requests to Express. Production uses static Vite assets and a Vercel Node function for Express, with pooled Neon PostgreSQL. One origin keeps the HTTP-only cookie and API together. Production cookies require HTTPS. Passwords use Argon2id. JWTs expire after one hour and require an active database session. Each protected request reads the current role from PostgreSQL. Logout revokes the session.

```mermaid
erDiagram
  users ||--o{ auth_sessions : authenticates
  users ||--o| memberships : joins
  users ||--o| student_groups : owns
  student_groups ||--|{ memberships : includes
  users ||--o{ assignments : authors
  assignments ||--o{ assignment_groups : targets
  student_groups ||--o{ assignment_groups : receives
  users ||--o{ confirmations : records
  assignments ||--o{ confirmations : receives
```

See [domain schema](backend/db/001_init.sql) and [sessions](backend/db/002_sessions.sql). A student belongs to at most one group. Creation adds the owner atomically. A member is added directly by exact email or numeric student ID. Global work includes students without groups. Only authors edit their assignments. The audience locks on first confirmation. Late confirmations count toward completion. Group totals use current membership. See [report calculations](backend/PHASE5.md).

## HTTP API

All endpoints start with /api. Mutations require the configured Origin. Send JSON, include the session cookie after login, and use string IDs.

| Method and path | Input or result |
|---|---|
| GET /health | Database availability |
| POST /auth/register | name, email, password (8–128 characters) |
| POST /auth/login | email, password. Returns user and sets cookie |
| GET /auth/me, POST /auth/logout | Read or revoke the current session |
| POST /groups, GET /groups/me | Create by name or read the current roster |
| POST /groups/:id/members | Owner passes email or studentId |
| GET /groups | Professor group list and member counts |
| GET /assignments, GET /assignments/:id | Eligible assignments, restricted on the server |
| POST /assignments, PATCH /assignments/:id | title, description, dueAt (ISO date with offset), oneDriveUrl (HTTPS), audience (all or groups), groupIds (string array) |
| PUT /assignments/:id/confirmation | Student sends {"confirmed":true}. Replays retain the first timestamp |
| GET /reports/me | Individual and group progress |
| GET /reports?assignmentId=… | Professor totals and student rows, optionally limited to one assignment |

## Development and verification

Use Node 24. Run npm ci in both folders. Local development uses a separate PostgreSQL dashboard database on 127.0.0.1:5432, role dashboard and the backend/.env password. Apply both SQL files in order. Run npm start in backend and npm run dev in frontend. Open http://localhost:5173.

Run npm run typecheck and npm test in backend. Run npm run build and npm test in frontend. The tests use disposable databases on port 5432 and require CREATEDB for the local role. Browser tests use Microsoft Edge via Playwright.

## Vercel release

Build frontend first. From backend run node prepare-release.mjs. It stages static assets, the bundled Express handler and runtime dependency metadata under .local/release. Link that directory to the target Vercel project. Configure DATABASE_URL from Neon and an independent JWT_SECRET as production environment variables. APP_ORIGIN can override the default Vercel production domain.

For a fresh Neon database only, supply DATABASE_URL_UNPOOLED privately and run node init-cloud.mjs from backend. The script refuses a nonempty public schema and creates synthetic accounts with credentials in .env.cloud-demo. Never expose this file. Deploy from the staged release directory with vercel deploy --prod. Git pushes do not deploy automatically.

