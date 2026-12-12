import { getDbClient } from "../db/index";

async function verifyHistoricalSchema() {
  const sql = getDbClient();

  try {
    // Tables expected from migrations 0000-0003, 0005-0006
    const expectedTables = [
      // 0000 - Curriculum core
      "canonical_lessons", "canonical_phases", "curriculum_revisions", "curriculum_sources",
      "lesson_aliases", "lesson_prerequisites", "lesson_revisions", "phase_revisions", "quizzes",
      // 0001 - Resources
      "lesson_resources", "resource_github_metadata", "resource_paper_metadata",
      "resource_verifications", "resource_youtube_metadata", "resources",
      // 0002 - Users/progress
      "accounts", "bookmarks", "devices", "notes", "project_progress", "quiz_attempts",
      "roadmap_state", "sessions", "study_sessions", "sync_batches", "sync_conflicts",
      "user_lesson_progress", "user_resource_progress", "users", "verification_tokens",
      // 0005 - Projects
      "project_evidence", "project_self_assessments",
      // 0006 - Portfolio
      "portfolio_profiles", "review_history",
      // 0008 - API auth (verified)
      "api_keys", "webhooks", "rate_limits",
    ];

    const result = await sql`
      SELECT table_name 
      FROM information_schema.tables 
      WHERE table_schema = 'public' 
      AND table_name = ANY(${expectedTables})
      ORDER BY table_name
    `;

    const existingTables = new Set(
      (result as unknown as Array<{ table_name: string }>).map((r) => r.table_name)
    );
    const missingTables = expectedTables.filter(t => !existingTables.has(t));

    console.log(`Expected tables: ${expectedTables.length}`);
    console.log(`Existing tables: ${existingTables.size}`);
    console.log(`Missing tables: ${missingTables.length}`);

    if (missingTables.length > 0) {
      console.log("\nMISSING TABLES:");
      missingTables.forEach(t => console.log(`  - ${t}`));
    } else {
      console.log("\nAll expected tables exist");
    }

    // Check users table columns (role from 0008, base from 0002)
    const userColumns = await sql`
      SELECT column_name FROM information_schema.columns
      WHERE table_name = 'users' ORDER BY ordinal_position
    `;
    console.log(
      "\nusers columns:",
      (userColumns as unknown as Array<{ column_name: string }>)
        .map((c) => c.column_name)
        .join(", ")
    );

    // Row counts for key tables
    const counts = await sql`
      SELECT 'users' AS t, COUNT(*)::int AS c FROM users
      UNION ALL SELECT 'canonical_phases', COUNT(*)::int FROM canonical_phases
      UNION ALL SELECT 'canonical_lessons', COUNT(*)::int FROM canonical_lessons
      UNION ALL SELECT 'resources', COUNT(*)::int FROM resources
      UNION ALL SELECT 'user_lesson_progress', COUNT(*)::int FROM user_lesson_progress
      UNION ALL SELECT 'api_keys', COUNT(*)::int FROM api_keys
      UNION ALL SELECT 'webhooks', COUNT(*)::int FROM webhooks
      UNION ALL SELECT 'rate_limits', COUNT(*)::int FROM rate_limits
    `;
    console.log("\nRow counts:");
    (counts as unknown as Array<{ t: string; c: number }>).forEach((r) =>
      console.log(`  ${r.t}: ${r.c}`)
    );

    // Check drizzle tracking count
    const trackCount = await sql`SELECT COUNT(*)::int AS c FROM drizzle.__drizzle_migrations`;
    console.log(
      `\nDrizzle tracked migrations: ${(trackCount[0] as unknown as { c: number }).c}`
    );

  } finally {
    sql.end();
  }
}

verifyHistoricalSchema().catch(console.error);
