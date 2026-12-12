import { getDbClient } from "../db/index";
import * as fs from "fs";
import * as path from "path";
import * as crypto from "crypto";

const MIGRATIONS_FOLDER = path.resolve(process.cwd(), "src/db/migrations");
const JOURNAL_PATH = path.resolve(MIGRATIONS_FOLDER, "meta/_journal.json");

interface JournalEntry {
  idx: number;
  tag: string;
  when: number;
  breakpoints: boolean;
}

interface MigrationFile {
  tag: string;
  sql: string;
  hash: string;
  folderMillis: number;
}

interface AppliedMigration {
  id: number;
  hash: string;
  created_at: number;
}

function computeMigrationHash(sqlContent: string): string {
  return crypto.createHash("sha256").update(sqlContent).digest("hex");
}

function readMigrationFiles(): MigrationFile[] {
  const journalContent = fs.readFileSync(JOURNAL_PATH, "utf-8");
  const journal = JSON.parse(journalContent);
  
  return journal.entries.map((entry: JournalEntry) => {
    const sqlPath = path.resolve(MIGRATIONS_FOLDER, `${entry.tag}.sql`);
    const sqlContent = fs.readFileSync(sqlPath, "utf-8");
    
    return {
      tag: entry.tag,
      sql: sqlContent,
      hash: computeMigrationHash(sqlContent),
      folderMillis: entry.when,
    };
  });
}

