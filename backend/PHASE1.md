# Studyhall local authentication

Use Node 24 and PostgreSQL 17. Run npm ci in each folder after checkout. In backend copy .env.example to .env and set a database password and a random JWT_SECRET of at least 32 characters. Do not commit .env.

On this laptop use ./start-local.ps1 in backend if PostgreSQL is stopped. Its portable binaries live in the ignored .local folder. A custom DATABASE_URL requires a database initialized with db/001_init.sql. The API applies db/002_sessions.sql on startup.

## Docker on this laptop

Use Docker Desktop with WSL 2. From backend run docker compose --profile tools up -d --wait to start the stack. Use ./start-db.ps1 to rebuild and check it. That script also provisions the demo professor if .env.professor exists. Never distribute credentials or database backups.

Open http://127.0.0.1:5174 for the app and http://127.0.0.1:8081 for Adminer (PostgreSQL server db, username and database dashboard). The database is forwarded to 127.0.0.1 port 5433. Stop with docker compose --profile tools stop. Avoid down -v because it removes database storage.

The local Windows database was copied once into backend_dashboard_data inside E:\DockerWSL\disk\docker_data.vhdx. The original database on port 5432 and the migration backup under backend/.local are independent snapshots. New Docker changes do not sync back to those copies. Keep the Compose project name and volume unchanged.

Run npm start in backend and npm run dev in frontend in separate terminals. Open http://localhost:5173. Use this exact origin for browser requests. The development proxy forwards /api to 127.0.0.1 on port 4000. For deployment configure APP_ORIGIN, NODE_ENV=production, TLS and a same-origin /api proxy.

## Create a professor

In PowerShell 7 inside backend use a new account email. The command refuses to promote an existing account.

```powershell
$env:PROF_NAME = Read-Host 'Professor name'
$env:PROF_EMAIL = Read-Host 'Professor email'
$env:PROF_PASSWORD = Read-Host 'Password (8 to 128 characters)' -MaskInput
try { npm.cmd run professor } finally {
  Remove-Item Env:PROF_PASSWORD, Env:PROF_NAME, Env:PROF_EMAIL
}
```

## Endpoints

- GET /api/health checks database connectivity.
- POST /api/auth/register accepts name, email and password. Only students may register. The UI then signs in.
- POST /api/auth/login accepts email and password. A one-hour JWT is stored in an HttpOnly SameSite=Lax cookie. Login and signup are rate limited.
- GET /api/auth/me returns the current account. GET /api/student/dashboard and GET /api/professor/dashboard check the current database role.
- POST /api/auth/logout revokes the current session and clears the cookie.

## Verification

Run npm run typecheck and npm test in backend. In frontend run npm run build before npm test. Browser tests use installed Microsoft Edge. Both suites require the local dashboard PostgreSQL role to create and drop temporary test databases. They use the local password from backend/.env, ignoring DATABASE_URL.

In Adminer select PostgreSQL, server 127.0.0.1, database and user dashboard. Use POSTGRES_PASSWORD from backend/.env. Check registration with SELECT id, name, email, role FROM users ORDER BY id DESC. The auth_sessions table records sessions separately from the six domain tables.
