# Curriculum Ingestion & Synchronization Specification
## AI Engineer OS — Pinned Curriculum Integration

---

### 1. Foundation & Attribution

AI Engineer OS distributes its curriculum as follows:
- **Curriculum Distribution**: repository-owned compressed pinned snapshot in `curriculum/pinned-snapshot.tar.xz`, extracted to `curriculum/pinned` for local use
- **License and Attribution**: see `THIRD_PARTY_NOTICES.md`
- **Pinned Commit Revision**: `c81651a83aff5f7bf307ffe4392f0d97f3b27ad6`

#### Attribution Policy
Every lesson rendered within AI Engineer OS prominently displays:
1. Original phase title, number, and lesson name.
2. Original author attribution and MIT license notice.
3. A pointer to the complete attribution text in `THIRD_PARTY_NOTICES.md`.
4. Clear visual separation between third-party curriculum content and independently curated resources / platform projects.

---

### 2. Repository-Owned Curriculum Ingestion Strategy

AI Engineer OS uses one deterministic source of truth: the compressed pinned snapshot in `curriculum/pinned-snapshot.tar.xz`, extracted automatically to `curriculum/pinned` when needed. Builds, CI, validators, and deployments do not contact or check out a live external curriculum repository.

```
Primary Source of Truth: curriculum/pinned (revision c81651a)
├── Full offline availability
├── Deterministic AST parsing (docs/en.md, quiz.json, code/)
└── Cryptographic integrity via pinned revision metadata and content hashes
```

---

### 3. Separation of Canonical Lessons from Revision Snapshots

When a revised pinned snapshot is installed, existing learner progress must **NEVER** be orphaned or broken.

```mermaid
flowchart TD
    UpstreamGit["Pinned Git Tree (Commit SHA)"] --> Parse["AST Markdown & Metadata Parser"]
    Parse --> ComputeHash["Compute content_hash (SHA-256 of normalized signature)"]
    ComputeHash --> MatchCanonical{"Match canonical_lessons by content_hash?"}
    
    MatchCanonical -- Exists --> UpdateMeta["Update canonical_lessons current_slug & title if changed"]
    MatchCanonical -- New --> InsertCanonical["Insert new canonical_lessons record with new id UUID"]
    
    UpdateMeta --> InsertRevision["Insert lesson_revisions snapshot under current curriculum_revisions(commit_sha)"]
    InsertCanonical --> InsertRevision
    
    InsertRevision --> ActiveFlag["Set is_active = true on new revision"]
    ActiveFlag --> ProgressSafe["User Progress Untouched: points to canonical_lessons(id) (immutable UUID)"]
```

#### Ingestion Rules:
1. **Content Hash Generation**: Each lesson generates a `content_hash` (SHA-256) from a normalized signature combining title, learning objectives, and key topic headings. This provides a stable internal identity **independent of snapshot filenames, folder paths, titles, or ordering**.
2. **Canonical Mapping**: If the `content_hash` exists in `canonical_lessons`, the existing `id` UUID is retained (genuinely immutable). If a lesson is renamed or moved in a later pinned snapshot, update `current_slug` and add the old path to `lesson_aliases`. **User progress remains bound to the immutable `id` UUID.**
3. **Revision Snapshotting**: The parsed markdown content, content hash (`markdown_hash`), code file manifest, and outputs are saved to `lesson_revisions` tied to the specific `curriculum_revisions` record.
4. **Curriculum Revision Handling**:
   - **Renamed or Moved Lesson (Same Content)**: `content_hash` matches → retain `id`, update `current_slug`, add old path to `lesson_aliases`. No progress disruption.
   - **Split Lesson (One → Many)**: `content_hash` not found → create new `canonical_lessons` records, mark original as deprecated. **Requires manual review** for progress mapping decision.
   - **Merged Lessons (Many → One)**: `content_hash` not found → create new `canonical_lessons` record, mark originals as deprecated. **Requires manual review** for progress mapping decision.
   - **Removed Lesson**: Mark as deprecated, never delete. User progress preserved for historical record.
   - **Ambiguous Mapping**: When heuristics suggest similarity but `content_hash` does not match, log as `mapping_status = 'requires_manual_review'`. Maintainer must explicitly decide whether to map to existing lesson (update content), create new lesson, or deprecate old and create new. **No automatic progress transfer without explicit maintainer decision.**
5. **Zero Progress Disruption**: `user_lesson_progress`, `study_sessions`, `notes`, and `bookmarks` reference `canonical_lessons(id)` (immutable UUID). No user records are deleted or modified during an import.

---

### 4. MCP Tools Integration

#### Model Context Protocol (MCP) Integration
- AI Engineer OS provides its own MCP server adapter (`src/mcp/`) that enables authorized AI assistants to query:
  - `search_curriculum`: search canonical lessons by keyword, phase, or difficulty.
  - `get_lesson_content`: fetch Markdown content and code implementations for a given lesson slug.
  - `get_learner_status`: inspect active learning plan items and study time for pair-programming assistance.

---

### 5. Ingestion Verification & Idempotency Rules

Every curriculum import execution must satisfy the following checks:
1. **Idempotency**: Running `npm run curriculum:import -- --sha c81651a83aff5f7bf307ffe4392f0d97f3b27ad6` twice produces identical database state with 0 duplicate records.
2. **Dynamic Lesson Counts**: Lesson counts are determined dynamically by querying the database (`SELECT COUNT(*) FROM canonical_lessons`). No hardcoded expectations (e.g. 500 or 542) are asserted.
3. **All 20 Phases Verified**: Confirms that all 20 phases (Phase 00 to Phase 19) are ingested with valid ordering and titles.
