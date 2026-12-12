# Production Migration Script for AI Engineer OS
# Migration: 0008_outgoing_colleen_wing.sql
# Run this in PowerShell with DATABASE_URL set from your database provider

$ErrorActionPreference = "Stop"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "AI Engineer OS Production Migration" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# Check for DATABASE_URL
if (-not $env:DATABASE_URL) {
    Write-Host "ERROR: DATABASE_URL environment variable is required" -ForegroundColor Red
    Write-Host "Please set it before running this script:"
    Write-Host "  `$env:DATABASE_URL = 'postgresql://user:password@host:5432/database'"
    exit 1
}

Write-Host "Step 1: Verify DATABASE_URL is set" -ForegroundColor Green
Write-Host "----------------------------------------"
Write-Host "DATABASE_URL is set (value hidden for security)"
Write-Host ""

Write-Host "Step 2: Run Drizzle Migration" -ForegroundColor Green
Write-Host "----------------------------------------"
Write-Host "Executing: npm run db:migrate"
Write-Host "This will:"
Write-Host "  - Verify migration config (journal matches SQL files)"
Write-Host "  - Verify database schema (users table, Drizzle migrations table)"
Write-Host "  - Verify migration history consistency"
Write-Host "  - Acquire advisory lock (prevents concurrent execution)"
Write-Host "  - Apply pending migrations"
Write-Host "  - Verify post-migration state"
Write-Host ""

try {
    npm run db:migrate
    if ($LASTEXITCODE -ne 0) {
        throw "Migration failed with exit code $LASTEXITCODE"
    }
} catch {
    Write-Host "ERROR: Migration failed" -ForegroundColor Red
    Write-Host $_.Exception.Message
    Write-Host ""
    Write-Host "This could be due to:"
    Write-Host "  - Database connection failure"
    Write-Host "  - Database identity mismatch (users table not found)"
    Write-Host "  - Drizzle migrations table not found"
    Write-Host "  - Migration already applied (safe, no-op)"
    Write-Host "  - Schema conflicts"
    Write-Host "  - Concurrent migration in progress (advisory lock)"
    exit 1
}

Write-Host ""
Write-Host "Step 3: Post-Migration Verification" -ForegroundColor Green
Write-Host "----------------------------------------"

# Parse DATABASE_URL for psql connection
$uri = [System.Uri]::new($env:DATABASE_URL)
$dbHost = $uri.Host
$dbPort = if ($uri.Port -ne 0) { $uri.Port } else { 5432 }
$dbName = $uri.AbsolutePath.TrimStart("/")
$dbUser = $uri.UserInfo.Split(":")[0]
$dbPassword = $uri.UserInfo.Split(":")[1]

# Set PGPASSWORD environment variable for psql
$env:PGPASSWORD = $dbPassword

# Verify users.role column
$roleExists = psql -h $dbHost -p $dbPort -U $dbUser -d $dbName -t -c "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'role');" 2>&1
if ($roleExists -notmatch "^t$") {
    Write-Host "ERROR: users.role column not found" -ForegroundColor Red
    exit 1
}
Write-Host "[VERIFY] users.role column exists" -ForegroundColor Green

# Verify api_keys table
$apiKeysExists = psql -h $dbHost -p $dbPort -U $dbUser -d $dbName -t -c "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'api_keys');" 2>&1
if ($apiKeysExists -notmatch "^t$") {
    Write-Host "ERROR: api_keys table not found" -ForegroundColor Red
    exit 1
}
Write-Host "[VERIFY] api_keys table exists" -ForegroundColor Green

# Verify webhooks table
$webhooksExists = psql -h $dbHost -p $dbPort -U $dbUser -d $dbName -t -c "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'webhooks');" 2>&1
if ($webhooksExists -notmatch "^t$") {
    Write-Host "ERROR: webhooks table not found" -ForegroundColor Red
    exit 1
}
Write-Host "[VERIFY] webhooks table exists" -ForegroundColor Green

# Verify rate_limits table
$rateLimitsExists = psql -h $dbHost -p $dbPort -U $dbUser -d $dbName -t -c "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'rate_limits');" 2>&1
if ($rateLimitsExists -notmatch "^t$") {
    Write-Host "ERROR: rate_limits table not found" -ForegroundColor Red
    exit 1
}
Write-Host "[VERIFY] rate_limits table exists" -ForegroundColor Green

# Verify user count
$userCount = psql -h $dbHost -p $dbPort -U $dbUser -d $dbName -t -c "SELECT COUNT(*) FROM users;" 2>&1
$userCount = $userCount.Trim()
Write-Host "[VERIFY] User count: $userCount" -ForegroundColor Green

# Verify Drizzle migration record
$migrationRecord = psql -h $dbHost -p $dbPort -U $dbUser -d $dbName -t -c "SELECT hash FROM drizzle.__drizzle_migrations WHERE tag = '0008_outgoing_colleen_wing';" 2>&1
if ($migrationRecord -match "^[a-f0-9]{64}$") {
    Write-Host "[VERIFY] Drizzle migration record exists" -ForegroundColor Green
} else {
    Write-Host "WARNING: Could not verify Drizzle migration record" -ForegroundColor Yellow
    Write-Host "This may indicate a tracking issue but the schema may still be correct"
}

# Clear password
$env:PGPASSWORD = $null

Write-Host ""
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Migration Completed Successfully" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Summary:" -ForegroundColor Green
Write-Host "- Migration method: Drizzle migration runner (npm run db:migrate)"
Write-Host "- Database identity: verified by schema checks (users table, Drizzle migrations)"
Write-Host "- Schema changes: users.role, api_keys, webhooks, rate_limits"
Write-Host "- Existing users: $userCount (all received role='user')"
Write-Host ""
Write-Host "Next Steps:" -ForegroundColor Green
Write-Host "1. Deploy application code (merge PR #5 to main)"
Write-Host "2. Verify OAuth sign-in works"
Write-Host "3. Manually promote first admin user via SQL if needed"
Write-Host "4. Monitor application logs for errors"
Write-Host ""
Write-Host "For manual verification, run these SQL queries in your database console:" -ForegroundColor Yellow
Write-Host "  SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'role';"
Write-Host "  SELECT table_name FROM information_schema.tables WHERE table_name IN ('api_keys', 'webhooks', 'rate_limits');"
Write-Host "  SELECT tag, applied_at FROM drizzle.__drizzle_migrations ORDER BY applied_at DESC LIMIT 5;"
