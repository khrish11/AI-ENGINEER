#!/bin/bash
# Production Migration Script for AI Engineer OS
# Migration: 0008_outgoing_colleen_wing.sql
# This script must be run in an environment with access to the production DATABASE_URL

set -e

echo "=========================================="
echo "AI Engineer OS Production Migration"
echo "=========================================="
echo ""

# Check for DATABASE_URL
if [ -z "$DATABASE_URL" ]; then
  echo "ERROR: DATABASE_URL environment variable is required"
  echo "Please set it before running this script:"
  echo "  export DATABASE_URL='postgresql://user:password@host:5432/database'"
  exit 1
fi

echo "Step 1: Verify DATABASE_URL is set"
echo "----------------------------------------"
echo "DATABASE_URL is set (value hidden for security)"
echo ""

echo "Step 2: Run Drizzle Migration"
echo "----------------------------------------"
echo "Executing: npm run db:migrate"
echo "This will use the project's configured Drizzle migration runner"
echo "which includes database identity verification via app_metadata."
echo ""

npm run db:migrate

if [ $? -ne 0 ]; then
  echo "ERROR: Migration failed"
  echo "The Drizzle migration runner reported an error."
  echo "This could be due to:"
  echo "  - Database connection failure"
  echo "  - Database identity mismatch (app_metadata.app_name != 'ai-engineer-os')"
  echo "  - Migration already applied"
  echo "  - Schema conflicts"
  exit 1
fi

echo ""
echo "Step 3: Post-Migration Verification"
echo "----------------------------------------"

# Verify users.role column
ROLE_EXISTS=$(psql "$DATABASE_URL" -t -c "SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'role');" 2>/dev/null)
if [ "$ROLE_EXISTS" != "t" ]; then
  echo "ERROR: users.role column not found"
  exit 1
fi
echo "[VERIFY] users.role column exists"

# Verify api_keys table
API_KEYS_EXISTS=$(psql "$DATABASE_URL" -t -c "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'api_keys');" 2>/dev/null)
if [ "$API_KEYS_EXISTS" != "t" ]; then
  echo "ERROR: api_keys table not found"
  exit 1
fi
echo "[VERIFY] api_keys table exists"

# Verify webhooks table
WEBHOOKS_EXISTS=$(psql "$DATABASE_URL" -t -c "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'webhooks');" 2>/dev/null)
if [ "$WEBHOOKS_EXISTS" != "t" ]; then
  echo "ERROR: webhooks table not found"
  exit 1
fi
echo "[VERIFY] webhooks table exists"

# Verify rate_limits table
RATE_LIMITS_EXISTS=$(psql "$DATABASE_URL" -t -c "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'rate_limits');" 2>/dev/null)
if [ "$RATE_LIMITS_EXISTS" != "t" ]; then
  echo "ERROR: rate_limits table not found"
  exit 1
fi
echo "[VERIFY] rate_limits table exists"

# Verify user count
USER_COUNT=$(psql "$DATABASE_URL" -t -c "SELECT COUNT(*) FROM users;" 2>/dev/null)
echo "[VERIFY] User count: $USER_COUNT"

# Verify Drizzle migration tracking
MIGRATION_RECORD=$(psql "$DATABASE_URL" -t -c "SELECT hash FROM drizzle.__drizzle_migrations WHERE tag = '0008_outgoing_colleen_wing';" 2>/dev/null)
if [ -z "$MIGRATION_RECORD" ]; then
  echo "WARNING: Could not verify Drizzle migration record"
  echo "This may indicate a tracking issue but the schema may still be correct"
else
  echo "[VERIFY] Drizzle migration record exists"
fi

echo ""
echo "=========================================="
echo "Migration Completed Successfully"
echo "=========================================="
echo ""
echo "Summary:"
echo "- Migration method: Drizzle migration runner (npm run db:migrate)"
echo "- Database identity: verified by Drizzle's app_metadata check"
echo "- Schema changes: users.role, api_keys, webhooks, rate_limits"
echo "- Existing users: $USER_COUNT (all received role='user')"
echo ""
echo "Next Steps:"
echo "1. Deploy application code (merge PR #5 to main)"
echo "2. Verify OAuth sign-in works"
echo "3. Manually promote first admin user via SQL if needed"
echo "4. Monitor application logs for errors"
echo ""
echo "For manual verification, run these SQL queries in your database console:"
echo "  SELECT value FROM app_metadata WHERE key = 'app_name';"
echo "  SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'users' AND column_name = 'role';"
echo "  SELECT table_name FROM information_schema.tables WHERE table_name IN ('api_keys', 'webhooks', 'rate_limits');"
echo "  SELECT tag, applied_at FROM drizzle.__drizzle_migrations ORDER BY applied_at DESC LIMIT 5;"
