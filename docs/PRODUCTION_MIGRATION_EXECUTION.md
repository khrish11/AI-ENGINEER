# Production Migration Execution Guide

## Migration: 0008_outgoing_colleen_wing.sql

### Prerequisites

- ✅ Migration verified against disposable PostgreSQL 17
- ✅ All 448 tests passing (including integration tests)
- ✅ Hosted CI successful (validate + E2E)
- ✅ Vercel preview ready
- ✅ Drizzle migration journal updated (`src/db/migrations/meta/_journal.json`)
- ✅ No destructive operations in migration (IF NOT EXISTS patterns)

### Migration Config Verification

The corrected migration runner (`src/db/migrate.ts`) now verifies:

1. **Migration folder exists** at `src/db/migrations`
2. **Journal exists** at `src/db/migrations/meta/_journal.json`
3. **Journal entries match SQL files** - every journal entry has a corresponding `.sql` file
4. **No orphan SQL files** - every `.sql` file has a journal entry

If any mismatch is found, the migration stops immediately.

### Database Identity Verification

The migration runner now performs independent verification WITHOUT creating `app_metadata`:

1. **Users table exists** - Core schema requirement
   - Checks `information_schema.tables` for `users` table
   - If missing, stops with error (not the AI Engineer OS database)

2. **Drizzle migrations table exists** - Verifies Drizzle was used
   - Checks `information_schema.tables` for `drizzle.__drizzle_migrations`
   - If missing, stops with error (database not migrated with Drizzle)

3. **Migration history consistency** - Verifies applied vs pending count
   - Counts applied migrations in `drizzle.__drizzle_migrations`
   - Counts journal entries in `_journal.json`
   - If applied > journal, stops with error (schema drift)
   - Logs applied and pending counts

**No `app_metadata` table is created** - this was the incorrect approach.

### Concurrent Execution Prevention

The migration runner uses PostgreSQL advisory locks:

- Acquires lock before migration (key: 123456789)
- Releases lock after migration (success or failure)
- If lock acquisition fails, stops with error (another migration in progress)

This prevents concurrent migration execution across multiple processes.

### Migration Order

The migration will be applied in the correct order by Drizzle:
- 0000_blushing_thanos.sql (already applied in production)
- 0001_even_shriek.sql (already applied in production)
- 0002_nifty_proteus.sql (already applied in production)
- 0003_phase4_sync.sql (already applied in production)
- 0004_phase4_sync_columns.sql (already applied in production)
- 0005_certain_cobalt_man.sql (already applied in production)
- 0006_stormy_adam_warlock.sql (already applied in production)
- 0007_split_lesson_identity.sql (already applied in production)
- **0008_outgoing_colleen_wing.sql** (PENDING - this migration)

Drizzle tracks applied migrations in the `drizzle.__drizzle_migrations` table and will only apply pending migrations.

### Partial Application Handling

The migration includes `IF NOT EXISTS` patterns for:
- Column additions: `ALTER TABLE ... ADD COLUMN IF NOT EXISTS`
- Table creation: `CREATE TABLE IF NOT EXISTS`
- Index creation: `CREATE INDEX IF NOT EXISTS`
- Foreign keys: DO block with IF NOT EXISTS check

If the migration is partially applied (e.g., tables created but FKs failed), re-running will:
- Skip existing tables/columns (IF NOT EXISTS)
- Re-attempt foreign keys (DO block checks)
- Be idempotent and safe

### Exact-Once Behavior

Drizzle ORM guarantees exact-once migration execution by:
1. Recording each migration's hash in `drizzle.__drizzle_migrations`
2. Checking this table before applying any migration
3. Skipping migrations that already have matching hashes
4. Failing if a migration's SQL changes but the hash doesn't (prevents silent drift)

### Execution Methods

#### Method 1: Windows PowerShell Script (Recommended for Windows)

```powershell
cd "E:\AI ENGINEER"
$env:DATABASE_URL = "postgresql://user:password@host:5432/database"
scripts\production-migration.ps1
```

**Important**: The script parses DATABASE_URL to extract credentials for psql verification queries, but does not display them.

#### Method 2: Direct Drizzle Command

```powershell
cd "E:\AI ENGINEER"
$env:DATABASE_URL = "postgresql://user:password@host:5432/database"
npm run db:migrate
```

#### Method 3: Database Provider SQL Console

If you prefer using your database provider's web console (Neon, Supabase, Railway, etc.):

1. Open SQL console in your provider's dashboard
2. Run these queries in order:

