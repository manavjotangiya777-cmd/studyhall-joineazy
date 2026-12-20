$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$root = Join-Path $PSScriptRoot '.local'
$bin = "$root\pgsql\bin"
$data = "$root\data"
$env:PGPASSWORD = ((Get-Content .env | Where-Object { $_ -match '^POSTGRES_PASSWORD=' }) -split '=',2)[1]
if (!$env:PGPASSWORD) { throw 'Missing POSTGRES_PASSWORD' }
function Invoke-LocalSql {
    & "$bin\psql.exe" -X -w -h 127.0.0.1 -U dashboard -v ON_ERROR_STOP=1 @args
    if ($LASTEXITCODE) { throw 'SQL failed' }
}
try {
    if (!(Test-Path "$data\PG_VERSION")) {
        try {
            Set-Content "$root\init.pw" $env:PGPASSWORD -Encoding ascii
            & "$bin\initdb.exe" -D $data -U dashboard -A scram-sha-256 -E UTF8 --locale=C "--pwfile=$root\init.pw"
            if ($LASTEXITCODE) { throw 'initdb failed' }
        } finally { Remove-Item -LiteralPath "$root\init.pw" -ErrorAction SilentlyContinue }
    }
    & "$bin\pg_ctl.exe" status -D $data | Out-Null
    if ($LASTEXITCODE) {
        & "$bin\pg_ctl.exe" start -D $data -l "$root\postgres.log" -o '-h 127.0.0.1 -p 5432' -w
        if ($LASTEXITCODE) { throw 'Check .local/postgres.log' }
    }
    if (!(Invoke-LocalSql -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname='dashboard'")) {
        Invoke-LocalSql -d postgres -c 'CREATE DATABASE dashboard'
    }
    if (!(Invoke-LocalSql -d dashboard -Atc "SELECT to_regclass('public.users')")) {
        Invoke-LocalSql -d dashboard -f db/001_init.sql
    }
    Invoke-LocalSql -d dashboard -c '\dt'
} finally { Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue }
if ((Test-Path "$root\web\index.php") -and !(Get-NetTCPConnection -LocalPort 8080 -State Listen -ErrorAction SilentlyContinue)) {
    Start-Process "$root\php\php.exe" -WorkingDirectory $root -ArgumentList '-n -d extension_dir=php/ext -d extension=pgsql -d extension=mbstring -d session.save_path=. -S 127.0.0.1:8080 -t web' -WindowStyle Hidden -RedirectStandardError "$root\php.log"
}
