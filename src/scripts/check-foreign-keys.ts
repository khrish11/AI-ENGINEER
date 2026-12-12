import { getDbClient } from "../db/index";

interface TableConstraintRow {
  table_name: string;
  constraint_name: string;
  constraint_type: string;
  column_name: string | null;
  foreign_table_name: string | null;
  foreign_column_name: string | null;
}

interface PgConstraintRow {
  table_name: string;
  conname: string;
  contype: string;
}

interface UserIdColumnRow {
  table_name: string;
  column_name: string;
  data_type: string;
  is_nullable: string;
}

async function checkForeignKeys() {
  const sql = getDbClient();

  try {
    // Check all constraints on api_keys and webhooks
    const constraints = await sql`
      SELECT 
        tc.constraint_name,
        tc.constraint_type,
        tc.table_name,
        kcu.column_name,
        ccu.table_name AS foreign_table_name,
        ccu.column_name AS foreign_column_name
      FROM information_schema.table_constraints tc
      JOIN information_schema.key_column_usage kcu 
        ON tc.constraint_name = kcu.constraint_name
      LEFT JOIN information_schema.constraint_column_usage ccu
        ON tc.constraint_name = ccu.constraint_name
      WHERE tc.table_schema = 'public'
        AND tc.table_name IN ('api_keys', 'webhooks')
      ORDER BY tc.table_name, tc.constraint_type
    `;
    
    console.log('All constraints on api_keys and webhooks:');
    (constraints as unknown as TableConstraintRow[]).forEach((c) => {
      console.log(`  ${c.table_name}.${c.constraint_name} (${c.constraint_type})`);
      if (c.constraint_type === 'FOREIGN KEY') {
        console.log(`    -> ${c.column_name} references ${c.foreign_table_name}.${c.foreign_column_name}`);
      }
    });
    
    // Check pg_constraint for foreign keys
    const pgConstraints = await sql`
      SELECT conname, contype, conrelid::regclass AS table_name
      FROM pg_constraint
      WHERE connamespace = 'public'::regnamespace
        AND conrelid::regclass::text IN ('api_keys', 'webhooks')
      ORDER BY conrelid::regclass::text, contype
    `;
    
    console.log('\npg_constraint entries:');
    (pgConstraints as unknown as PgConstraintRow[]).forEach((c) => {
      console.log(`  ${c.table_name}: ${c.conname} (type=${c.contype})`);
    });

    // Check if user_id columns exist and their types
    const userIdColumns = await sql`
      SELECT table_name, column_name, data_type, is_nullable
      FROM information_schema.columns
      WHERE table_schema = 'public'
        AND table_name IN ('api_keys', 'webhooks')
        AND column_name = 'user_id'
    `;
    
    console.log('\nuser_id columns:');
    (userIdColumns as unknown as UserIdColumnRow[]).forEach((c) => {
      console.log(`  ${c.table_name}.${c.column_name}: ${c.data_type} (nullable=${c.is_nullable})`);
    });

  } finally {
    sql.end();
  }
}

checkForeignKeys().catch(console.error);