```sql
-- Step 1: Verify database identity (users table should exist)
SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users');

-- Step 2: Check if migration already applied
SELECT tag, applied_at FROM drizzle.__drizzle_migrations WHERE tag = '0008_outgoing_colleen_wing';

-- Step 3: If not applied, copy and execute the SQL from:
-- src/db/migrations/0008_outgoing_colleen_wing.sql

-- Step 4: Manually record the migration in Drizzle's tracking table
-- (This is ONLY needed if you use raw SQL instead of Drizzle runner)
-- The migration script includes the proper SQL for Drizzle tracking.
```

**Note**: Method 3 requires manual Drizzle tracking table updates. Methods 1-2 are preferred as they use the project's migration runner.

### What NOT To Do

- ❌ Do NOT manually edit `_journal.json` - this is a local file, not the database record
- ❌ Do NOT run `psql` directly without Drizzle - this won't update the tracking table
- ❌ Do NOT skip the database identity check - Drizzle does this automatically
- ❌ Do NOT apply the migration multiple times - Drizzle prevents this via hash checking
- ❌ Do NOT modify the migration SQL after generating it - this will cause hash mismatch
- ❌ Do NOT create `app_metadata` as proof of identity - use schema verification instead
- ❌ Do NOT allow concurrent migrations - advisory locks prevent this

### Post-Migration Verification Queries

After migration, run these in your database console to verify:

```sql
-- 1. Verify users table exists
SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'users');
-- Expected: t

-- 2. Verify users.role column
SELECT column_name, data_type, column_default
FROM information_schema.columns
WHERE table_name = 'users' AND column_name = 'role';
-- Expected: role, character varying, 'user'::character varying

-- 3. Verify new tables
SELECT table_name FROM information_schema.tables
WHERE table_name IN ('api_keys', 'webhooks', 'rate_limits');
-- Expected: 3 rows

-- 4. Verify foreign keys
SELECT constraint_name, constraint_type
FROM information_schema.table_constraints
WHERE table_name IN ('api_keys', 'webhooks') AND constraint_type = 'f';
-- Expected: 2 rows (api_keys_user_id_users_id_fk, webhooks_user_id_users_id_fk)

-- 5. Verify indexes
SELECT indexname FROM pg_indexes
WHERE schemaname = 'public' AND tablename IN ('api_keys', 'webhooks', 'rate_limits');
-- Expected: 7 indexes

-- 6. Verify Drizzle migration record
SELECT tag, applied_at FROM drizzle.__drizzle_migrations
WHERE tag = '0008_outgoing_colleen_wing';
-- Expected: 1 row with timestamp

-- 7. Verify user count unchanged
SELECT COUNT(*) FROM users;
-- Note: Compare with pre-migration count
```

### Expected Migration Duration

- Migration config verification: < 1 second
- Database schema verification: < 1 second
- Migration history verification: < 1 second
- Advisory lock acquisition: < 1 second
- Migration application: < 5 seconds
- Post-migration verification: < 5 seconds
- Total: < 30 seconds

### Failure Scenarios

| Scenario | Behavior | Resolution |
|-----------|----------|------------|
| DATABASE_URL not set | Script exits with error | Set DATABASE_URL before running |
| Migration config mismatch | Script exits with error | Verify journal matches SQL files |
| Users table missing | Script exits with error | Wrong database, stop immediately |
| Drizzle migrations table missing | Script exits with error | Database not migrated with Drizzle |
| Migration history mismatch | Script exits with error | Schema drift, investigate before proceeding |
| Concurrent migration | Script exits with error | Wait for other migration to complete |
| Connection failure | Script exits with error | Check network and credentials |
| Partial schema corruption | Drizzle may fail on re-run | Manually inspect schema, restore from backup |

### Vercel Project Information

- **Project ID**: `prj_5OdXDEDGdG5tXKtVqIaHWxpEdgYr`
- **Project Name**: `ai-engineer-os`
- **Owner**: `girishs-projects-b67cdbb2`
- **Production URL**: https://ai-engineer-os-inky.vercel.app

### Current Migration Status

**Status**: NOT YET EXECUTED ❌

**Reason**: DATABASE_URL is not accessible without exposing credentials.

**Required Action**: Execute migration using one of the methods above with your DATABASE_URL.

### Authorization Reminder

Per your conditional authorization:
- Migration is confirmed additive and safe
- All test gates pass
- Database identity will be verified by schema checks (users table, Drizzle migrations)
- Concurrent execution prevented by advisory locks
- No backup will be created (as instructed)
- Stop immediately if any verification fails
- No `app_metadata` creation - using independent schema verification
