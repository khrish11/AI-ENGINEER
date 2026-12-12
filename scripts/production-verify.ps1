# Production Migration Verification Script for AI Engineer OS
# This script uses the project's Node.js PostgreSQL client (no psql required)
# Run this AFTER the migration has been applied to verify the result

$ErrorActionPreference = "Stop"

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "AI Engineer OS Production Migration Verification" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "This is a READ-ONLY verification - no changes will be made." -ForegroundColor Yellow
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

Write-Host "Step 2: Run Verification Script" -ForegroundColor Green
Write-Host "----------------------------------------"
Write-Host "Executing: npx tsx src/scripts/verify-production-migration.ts"
Write-Host "This will inspect the database schema and migration history."
Write-Host ""

try {
    npx tsx src/scripts/verify-production-migration.ts
    if ($LASTEXITCODE -ne 0) {
        throw "Verification failed with exit code $LASTEXITCODE"
    }
} catch {
    Write-Host "ERROR: Verification failed" -ForegroundColor Red
    Write-Host $_.Exception.Message
    Write-Host ""
    Write-Host "This could indicate:"
    Write-Host "  - Migration did not run successfully"
    Write-Host "  - Schema changes are incomplete"
    Write-Host "  - Migration tracking table is inconsistent"
    Write-Host "  - Database connection issues"
    exit 1
}

Write-Host ""
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "Verification Complete" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "If the verification shows VERIFIED SUCCESS, the migration is complete." -ForegroundColor Green
Write-Host "If it shows INCOMPLETE or errors, investigate the output above." -ForegroundColor Yellow
