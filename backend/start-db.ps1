$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
if (Get-Command Get-CimInstance -ErrorAction SilentlyContinue) {
    if ((Get-CimInstance Win32_ComputerSystem).HypervisorPresent -eq $false) {
        throw 'Windows hypervisor is inactive. Finish Windows Update and check wsl --status before starting Docker.'
    }
}
function Invoke-DashboardCompose {
    docker compose --profile tools @args
    if ($LASTEXITCODE -ne 0) { throw 'Docker Compose failed. Check Docker Desktop and the messages above.' }
}
docker desktop start --timeout 120
if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop could not start. Check wsl --status.' }
Invoke-DashboardCompose up --build -d --wait --wait-timeout 120
$check = @'
BEGIN;
SELECT count(*) FROM student_groups;
SELECT count(*) FROM memberships;
SELECT count(*) FROM assignments;
SELECT count(*) FROM assignment_groups;
SELECT count(*) FROM confirmations;
INSERT INTO users (id,name,email,password_hash) OVERRIDING SYSTEM VALUE
VALUES (-1,'Connection test','connection-test@example.invalid','disabled');
SELECT id,name,email FROM users WHERE id=-1;
ROLLBACK;
'@
Invoke-DashboardCompose exec -T db psql -U dashboard -d dashboard -v ON_ERROR_STOP=1 -c $check
Invoke-DashboardCompose exec -T db psql -U dashboard -d dashboard -c '\dt'
if (Test-Path .env.professor) {
    Invoke-DashboardCompose run --rm --no-deps --env-from-file .env.professor api node src/professor.ts --ensure
}
Invoke-RestMethod -Uri 'http://127.0.0.1:5174/api/health' -TimeoutSec 15
Invoke-WebRequest -Uri 'http://127.0.0.1:8081/' -UseBasicParsing -TimeoutSec 15 | Select-Object StatusCode
Write-Host 'App http://127.0.0.1:5174/ | Adminer http://127.0.0.1:8081/ | PostgreSQL server db, user and database dashboard.'