async function verifyProductionMigration() {
  console.log("Starting production migration verification (READ-ONLY)...");
  console.log("No changes will be made to the database.\n");

  const sql = getDbClient();

  try {
    // Step 1: Read migration files and compute hashes
    console.log("Step 1: Reading Migration Files");
    console.log("----------------------------------------");
    
    const migrationFiles = readMigrationFiles();
    console.log(`Found ${migrationFiles.length} migration files in journal\n`);
    
    migrationFiles.forEach((m, idx) => {
      console.log(`${idx}: ${m.tag}`);
      console.log(`   Hash: ${m.hash.substring(0, 16)}...`);
      console.log(`   Timestamp: ${m.folderMillis}`);
    });
    console.log("");

    // Step 2: Read applied migrations from database
    console.log("Step 2: Reading Applied Migrations from Database");
    console.log("----------------------------------------");
    
    const appliedMigrations = await sql`
      SELECT id, hash, created_at 
      FROM drizzle.__drizzle_migrations 
      ORDER BY created_at ASC
    ` as AppliedMigration[];
    
    console.log(`Found ${appliedMigrations.length} applied migration records\n`);
    
    appliedMigrations.forEach((m, idx) => {
      console.log(`${idx + 1}: hash=${m.hash.substring(0, 16)}... created_at=${m.created_at}`);
    });
    console.log("");

    // Step 3: Match migrations by hash
    console.log("Step 3: Matching Migrations by Hash");
    console.log("----------------------------------------");
    
    const appliedHashes = new Set(appliedMigrations.map(m => m.hash));
    const migrationFilesWithStatus = migrationFiles.map(m => ({
      ...m,
      isApplied: appliedHashes.has(m.hash),
    }));
    
    console.log("Migration Status by Hash Match:");
    migrationFilesWithStatus.forEach((m, idx) => {
      const status = m.isApplied ? "APPLIED" : "PENDING";
      console.log(`${idx}: ${m.tag} - ${status}`);
      console.log(`   Hash: ${m.hash.substring(0, 16)}...`);
      console.log(`   Timestamp: ${m.folderMillis}`);
    });
    console.log("");

    // Step 4: Check for timestamp mismatches
    console.log("Step 4: Timestamp Analysis");
    console.log("----------------------------------------");
    
    const timestampMismatches: Array<{tag: string; journalTime: number; dbTime?: number}> = [];
    
    for (const migrationFile of migrationFilesWithStatus) {
      if (migrationFile.isApplied) {
        const dbRecord = appliedMigrations.find(m => m.hash === migrationFile.hash);
        if (dbRecord && dbRecord.created_at !== migrationFile.folderMillis) {
          timestampMismatches.push({
            tag: migrationFile.tag,
            journalTime: migrationFile.folderMillis,
            dbTime: dbRecord.created_at,
          });
        }
      }
    }
    
    if (timestampMismatches.length > 0) {
      console.log("Timestamp mismatches found:");
      timestampMismatches.forEach(m => {
        console.log(`  ${m.tag}: journal=${m.journalTime}, db=${m.dbTime}`);
      });
    } else {
      console.log("No timestamp mismatches found");
    }
    console.log("");

    // Step 5: Check for out-of-order timestamps in journal
    console.log("Step 5: Journal Timestamp Order Analysis");
    console.log("----------------------------------------");
    
    const outOfOrder: Array<{idx: number; tag: string; time: number; prevTime: number}> = [];
    for (let i = 1; i < migrationFiles.length; i++) {
      if (migrationFiles[i].folderMillis < migrationFiles[i-1].folderMillis) {
        outOfOrder.push({
          idx: i,
          tag: migrationFiles[i].tag,
          time: migrationFiles[i].folderMillis,
          prevTime: migrationFiles[i-1].folderMillis,
        });
      }
    }
    
    if (outOfOrder.length > 0) {
      console.log("Out-of-order timestamps detected:");
      outOfOrder.forEach(m => {
        console.log(`  ${m.idx}: ${m.tag} (time=${m.time}) < previous (time=${m.prevTime})`);
      });
      console.log("\nThis can cause Drizzle to skip migrations due to timestamp-based comparison.");
    } else {
      console.log("Journal timestamps are in order");
    }
    console.log("");

    // Step 6: Verify schema for 0008 migration
    console.log("Step 6: Schema Verification for 0008 Migration");
    console.log("----------------------------------------");
    
    const targetMigration = migrationFilesWithStatus.find(m => m.tag === "0008_outgoing_colleen_wing");
    if (!targetMigration) {
      console.error("ERROR: 0008_outgoing_colleen_wing not found in journal");
      process.exit(1);
    }
    
    console.log(`0008_outgoing_colleen_wing status: ${targetMigration.isApplied ? "APPLIED" : "PENDING"}`);
    console.log(`Hash: ${targetMigration.hash.substring(0, 16)}...`);
    console.log(`Timestamp: ${targetMigration.folderMillis}`);
    
    // Check if the hash exists in database
    const dbRecord = appliedMigrations.find(m => m.hash === targetMigration.hash);
    if (dbRecord) {
      console.log(`Database record found: created_at=${dbRecord.created_at}`);
      if (dbRecord.created_at === targetMigration.folderMillis) {
        console.log("✓ Timestamp matches journal");
      } else {
        console.log(`⚠ Timestamp mismatch: db=${dbRecord.created_at}, journal=${targetMigration.folderMillis}`);
      }
    } else {
      console.log("✗ No database record found for this hash");
    }
    console.log("");

    // Step 7: Check actual schema state
    console.log("Step 7: Actual Schema State Verification");
    console.log("----------------------------------------");
    
    // Check users.role column
    const roleColumn = await sql`
      SELECT column_name, data_type, column_default
      FROM information_schema.columns
      WHERE table_name = 'users' AND column_name = 'role'
    `;
    if (roleColumn.length > 0) {
      const role = roleColumn[0] as unknown as {
        data_type: string;
        column_default: string | null;
      };
      console.log("✓ users.role column exists");
      console.log(`  Type: ${role.data_type}`);
      console.log(`  Default: ${role.column_default}`);
    } else {
      console.log("✗ users.role column does NOT exist");
    }
    
    // Check api_keys table
    const apiKeysTable = await sql`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'api_keys'
      ) AS exists
    `;
    if ((apiKeysTable[0] as unknown as { exists: boolean }).exists) {
      console.log("✓ api_keys table exists");
    } else {
      console.log("✗ api_keys table does NOT exist");
    }
    
    // Check webhooks table
    const webhooksTable = await sql`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'webhooks'
      ) AS exists
    `;
    if ((webhooksTable[0] as unknown as { exists: boolean }).exists) {
      console.log("✓ webhooks table exists");
    } else {
      console.log("✗ webhooks table does NOT exist");
    }
    
    // Check rate_limits table
    const rateLimitsTable = await sql`
      SELECT EXISTS (
        SELECT FROM information_schema.tables 
        WHERE table_schema = 'public' AND table_name = 'rate_limits'
      ) AS exists
    `;
    if ((rateLimitsTable[0] as unknown as { exists: boolean }).exists) {
      console.log("✓ rate_limits table exists");
    } else {
      console.log("✗ rate_limits table does NOT exist");
    }
    console.log("");

    // Step 8: Check constraints and indexes
    console.log("Step 8: Constraints and Indexes");
    console.log("----------------------------------------");
    
    const foreignKeys = await sql`
      SELECT constraint_name, table_name
      FROM information_schema.table_constraints
      WHERE table_schema = 'public' 
      AND table_name IN ('api_keys', 'webhooks')
      AND constraint_type = 'f'
    `;
    console.log(`Foreign keys: ${foreignKeys.length}`);
    (foreignKeys as unknown as Array<{ constraint_name: string; table_name: string }>).forEach((fk) => {
      console.log(`  ${fk.constraint_name} on ${fk.table_name}`);
    });
    
    const indexes = await sql`
      SELECT indexname, tablename
      FROM pg_indexes
      WHERE schemaname = 'public' 
      AND tablename IN ('api_keys', 'webhooks', 'rate_limits')
    `;
    console.log(`Indexes: ${indexes.length}`);
    (indexes as unknown as Array<{ indexname: string; tablename: string }>).forEach((idx) => {
      console.log(`  ${idx.indexname} on ${idx.tablename}`);
    });
    console.log("");

    // Step 9: Summary
    console.log("Step 9: Summary");
    console.log("----------------------------------------");
    
    const appliedCount = migrationFilesWithStatus.filter(m => m.isApplied).length;
    const pendingCount = migrationFilesWithStatus.filter(m => !m.isApplied).length;
    
    console.log(`Total migrations in journal: ${migrationFiles.length}`);
    console.log(`Applied (hash match): ${appliedCount}`);
    console.log(`Pending (hash not found): ${pendingCount}`);
    console.log("");
    
    if (pendingCount === 0) {
      console.log("✓ All migrations appear to be applied (based on hash matching)");
    } else {
      console.log(`⚠ ${pendingCount} migrations have no matching hash in database`);
      console.log("This could mean:");
      console.log("  - Migrations were applied with different SQL content");
      console.log("  - Migrations were applied manually without Drizzle tracking");
      console.log("  - Schema was created by other means");
    }
    
    // Check if 0008 schema changes exist regardless of tracking
    const schemaComplete =
      roleColumn.length > 0 &&
      (apiKeysTable[0] as unknown as { exists: boolean }).exists &&
      (webhooksTable[0] as unknown as { exists: boolean }).exists &&
      (rateLimitsTable[0] as unknown as { exists: boolean }).exists;
    
    if (schemaComplete) {
      console.log("\n✓ Schema changes from 0008 migration are present in database");
      console.log("  (users.role, api_keys, webhooks, rate_limits all exist)");
    } else {
      console.log("\n✗ Schema changes from 0008 migration are INCOMPLETE");
      console.log("  Some required tables/columns are missing");
    }
    
    console.log("\n==========================================");
    console.log("VERIFICATION COMPLETE");
    console.log("==========================================");

  } catch (error) {
    console.error("\nVerification failed:", error);
    process.exit(1);
  } finally {
    sql.end();
  }
}

verifyProductionMigration();
