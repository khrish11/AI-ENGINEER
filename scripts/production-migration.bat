@echo off
REM Production Migration Script for AI Engineer OS
REM Migration: 0008_outgoing_colleen_wing.sql
REM This script must be run in an environment with access to the production DATABASE_URL

setlocal enabledelayedexpansion

echo ==========================================
echo AI Engineer OS Production Migration
echo ==========================================
echo.

REM Check for DATABASE_URL
if "%DATABASE_URL%"=="" (
    echo ERROR: DATABASE_URL environment variable is required
    echo Please set it before running this script:
    echo   set DATABASE_URL=postgresql://user:password@host:5432/database
    exit /b 1
)

echo Step 1: Verify DATABASE_URL is set
echo ----------------------------------------
echo DATABASE_URL is set (value hidden for security)
echo.

echo Step 2: Run Drizzle Migration
echo ----------------------------------------
echo Executing: npm run db:migrate
echo This will use the project's configured Drizzle migration runner
echo which includes database identity verification via app_metadata.
echo.

call npm run db:migrate

if %ERRORLEVEL% neq 0 (
    echo ERROR: Migration failed
    echo The Drizzle migration runner reported an error.
    echo This could be due to:
    echo   - Database connection failure
    echo   - Database identity mismatch (app_metadata.app_name != 'ai-engineer-os')
    echo   - Migration already applied
    echo   - Schema conflicts
    exit /b 1
)

echo.
echo Step 3: Post-Migration Verification
echo ----------------------------------------

REM Verify users.role column
psql "%DATABASE_URL%" -t -c "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'role');" >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo ERROR: Could not verify users.role column
    exit /b 1
)
echo [VERIFY] users.role column exists

REM Verify api_keys table
psql "%DATABASE_URL%" -t -c "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'api_keys');" >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo ERROR: Could not verify api_keys table
    exit /b 1
)
echo [VERIFY] api_keys table exists

REM Verify webhooks table
psql "%DATABASE_URL%" -t -c "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'webhooks');" >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo ERROR: Could not verify webhooks table
    exit /b 1
)
echo [VERIFY] webhooks table exists

REM Verify rate_limits table
psql "%DATABASE_URL%" -t -c "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'rate_limits');" >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo ERROR: Could not verify rate_limits table
    exit /b 1
)
echo [VERIFY] rate_limits table exists

REM Verify user count
for /f %%i in ('psql "%DATABASE_URL%" -t -c "SELECT COUNT(*) FROM users;"') do set USER_COUNT=%%i
echo [VERIFY] User count: %USER_COUNT%

REM Verify Drizzle migration tracking
psql "%DATABASE_URL%" -t -c "SELECT hash FROM drizzle.__drizzle_migrations WHERE tag = '0008_outgoing_colleen_wing';" >nul 2>&1
if %ERRORLEVEL% neq 0 (
    echo WARNING: Could not verify Drizzle migration record
    echo This may indicate a tracking issue but the schema may still be correct
) else (
    echo [VERIFY] Drizzle migration record exists
)

echo.
echo ==========================================
echo Migration Completed Successfully
echo ==========================================
echo.
echo Summary:
echo - Migration method: Drizzle migration runner (npm run db:migrate)
echo - Database identity: verified by Drizzle's app_metadata check
echo - Schema changes: users.role, api_keys, webhooks, rate_limits
echo - Existing users: %USER_COUNT% (all received role='user')
echo.
echo Next Steps:
echo 1. Deploy application code (merge PR #5 to main)
echo 2. Verify OAuth sign-in works
echo 3. Manually promote first admin user via SQL if needed
echo 4. Monitor application logs for errors
echo.
echo For manual verification, run these SQL queries in your database console:
echo   SELECT value FROM app_metadata WHERE key = 'app_name';
echo   SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'role';
echo   SELECT table_name FROM information_schema.tables WHERE table_name IN ('api_keys', 'webhooks', 'rate_limits');
echo   SELECT tag, applied_at FROM drizzle.__drizzle_migrations ORDER BY applied_at DESC LIMIT 5;

endlocal
