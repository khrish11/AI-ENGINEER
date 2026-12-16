# AI Engineer OS — Learning Continuity Final Review

Branch: `codex/learning-continuity`
Production baseline / rollback commit: `71462a2e8f316573f0e7674002b7923c983ca208`
Candidate identity: production baseline + current uncommitted working tree. Proposed release set is 82 tracked modifications + 10 untracked files, excluding `COPILOT_PROGRESS.md`. `package-lock.json` is retained because isolated `npm ci` evidence proved it preserves the verified dependency tree and prevents previously remediated minimatch advisories from returning. The authoritative fingerprints are in `reports/ui-review/devin-candidate-fingerprint.txt`; recompute it immediately before any authorized commit because documentation files may continue to change.
Status timestamp: 2026-12-14T16:22Z

## 1. Handover

PASS. The original `D:\AI ENGINEER` workspace was preserved on `codex/learning-continuity`; `HEAD` and `origin/main` were both the production baseline. Codex/Copilot work remained uncommitted and was not recreated or reset. Pre-edit evidence backups exist at `/tmp/ai-engineer-handover-backup-20261214T050703Z.tgz` and `/tmp/ai-engineer-handover-20261214T050703Z.patch`.

## 2. Devin fixes added after the Copilot handover

PASS.

- Made typechecking reproducible with `next typegen && tsc --noEmit --incremental false`, eliminating stale generated-route/TS6053 interference without reducing coverage.
- Repaired Windows validation orchestration in `src/scripts/validate.ts` and `src/scripts/validate-full.ts`.
- Strengthened the PostgreSQL integration-test guard in `src/test/progress-sync-api.test.ts` to require a parseable localhost/127.0.0.1 URL and database name `ai_engineer_os_test`; no sync assertions were removed or weakened.
- Fixed a confirmed local data-loss defect: learner entity writes and queue insertion now commit in one Dexie transaction across repositories, tombstones, conflicts, merge/import paths, and assessment attempts.
- Added durable monotonic sync-queue `sequence` ordering with backward-compatible optional handling for older rows/backups.
- Added atomic rollback and ordering regression tests.
- Repaired E2E infrastructure to run the exact standalone production build directly on the isolated port and invoke Playwright without Windows shell argument corruption.
- Fixed the final cloud-sync regression by observing committed non-failed queue rows through Dexie `liveQuery` in `src/lib/progress/sync/coordinator.ts` rather than relying only on a `syncQueue.enqueue()` wrapper.
- Hardened WebKit-only E2E readiness waits where evidence showed settled application content appearing after Playwright's default 5s window. Assertions themselves were not weakened.

## 3. Confirmed synchronization root cause and fix

The prior 19-failure browser run was reproduced on Chromium. Direct IndexedDB/network evidence showed:

- the lesson row committed;
- the queue row committed atomically with `mutationId` and `sequence`;
- the profile was authenticated;
- no page or transaction error occurred;
- no `POST /api/sync/v1` was issued;
- the badge truthfully remained `Never synced` because no acknowledgement occurred.

Root cause: production atomic paths correctly call `enqueueInTransaction()`, but the coordinator only monkey-patched `enqueue()` for scheduling. Atomic writes were durable but never notified the coordinator. Existing Vitest coverage mostly called `enqueue()` directly, so it exercised the legacy path and missed the production path; startup reconciliation could also drain a mutation and mask the missing notification.

Fix: the coordinator now subscribes to `liveQuery` over non-failed queue rows and schedules/emits only after IndexedDB commit. This preserves atomicity (no notification inside the transaction), survives repository/merge/import callers, and is unsubscribed during coordinator cleanup. A regression test now fails on the defective implementation and passes on the fix.

Evidence:

- reproduction: `reports/ui-review/devin-sync-repro-chromium.log`
- direct lifecycle probe: `reports/ui-review/devin-sync-lifecycle-probe.json`
- pre-fix failing regression: `reports/ui-review/devin-coordinator-regression-prefixed2.log`
- post-fix passing regression: `reports/ui-review/devin-coordinator-regression-fixed.log`

## 4. Final automated verification

PASS.

- Full controlled Vitest after all implementation changes: **62/62 files, 500/500 tests**, 242.98s. Evidence: `reports/ui-review/devin-vitest-final-perf.log`.
- Comprehensive `validate:full` after the performance fixes: PASS. It sequentially reran validators, typecheck, lint, full Vitest (**500/500**), production build (all 47 pages), and the full Playwright suite (**195 passed, 2 skipped**, 22.9m). Evidence: `reports/ui-review/devin-validators-final3.log`.
- Typecheck: PASS. Evidence: `reports/ui-review/devin-typecheck-final3.log`.
- Lint: PASS, exit 0. Evidence: `reports/ui-review/devin-lint-final3.log`.
- Production build: PASS, Next.js 16.4.6, all 47 pages generated. Evidence: `reports/ui-review/devin-validators-final3.log`. Only warning: Next.js `middleware` convention deprecated in favor of `proxy`.
- Validators: PASS — 152 resources / 299 lesson links, 542 canonical lessons, 20 phases, 7 tracks, 83 skills, 24 projects, 5 assessments / 40 questions, and MCP 14 tools / 4 resources / 1 prompt. Evidence: `reports/ui-review/devin-validators-final3.log`.
- Production dependency audit: **0 vulnerabilities**. Evidence: `reports/ui-review/devin-audit-prod-final3.log`. Full audit remains 4 moderate development-only advisories.
- `git diff --check`: no whitespace errors; only line-ending conversion notices. Final changed-file credential-pattern scan produced zero matches: `reports/ui-review/devin-release-secret-scan-final.txt`.

## 5. Browser verification

PASS.

Final complete Playwright run against the exact standalone production build after the performance refactor: **195 passed, 0 failed, 2 skipped**, 22.9m, exit 0.

Evidence: `reports/ui-review/devin-validators-final3.log`.

The two skips are justified and explicit: `e2e/learning-continuity-sync.spec.ts` intentionally runs its independent-context data contract once in Chromium and skips the duplicate Firefox/WebKit invocations. It passed in Chromium. OAuth-provider and portfolio conditional tests were not among the final skips.

Earlier failure categories were individually diagnosed and rerun:

- 19 cloud-sync/cross-device/saved-removal failures: fixed by committed-queue observation; focused Chromium, Firefox, and WebKit reruns passed 18/18 plus all affected categories.
- Three WebKit readiness races in course entrance/local persistence/saved data: test waits now use the existing strict hydration/settled-content contract; focused rerun passed 3/3.
- One WebKit offline evidence-readiness race: timeout corrected; focused rerun passed 1/1.

No meaningful tests or assertions were removed.

## 6. Synchronization, accounts, offline behavior, and backup

PASS at candidate-local automated level.

Verified evidence covers:

- automatic local mutation upload;
- explicit server acknowledgement and queue drainage;
- failed request retry and recovery;
- manual Sync now;
- signed-out isolation and no sync POST;
- same-account cross-device restoration and reconciliation in both directions;
- different-account isolation;
- offline evidence/milestone queueing and later sync;
- backup export/reset/import restoration;
- durable queue ordering;
- mutation identity/payload/revision preservation;
- bounded transient retries, exhausted recovery, and terminal rejection protections;
- atomic local mutation + queue persistence;
- no false “Synced” badge without a real acknowledged timestamp.

Final sync-recovery evidence intentionally returned HTTP 500 for sync POSTs, showed the real Sync error state, then unblocked and performed a genuine successful synchronization. IndexedDB verification returned `queueCount: 0` and `lastSuccessfulSync: 2026-12-14T15:05:37.182Z`. Evidence: `reports/ui-review/capture-sync-recovery.log`.

## 7. Learning experience and populated screens

PASS.

The full browser suite covers dashboard, Continue Learning, roadmap generation/progress/rescheduling/track switching, curriculum search/workspace/tabs, projects and evidence, practice checkpoints, resources, saved items, notes, analytics, settings, auth states, backup, offline, and cross-device restoration on desktop/mobile.

Genuine populated screenshots include 30 pre-existing populated desktop/mobile captures plus final required additions:

- `populated-sync-failure-desktop.png`
- `populated-sync-failure-mobile.png`
- `populated-sync-recovered-desktop.png`
- `populated-sync-recovered-mobile.png`
- `completed-roadmap-desktop.png`
- `completed-roadmap-mobile.png`
- `completed-dashboard-desktop.png`
- `completed-dashboard-mobile.png`

Completed-roadmap capture seeded an isolated IndexedDB fixture for the disposable test account, verified 360/360 unique canonical lesson completions, and produced four screenshots without page errors. Evidence: `reports/ui-review/completed-roadmap-capture.log`.

## 8. Accessibility

PASS within automated evidence. The accessibility specs passed on Chromium, Firefox, and WebKit in the final 195-test suite. Coverage includes critical/serious axe violations in dark and light themes, keyboard focus, form labels, and operability. Human assistive-technology review was not performed and remains a non-automated limitation, not a failed automated requirement.

## 9. Performance

PASS with documented limitations.

PASS with documented limitations after a controlled baseline-versus-candidate benchmark.

The earlier candidate-release timings were not equivalent to the older baseline/candidate-final numbers: they were cold runs taken at different times. A controlled comparison was therefore run against the exact production baseline `71462a2e8f316573f0e7674002b7923c983ca208` in a detached worktree, serving baseline and candidate standalone Next 16.4.6 builds on ports 3391/3390 with the same Windows host, Node 24.19.0, Chromium/auth state, localhost test database, cloud fixture, measurement script, fresh browser context per sample, blocked service workers, and alternating runs. Evidence: `reports/ui-review/devin-controlled-performance-summary.txt` and `perf-{baseline,candidate-*}-r*.json`.

| Route / median | Baseline controlled (n=9) | Final candidate (n=3) | Assessment |
|---|---:|---:|---|
| `/dashboard` content-ready | 324 ms | 335 ms | +11 ms; no release-blocking regression |
| `/dashboard` LCP | 272 ms | 280 ms | +8 ms |
| `/dashboard` encoded JS | 289,453 B | 290,007 B | +0.2% |
| `/roadmap` content-ready | 440 ms | 544 ms | +104 ms after fix; acceptable residual delta |
| `/roadmap` LCP | 120 ms | 132 ms | +12 ms |
| `/roadmap` CLS | 0.1856 | 0.1855 | not candidate-specific; baseline shows the same range |
| `/roadmap` encoded JS | 298,942 B | 301,831 B | +1.0% |
| `/curriculum` content-ready | 212 ms | 232 ms | +20 ms |
| `/curriculum` LCP | 144 ms | 172 ms | +28 ms |
| `/curriculum` encoded JS | 231,442 B | 279,684 B | +20.8%, justified below |
| IndexedDB first open | 4–11 ms | 1–2 ms | no regression |

A genuine roadmap readiness defect was confirmed before the fix: the candidate median was 1,591 ms versus the same-run baseline median of 1,012 ms. The cause was a duplicated concurrent first read in `useAllLessonProgress` (direct repository read plus an immediately subscribed `liveQuery` read) while roadmap rendering was also gated on progress. The direct read now completes first and the `liveQuery` subscription starts afterward, preserving the WebKit/non-liveQuery fallback without competing IndexedDB reads. After the fix and a read-only roadmap snapshot split, final candidate roadmap readiness is 544 ms under controlled conditions.

The remaining curriculum bundle increase is intentional feature cost, not accidental bundle bloat: `/curriculum` now reads a validated local roadmap snapshot to support “Jump to My Phase” and corrected continuation. The initial implementation pulled the full roadmap mutation/store/scheduler path; it was split into `src/lib/roadmap/store-core.ts`, `src/lib/roadmap/next-action.ts`, and `src/hooks/useRoadmapSnapshot.ts` so read-only consumers do not import mutation actions. The residual ~48 KB is primarily the validated roadmap snapshot/Zod path and is accepted for the feature.

Roadmap CLS is not a confirmed candidate regression: the same 0.185x range occurs in the controlled baseline (median 0.1856) and candidate (0.1855). Dashboard/curriculum CLS remains effectively unchanged. Hosted field performance/Lighthouse equivalence remains a limitation, not a measured failure.

## 10. Security, privacy, and dependency findings

PASS with documented advisories.

- Production audit: **0 vulnerabilities**.
- Full audit with the release lockfile: **4 moderate development-chain advisories** in `drizzle-kit -> @esbuild-kit -> esbuild`; no production package is affected, and both direct versions are already current compatible releases. Evidence: isolated worktree `audit-full-candidate-lock.log` and `reports/ui-review/devin-audit-full-release.json`.
- Lockfile decision: baseline `package-lock.json` isolated `npm ci` produced **11 moderate dev advisories** because the remediated `@typescript-eslint`/`minimatch` tree regressed. The candidate lockfile isolated `npm ci` produced the verified **4 moderate dev-only esbuild advisories** and **0 production vulnerabilities**. `package-lock.json` is therefore included in the release.
- Sync API requires a real server session; it does not trust client-supplied user IDs.
- Account isolation is verified by the cross-device suite and database integration tests.
- Public portfolio privacy tests passed, including unpublished-portfolio 404/no existence leak and private-by-default settings.
- Changed-file credential scan found no credential/token assignments. `.env`, auth states, and Playwright artifacts remain ignored.
- No production learner data, credentials, or destructive operations were used.

## 11. Compatibility and resource audit

PASS with documented resource-link uncertainty.

- Older queue rows/backups remain compatible because `sequence` is optional and missing values sort by `createdAt`/id fallback.
- Export/import validation and restore tests pass.
- Resource audit dry run: 133 reachable, 7 partially verified, 12 unknown. Unknown entries were primarily GitHub API 403 rate-limit outcomes; no educational links were silently removed. Evidence: `reports/ui-review/devin-resource-audit-dryrun.log`.

## 12. Exact change inventory

The refreshed inventory is `reports/ui-review/devin-release-file-inventory.txt`; controlled status/diff artifacts are `devin-final-git-status-controlled.txt`, `devin-final-git-diff-names-controlled.txt`, and `devin-final-git-diff-stat-controlled.txt`. At this checkpoint there are 82 modified tracked files and 11 untracked project files.

Proposed release files are all 82 modified tracked files, including the security-verified `package-lock.json`, plus these 10 untracked files:

- `.github/copilot-instructions.md`
- `DEVIN_PROGRESS.md`
- `LEARNING_IMPROVEMENT_REVIEW.md`
- `e2e/learning-continuity-sync.spec.ts`
- `src/hooks/useRoadmapSnapshot.ts`
- `src/lib/roadmap/next-action.ts`
- `src/lib/roadmap/store-core.ts`
- `src/test/learning-continuity.test.tsx`
- `src/test/loading-recovery.test.tsx`
- `src/test/sync-queue-concurrency.test.ts`

Excluded artifacts:

- `COPILOT_PROGRESS.md`: obsolete handover status note; keep locally if wanted, but do not include in the release commit.
- `reports/`, `playwright/.auth/`, `.env*`, `.next/`, `node_modules/`, screenshots/logs/auth state/database dumps: correctly ignored and absent from the proposed release.

High-risk implementation files reviewed include `src/lib/progress/sync/coordinator.ts`, `src/lib/progress/sync-queue.ts`, `src/lib/progress/db.ts`, `src/lib/progress/merge.ts`, `src/lib/progress/conflicts.ts`, `src/lib/progress/export-import.ts`, repositories under `src/lib/progress/repositories/`, `src/lib/assessments/attempts.ts`, `src/hooks/useProgressOverview.ts`, `src/hooks/useRoadmapSnapshot.ts`, and `src/lib/roadmap/store-core.ts`.

## 13. Remaining limitations and manual actions

- BLOCKED: authenticated production acceptance has not been performed. It requires an explicitly authorized candidate deployment and the designated disposable Google account only — never the primary account.
- NOT TESTED: human screen-reader/assistive-technology review beyond the automated browser accessibility suite.
- NOT TESTED: hosted field performance/Lighthouse comparison under identical authenticated cloud data.
- Documented limitation: 12 resource audit URLs remained unknown mostly because GitHub returned rate-limit 403s; related reachable docs were assessed.
- Documented warning: Next.js reports `middleware` convention deprecation; it is a warning only and did not block the production build.

Required consolidated owner actions before release:

1. Review/authorize the uncommitted candidate and explicitly approve commit/push/deployment.
2. Deploy the approved candidate to an isolated preview/staging environment.
3. Sign in to the preview with only the designated disposable Google account.
4. Perform smoke verification of dashboard, one lesson mutation, settings Sync now, cross-device or fresh-context restore, and backup/export.
5. Only after successful acceptance, authorize production promotion.

## 14. Proposed commit and PR

Proposed branch: `codex/learning-continuity` → PR into `main`. Do not push until explicitly authorized. Vercel must be allowed to build the branch only as a Preview; `main` remains the production trigger.

Proposed staging set:

```powershell
$releaseFiles = @(
  '.github/copilot-instructions.md', 'AGENTS.md', 'DEVIN_PROGRESS.md',
  'LEARNING_IMPROVEMENT_REVIEW.md', 'package-lock.json', 'package.json',
  'playwright.config.ts',
  'e2e/accessibility.spec.ts', 'e2e/learning-continuity-sync.spec.ts',
  'e2e/navigation.spec.ts', 'e2e/portfolio.spec.ts', 'e2e/progress.spec.ts',
  'e2e/projects.spec.ts', 'e2e/roadmap-new-learner.spec.ts', 'e2e/sync.spec.ts',
  'scripts/run-e2e.cjs', 'scripts/start-playwright-server.cjs',
  'src/app/api/portfolio/public/[username]/route.ts',
  'src/app/api/roadmap/placement/route.ts', 'src/app/api/v1/phases/route.ts',
  'src/app/api/v1/stream/[phaseSlug]/[lessonSlug]/route.ts',
  'src/app/curriculum/[phaseSlug]/[lessonSlug]/page.tsx',
  'src/app/dashboard/page.tsx', 'src/app/error.tsx',
  'src/app/portfolio/[username]/page.tsx', 'src/app/settings/page.tsx',
  'src/app/settings/settings-workspace.tsx',
  'src/components/curriculum/curriculum-explorer-client.tsx',
  'src/components/curriculum/lesson-progress-controls.tsx',
  'src/components/curriculum/notes-workspace.tsx',
  'src/components/resources/resource-card.tsx',
  'src/components/resources/resource-list.tsx',
  'src/components/roadmap/reschedule-dialog.tsx',
  'src/components/roadmap/roadmap-page-client.tsx',
  'src/components/roadmap/roadmap-settings-dialog.tsx',
  'src/components/roadmap/roadmap-summary-card.tsx',
  'src/components/roadmap/week-timeline.tsx',
  'src/components/sync-status-badge.tsx', 'src/db/migrate.ts',
  'src/hooks/useBookmarks.ts', 'src/hooks/useLearnerStats.ts',
  'src/hooks/useLessonProgress.ts', 'src/hooks/useNotes.ts',
  'src/hooks/useProgressOverview.ts', 'src/hooks/useRoadmap.ts',
  'src/hooks/useRoadmapSettings.ts', 'src/hooks/useRoadmapSnapshot.ts',
  'src/hooks/useSyncStatus.ts',
  'src/lib/analytics/achievements.ts', 'src/lib/analytics/curriculum.ts',
  'src/lib/analytics/skills.ts', 'src/lib/assessments/attempts.ts',
  'src/lib/progress/conflicts.ts', 'src/lib/progress/db.ts',
  'src/lib/progress/export-import.ts', 'src/lib/progress/merge.ts',
  'src/lib/progress/repositories/bookmarks.ts',
  'src/lib/progress/repositories/lesson-progress.ts',
  'src/lib/progress/repositories/notes.ts',
  'src/lib/progress/repositories/project-evidence.ts',
  'src/lib/progress/repositories/project-progress.ts',
  'src/lib/progress/repositories/project-self-assessment.ts',
  'src/lib/progress/repositories/quiz-attempts.ts',
  'src/lib/progress/repositories/resource-progress.ts',
  'src/lib/progress/repositories/review-history.ts',
  'src/lib/progress/repositories/roadmap-state.ts',
  'src/lib/progress/repositories/study-sessions.ts',
  'src/lib/progress/sync-queue.ts', 'src/lib/progress/sync/client.ts',
  'src/lib/progress/sync/coordinator.ts', 'src/lib/roadmap/graph.ts',
  'src/lib/roadmap/next-action.ts', 'src/lib/roadmap/progress.ts',
  'src/lib/roadmap/rescheduler.ts', 'src/lib/roadmap/scheduler.ts',
  'src/lib/roadmap/store-core.ts', 'src/lib/roadmap/store.ts',
  'src/lib/stores/theme-store.ts', 'src/middleware.ts',
  'src/scripts/validate-full.ts', 'src/scripts/validate.ts',
  'src/styles/design-tokens.css', 'src/test/analytics-core.test.ts',
  'src/test/analytics-skills.test.ts', 'src/test/learning-continuity.test.tsx',
  'src/test/lesson-progress-hydration.test.tsx',
  'src/test/loading-recovery.test.tsx', 'src/test/progress-export-import.test.ts',
  'src/test/progress-sync-api.test.ts', 'src/test/progress-sync-coordinator.test.ts',
  'src/test/roadmap-skills.test.ts', 'src/test/sync-queue-concurrency.test.ts'
)
git add -- $releaseFiles
```

This intentionally excludes only `COPILOT_PROGRESS.md`; the verified `package-lock.json` is included.

Proposed commit message:

```text
feat: harden learning continuity and cloud synchronization

Preserve learner progress across sessions and devices by correcting canonical
progress identity, roadmap continuation, atomic local mutation/queue commits,
committed-queue scheduling, recovery handling, and release verification.

Generated with [Devin](https://devin.ai)

Co-Authored-By: Devin <158243242+devin-ai-integration[bot]@users.noreply.github.com>
```

Proposed PR description:

```markdown
## Summary
- Correct canonical lesson progress, analytics, roadmap continuation, and learning recovery behavior.
- Make local learner mutations and sync queue writes atomic, preserve mutation identity/order, and schedule synchronization only after IndexedDB commits.
- Harden sync recovery, account isolation, backup/import compatibility, E2E readiness, and production-build validation.
- Split read-only roadmap snapshot loading from mutation paths to address the measured performance regression.

## Verification
- `validate:full`: PASS (`devin-validators-final3.log`)
- Vitest: 62/62 files, 500/500 tests
- Playwright: 195 passed, 0 failed, 2 intentional skips
- Production build: PASS, 47 pages
- Production dependency audit: 0 vulnerabilities
- Controlled baseline-vs-candidate benchmark: `devin-controlled-performance-summary.txt`

## Test plan
- [ ] Review staged file inventory includes the verified lockfile and excludes `COPILOT_PROGRESS.md`, auth state, `.env*`, reports, and generated artifacts.
- [ ] Confirm Vercel builds this branch as Preview only.
- [ ] Run disposable-account staging acceptance checklist.
- [ ] Promote only after owner approval.
```

## 15. Isolated staging deployment procedure

Prepare but do not execute until authorized:

1. Create the commit and push `codex/learning-continuity`; open the PR to `main`.
2. Confirm GitHub/Vercel checks run on the PR and Vercel creates a Preview deployment only. Do not run `vercel --prod`.
3. Create/select a stable staging alias for the preview, for example `ai-engineer-os-staging.<team>.vercel.app`, so OAuth redirect URLs do not change per deployment.
4. Provision an isolated staging PostgreSQL database/branch. It must not be the production `DATABASE_URL`. Apply migrations with `npm run db:migrate` only while `DATABASE_URL` explicitly points to the staging database.
5. Configure Preview-scoped Vercel environment variables:
   - `DATABASE_URL`: staging database only.
   - `AUTH_SECRET`: new random value, at least 32 bytes; do not reuse production/local secrets.
   - `AUTH_URL`: stable staging URL.
   - `AUTH_TRUST_HOST`: `true` for preview deployment behavior.
   - `AUTH_GOOGLE_ID` / `AUTH_GOOGLE_SECRET`: OAuth client allowed for the disposable account and the staging redirect `https://<staging-host>/api/auth/callback/google`.
   - `AUTH_GITHUB_ID` / `AUTH_GITHUB_SECRET`: omit unless explicitly needed.
   - `MCP_ALLOWED_ORIGINS`: staging origin only if MCP testing is required.
   - `YOUTUBE_API_KEY`: optional staging key only if resource-preview testing is required.
6. Redeploy the Preview after environment changes and verify `/api/version`, `/api/auth/status`, dashboard, sign-in, and sync endpoints on the staging URL.
7. Use only the designated disposable Google account. Do not seed, copy, export, or mutate production learner data.

## 16. Disposable-account authenticated acceptance checklist

On the isolated staging deployment only:

1. Sign in with the designated disposable Google account.
2. Confirm the dashboard loads without console/page errors.
3. Confirm an existing staging roadmap restores, or create a new controlled staging roadmap through onboarding.
4. Verify Continue Learning points to the expected first unfinished canonical lesson.
5. Verify curriculum progress and phase status reflect the staged fixture.
6. Complete one disposable lesson and confirm the completion persists after reload.
7. Add a note and confirm it persists after reload.
8. Open Settings → Sync and select Sync now.
9. Confirm the request succeeds and receives a server acknowledgement (no fabricated success).
10. Confirm `lastSuccessfulSync` and the badge update to the real acknowledged timestamp.
11. Open a fresh browser profile/context, sign in as the same disposable account, and restore roadmap/progress/note state.
12. Export a backup and verify the file downloads and contains only the disposable account data.
13. Log out, sign back in, and confirm the session and restored data remain valid.

Stop on the first failure; capture URL, timestamp, console errors, network response codes, and the disposable account ID. Do not retry against production.

## 17. Production promotion, monitoring, and rollback

Promotion prerequisites:

- Owner approves the exact commit and PR.
- Required GitHub checks pass.
- Preview build succeeds and staging acceptance completes without blocker/critical defects.
- Production environment variables already point to the production database and production OAuth client; never copy staging values.
- Rollback target remains `71462a2e8f316573f0e7674002b7923c983ca208`.

Promotion procedure:

1. Merge the approved PR to `main` through the normal reviewed flow.
2. Let the existing production Vercel trigger deploy; do not manually force production.
3. Verify deployment commit equals the approved merge commit.
4. Smoke-test production without mutating learner records: `/api/version`, `/api/health/ready`, dashboard unauthenticated/auth state, OAuth sign-in availability, curriculum navigation, and sync endpoint authentication response.
5. Monitor Vercel runtime/build logs, HTTP 5xx rate, `/api/sync/v1` failures, authentication errors, and learner-visible reports for at least the initial release window.

Rollback triggers:

- production build/runtime outage or critical route failure;
- authentication or account-isolation failure;
- sync acknowledgement failures, queue growth, or data mismatch;
- confirmed learner progress corruption/loss;
- release-blocking performance or accessibility regression.

Rollback procedure:

1. Use normal Vercel rollback to the previous production deployment at `71462a2e8f316573f0e7674002b7923c983ca208`, or create a reviewed git revert of the release merge and redeploy.
2. Preserve all PostgreSQL learner rows and browser IndexedDB data. Never delete learner records or reset client storage as a rollback mechanism.
3. After rollback, verify auth, dashboard, sync status, and production error logs.
4. Keep the failed candidate artifacts and logs for diagnosis; do not force-push or rewrite the release branch.

## 18. Final independent audit and verdict

Senior-engineering/security/QA review found the last confirmed release blockers and fixed them. Final evidence shows the corrected candidate satisfies all independently executable local release checks. At the time of that local audit, no commit, push, merge, deployment, production learner-data mutation, or destructive Git/database operation had been performed.

Final verdict: **BLOCKED - MANUAL AUTHENTICATION REQUIRED**

## 19. Conditional staging release execution

The owner subsequently authorized commit, branch push, PR creation, and isolated Vercel Preview deployment only.

- Final pre-commit staged fingerprint: `87461e8e6357d8234b925b7f4f904a0a27d09d41170fe962f27d0ad293d82fb6`.
- Release commit: `ba7e7f88f0ea445e9ca7e9d0d6c529b6bd6cb274`.
- Branch: `codex/learning-continuity`.
- PR: https://github.com/khrish11/AI-ENGINEER/pull/15 targeting `main`; not merged and auto-merge not enabled.
- Hosted checks passed on the release commit: `validate`, `e2e`, dependency `audit`, Vercel Preview, Vercel Preview Comments, and Devin Review.
- Ready Preview deployment: `dpl_AUR2kU1HpmnKjx8FgcFXfLfvCxzq` at `https://ai-engineer-lyaoqutdy-girishs-projects-b67cdbb2.vercel.app`.
- Stable branch Preview URL: `https://ai-engineer-os-git-codex-learn-88a22f-girishs-projects-b67cdbb2.vercel.app`.
- Preview database: isolated empty Neon database `ai_engineer_preview` in non-production project `purple-voice-49313085`; migrated and seeded with 20 phases, 542 canonical lessons, 152 resources, and 299 lesson-resource mappings. Before acceptance it contained 0 users and 0 learner-progress rows.
- Preview environment variables are Preview-scoped for `DATABASE_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST`, and `AUTH_URL`; production database/auth variables remain separate Production-only entries.
- Hosted unauthenticated verification passed: health endpoints 200, phase API returns all 20 phases, sign-in-gated routes render, no Vercel runtime errors were reported.
- Manual acceptance blocker: no separate Google OAuth client is configured for Preview, so `/api/auth/status` reports `configured:false` and `providers:[]`. Production Google OAuth credentials were not copied. Configure a staging OAuth client and its redirect URI before disposable-account acceptance.

Production promotion remains prohibited until the owner gives separate explicit production-release authorization after successful isolated acceptance.

## Staging acceptance addendum — 2026-12-15

A genuine release-blocking defect was found only in a fresh browser: cloud restoration restored the roadmap/note/completion, but Continue Learning initially returned to the completed first lesson. The cloud lesson row omitted local routing metadata. Commit `2cba2f6bad89e732adf80894a3289975c2b7cf44` preserves lesson title/href/phase metadata in server sync metadata and restore paths, with a PostgreSQL round-trip regression test.

Focused verification passed (4/4 sync API tests, 59/59 sync/merge/concurrency tests, typecheck, lint, production build). Final hosted checks are green: validate, e2e, audit, Vercel, Preview Comments, and Devin Review.

Final fresh-profile restoration passed without reload. Evidence files: `reports/ui-review/staging-final-fresh-context-evidence.json` and `.png`. Continue Learning is `/curriculum/00-setup-and-tooling/02-git-and-collaboration?tab=read`; cloud/local/server state agree on 81 roadmap weeks, one completed lesson, the exact acceptance note, and a drained queue.

All staging mutations remained in the isolated Preview database/account. PR #15 remains unmerged; production remains unpromoted and unchanged.

## 20. PR #15 review-resolution and repository-independence release audit — 2026-12-15

### Review-thread retrieval and deduplication

A UTF-8 GitHub GraphQL enumeration at the pre-cleanup head found 24 review threads, of which 23 were unresolved. They collapse into 18 distinct findings because Devin Review, Codex, and Qodo independently reported overlapping defects. No finding was dismissed merely because hosted checks were green.

| Distinct finding | GitHub threads | Classification | Resolution evidence |
|---|---:|---|---|
| Empty-queue backup restore discarded regenerated uploads | `D9mMj`, `D9oPP` | CONFIRMED DEFECT | Replace import now reconciles generated and exported queue rows by entity, preserving imported mutation identities while retaining generated uploads for restored records. Covered by fully-synced-backup restore regressions in `progress-export-import.test.ts`. |
| Transient auth-status outages stopped synchronization | `D9mMv`, `D9oWg`, `D9pWj` | CONFIRMED DEFECT | Strict sync auth reads distinguish transport/5xx failures from confirmed sign-out; transient failures use bounded retry and do not demote the local account. Covered by coordinator recovery tests. |
| Cross-tab duplicate uploads could overwrite newer roadmaps | `D9oMn` | CONFIRMED DEFECT | Web Locks serialize same-origin queue draining; PostgreSQL roadmap writes are transaction-scoped, serialized, and revision protected. Covered by stale-roadmap integration regression. |
| Account mismatch trapped Settings without recovery | `D9oUb`, `D9pXE` | CONFIRMED DEFECT | Reconciliation returns a handled mismatch result; Settings settles loading, displays live session state, shows an actionable mismatch warning, and keeps Sign out available. Upload remains blocked. |
| Continue Learning recommended manually excluded lessons | `D9oZB` | CONFIRMED DEFECT | Next-action selection now filters configured exclusions. Covered by experience regression tests. |
| Optional enrichment resources blocked completion | `D9obd` | CONFIRMED DEFECT | A shared role predicate treats only primary/prerequisite resources as required and uses the same rule for grouping and completion availability. Covered by regression tests. |
| Integration tests could target an unsafe database URL | `D9odQ` | CONFIRMED DEFECT | Test database bootstrap now fails closed unless the target is an approved localhost/test database. |
| Backup ownership/mutations could synchronize to the wrong account | `D9pWS` | CONFIRMED DEFECT | Ownerless or mismatched queue rows are not activated; genuine restored records are re-queued for the verified destination account. Malformed queue rows are filtered. Covered by ownership and malformed-queue regressions. |
| Account switches during in-flight synchronization could misroute uploads | `D9pWZ` | CONFIRMED DEFECT | Sync batches bind stable `accountUserId` plus normalized email and the server compares them to the authenticated account before persisting. Covered by a 401 account-mismatch integration regression. |
| Device reset retained the prior account association | `D9pW7` | CONFIRMED DEFECT | Reset clears the local account email/authenticated association and account-scoped sync metadata while preserving the export/reset recovery contract. Covered by export/import reset assertions. |
| Invalid backup mutations could block all sync work | `D9pWt` | CONFIRMED DEFECT | Restored queue rows must satisfy the executable transport schema; invalid rows are excluded while valid restored entities are re-queued. Covered by malformed-owner-verified queue regression. |
| Queue sequence allocation scanned/deserialized growing queues | `D9pXK` | CONFIRMED DEFECT | Dexie schema version 7 indexes `sequence`; allocation uses a bounded indexed maximum lookup rather than deserializing all queue payloads. Ordering remains monotonic. |
| Damaged roadmap state hid the curriculum catalog | `D9pXQ` | CONFIRMED DEFECT | Curriculum browsing renders independently usable catalog data and treats roadmap recovery as nonblocking. Covered by experience regression tests. |
| Malformed portfolio URLs could throw in middleware | `D9pXU` | CONFIRMED DEFECT | Middleware no longer decodes usernames or queries the database; portfolio routing/page validation handles invalid paths normally. |
| Portfolio middleware performed redundant database work | `D9pXb` | CONFIRMED DEFECT | The middleware now only applies no-store headers; publication lookup remains consolidated in the route/rendering layer. |
| Missing portfolios lost application recovery links | `D9pXh` | CONFIRMED DEFECT | Framework-rendered portfolio not-found flow is preserved instead of a plain middleware 404. |
| Saved light mode caused hydration mismatch | `D9pXr` | CONFIRMED DEFECT | Server and first client store snapshots are identical; persisted preferences rehydrate after hydration. |
| Overlapping lesson syncs lost metadata | `PRRT_kwDOVTdbJc7EN_oA` | CONFIRMED DEFECT | Lesson writes now occur in PostgreSQL transactions with per-user/per-lesson advisory locks and coalesce metadata rather than replacing it with stale null values. Covered by overlapping-request PostgreSQL regression. |
| Cloud restore skipped metadata on existing local lessons | `PRRT_kwDOVTdbJc7EN_pH` | CONFIRMED DEFECT | Cloud metadata fills missing local title/href/phase fields without overwriting valid local values. Covered by merge regression. |

Totals: **23 unresolved threads reviewed; 18 distinct findings; 18 confirmed defects; 0 false positives; 0 accepted release-blocking limitations; 5 duplicate thread instances**. All 18 confirmed defects have targeted implementation and regression evidence in the candidate. Dependency audit retains only moderate development-only transitive `esbuild` advisories through `drizzle-kit`; production audit reports zero vulnerabilities. This is an accepted non-blocking development dependency limitation because the vulnerable development-server behavior is not shipped in the production runtime and remediation currently requires a breaking `drizzle-kit` downgrade/upgrade path outside the scoped corrective release.

### Repository-independence report

Original curriculum source identified: `rohitg00/ai-engineering-from-scratch`, authored by Rohit Ghumare, MIT licensed, pinned revision `c81651a83aff5f7bf307ffe4392f0d97f3b27ad6`.

Initial inventory found active references in README/documentation, curriculum chrome and footers, CI checkouts, importer defaults, API attribution links, project metadata, E2E assertions, resource-provider identity, roadmap/specification text, environment examples, and vendored lesson examples. The repository itself had no configured upstream Git remote; only `origin` (`khrish11/AI-ENGINEER`) is active.

Implemented independence changes:

- Added `curriculum/pinned-snapshot.tar.xz`, a repository-owned compressed pinned curriculum snapshot containing 20 phases and 542 lesson directories, plus automatic extraction into the ignored local `curriculum/pinned/phases` cache.
- Removed live external repository checkouts from CI; validation and E2E now extract and use `./curriculum/pinned`.
- Changed importer defaults and `.env.example` to the pinned local snapshot. The remaining upstream URL in importer/database metadata is factual immutable provenance, not a runtime dependency.
- Removed active user-facing upstream repository/profile promotional links from the entrance footer, curriculum footers, API attribution objects, README, and documentation.
- Replaced owner-specific examples inside vendored lessons with neutral learner examples and removed a personal machine path from a binary-analysis fixture.
- Replaced an upstream project `sourceUrl` with independent provenance wording and extended the project-source schema with `curriculum`.
- Preserved the owner repository `https://github.com/khrish11/AI-ENGINEER` and did not rewrite Git history, alter authorship, remove the fork relationship, or delete historical evidence artifacts.

Required legal attribution retained: `THIRD_PARTY_NOTICES.md` contains the upstream project name, author, copyright, and complete MIT license text. `curriculum/pinned/NOTICE.md` records provenance and points to those notices. Runtime/API attribution continues to name the author/license because the MIT license requires copyright and permission notices to accompany substantial copied curriculum content. These are intentionally retained legal/provenance references, not promotional dependencies.

Final active-project scan results: remaining exact owner/upstream references are limited to `THIRD_PARTY_NOTICES.md`, `curriculum/pinned/NOTICE.md`, runtime attribution metadata, importer provenance constants, and API documentation examples. No active navigation/footer promotional link, CI checkout, runtime fetch dependency, owner-profile reference, or upstream branding dependency remains. Historical artifacts under `reports/` and `.cloud-attachments/` are preserved as immutable evidence and do not affect the active application.

Learner-data compatibility: canonical lesson keys, directory names, immutable curriculum identity inputs, roadmap occurrences, notes, bookmarks, resource IDs, and synchronization keys are unchanged. `curriculum:identity-audit` reports 542 occurrences, 542 canonical lessons, no duplicate canonical identities, and no missing canonical keys. A pinned-snapshot extraction and import into the isolated localhost test database succeeded idempotently with 20 phases, 542 lessons, 2087 quizzes, and 1364 code files. Editing explanatory examples changes revision content hashes but not canonical identity inputs; existing learner progress remains keyed to stable canonical lesson records.


## Final PR review resolution and repository-independence checkpoint — 2026-12-15

Final implementation candidate before this documentation checkpoint: `4344e0da02c2dadafd220d54a3636b7da67a81cd` on `codex/learning-continuity`.

### Review-thread disposition

All 23 GitHub review threads were inspected, answered with thread-specific evidence, and resolved. They collapse into 18 distinct findings and 5 duplicate/related instances: 17 confirmed defects were fixed; 1 performance concern was classified as an accepted non-blocking limitation after mitigation. No false positives and no unfixed release-blocking findings remain. Major fixes cover cross-tab/stale roadmap protection, backup queue restoration and ownership, account-switch isolation, transient auth recovery, concurrent lesson metadata persistence, cloud metadata restoration, excluded-lesson continuation, required-vs-optional resources, malformed portfolio routing and recovery, curriculum resilience, theme hydration, queue indexing, and integration-test database safety.

### Final verification evidence

- Full Vitest regression: **63 files / 512 tests passed**.
- PostgreSQL synchronization integration coverage included overlapping lesson metadata, stale roadmap revision, and account-mismatch regressions.
- Typecheck: pass. Lint: pass. Validators: resources, roadmap, projects, assessments, and MCP all pass.
- Production build: pass using the Next.js 16 `proxy` convention.
- Focused portfolio Playwright: **4/4 passed**, including publish/unpublish eventual 404.
- Hosted checks on `4344e0da02c2dadafd220d54a3636b7da67a81cd`: `validate`, `e2e`, `audit`, `Devin Review`, `Vercel`, and `Vercel Preview Comments` all pass.
- Production dependency audit: zero vulnerabilities. Development audit retains four moderate esbuild advisories through drizzle-kit; the advertised forced fix is a breaking downgrade and was not applied.
- Credential scan hits were reviewed as localhost test passwords, documented placeholders, or synthetic curriculum examples; no real credential was identified.

### Repository independence

The application no longer depends on a live external curriculum repository. The distributable source of truth is `curriculum/pinned-snapshot.tar.xz` (SHA-256 `15bcdf7d3b8df6a0d33ec9256c5c8b6aff166b5fba2a9224fef47df3fdf0d535`), automatically extracted to the ignored local `curriculum/pinned/phases` cache. Active promotional references, owner-profile links, upstream branding, and personal examples were removed. The final scan found only legally required provenance/attribution in `THIRD_PARTY_NOTICES.md`, pinned-curriculum notices, curriculum importer/service metadata, API documentation, and this report. Those references are retained because the adapted curriculum is MIT licensed and attribution/copyright must be preserved. No Git history or fork metadata was rewritten.

### Isolated Preview acceptance

Vercel deployment `dpl_2gVopF5z5Ub5EfuYYVjAWXzhF6GY` for commit `4344e0da02c2dadafd220d54a3636b7da67a81cd` is READY on the isolated Preview project. Health endpoints passed. Authenticated disposable-account acceptance passed in the isolated browser context: the designated disposable acceptance account, dashboard loaded, sync status `Synced`, 81 roadmap weeks restored, one completed Dev Environment lesson, the acceptance note present locally and on the server, zero queue rows/pending mutations, and Continue Learning correctly targeted `/curriculum/00-setup-and-tooling/02-git-and-collaboration?tab=read`. Evidence: `reports/ui-review/staging-final-fresh-context-evidence.json`.

### Production compatibility, release, and rollback

The changes are backward-compatible with the production schema: lesson metadata uses the existing JSONB column, roadmap protection is transactional application logic, and account ownership fields are protocol validation inputs. No production learner-data deletion or destructive migration is required. Release procedure: owner reviews PR #15, merges the final head, allows the normal production deployment, then verifies health, authentication, dashboard, curriculum, sync, and portfolio smoke checks. Rollback procedure: use Vercel rollback to the production baseline deployment/commit `71462a2e8f316573f0e7674002b7923c983ca208` or a reviewed git revert; do not delete learner data. Production promotion remains unauthorized until the owner explicitly approves it.

### Final verification evidence

- Full Vitest regression: **63 files / 512 tests passed**.
- PostgreSQL synchronization integration coverage included overlapping lesson metadata, stale roadmap revision, and account-mismatch regressions.
- Typecheck: pass. Lint: pass. Validators: resources, roadmap, projects, assessments, and MCP all pass.
- Production build: pass using the Next.js 16 `proxy` convention.
- Focused portfolio Playwright: **4/4 passed**, including publish/unpublish eventual 404.
- Hosted checks on `4344e0da02c2dadafd220d54a3636b7da67a81cd`: `validate`, `e2e`, `audit`, `Devin Review`, `Vercel`, and `Vercel Preview Comments` all pass.
- Production dependency audit: zero vulnerabilities. Development audit retains four moderate esbuild advisories through drizzle-kit; the advertised forced fix is a breaking downgrade and was not applied.
- Credential scan hits were reviewed as localhost test passwords, documented placeholders, or synthetic curriculum examples; no real credential was identified.

### Repository independence

The application no longer depends on a live external curriculum repository. The distributable source of truth is `curriculum/pinned-snapshot.tar.xz` (SHA-256 `15bcdf7d3b8df6a0d33ec9256c5c8b6aff166b5fba2a9224fef47df3fdf0d535`), automatically extracted to the ignored local `curriculum/pinned/phases` cache. Active promotional references, owner-profile links, upstream branding, and personal examples were removed. The final scan found only legally required provenance/attribution in `THIRD_PARTY_NOTICES.md`, pinned-curriculum notices, curriculum importer/service metadata, API documentation, and this report. Those references are retained because the adapted curriculum is MIT licensed and attribution/copyright must be preserved. No Git history or fork metadata was rewritten.

### Isolated Preview acceptance

Vercel deployment `dpl_2gVopF5z5Ub5EfuYYVjAWXzhF6GY` for commit `4344e0da02c2dadafd220d54a3636b7da67a81cd` is READY on the isolated Preview project. Health endpoints passed. Authenticated disposable-account acceptance passed in the isolated browser context: the designated disposable acceptance account, dashboard loaded, sync status `Synced`, 81 roadmap weeks restored, one completed Dev Environment lesson, the acceptance note present locally and on the server, zero queue rows/pending mutations, and Continue Learning correctly targeted `/curriculum/00-setup-and-tooling/02-git-and-collaboration?tab=read`. Evidence: `reports/ui-review/staging-final-fresh-context-evidence.json`.

### Production compatibility, release, and rollback

The changes are backward-compatible with the production schema: lesson metadata uses the existing JSONB column, roadmap protection is transactional application logic, and account ownership fields are protocol validation inputs. No production learner-data deletion or destructive migration is required. Release procedure: owner reviews PR #15, merges the final head, allows the normal production deployment, then verifies health, authentication, dashboard, curriculum, sync, and portfolio smoke checks. Rollback procedure: use Vercel rollback to the production baseline deployment/commit `71462a2e8f316573f0e7674002b7923c983ca208` or a reviewed git revert; do not delete learner data. Production promotion remains unauthorized until the owner explicitly approves it.


## Final candidate and hosted-E2E resolution — 2026-12-15

Final head: `54be2fa7837722cf7ac063dfd2d5db96540526b1` on `codex/learning-continuity` (PR #15).

### Additional fixes after the documentation checkpoint

- `1e1fe5dca6a4cdf79b9fee94ba0a6d80586d9dc1`: fixed three Devin Review findings on restored mutations — roadmap revision loss after restore, oversized restored sync queue, and deleted bookmarks restored as updates. Threads replied to and resolved.
- `9dc1fb1bec62d73b016848ec7844317d1d6dba7a`: redacted the disposable acceptance identity from documentation (Devin Review security threads resolved).
- `54be2fa7837722cf7ac063dfd2d5db96540526b1`: fixed the last two hosted E2E failures.
  - Pending sync mutation after note save: `useNotes.save()` now cancels the 800ms debounced autosave timer, and `notes.upsert()` is idempotent — identical content/metadata returns the existing record without bumping revisions or re-enqueueing a mutation. Previously the autosave fired a second identical upsert during the manual upload, bumping `mutationId` mid-flight and leaving one pending row after acknowledgement.
  - Light-theme axe contrast: `ThemeProvider` wraps the dark/light class toggle with a `theme-switching` class on `<html>` plus a forced reflow; `globals.css` disables all transitions during the flip so axe never scans intermediate blended colors.
  - Regression test added: autosave/manual-save race does not requeue an unchanged note.

### Verification on the final head

- Typecheck, lint: pass. All validators pass (resources 152 links, roadmap 542 occurrences / 20 phases / 7 tracks / 83 skills, projects 24, assessments, MCP 14 tools).
- Full Vitest regression: 63 files / 515 tests pass.
- Production build: pass.
- Full Playwright suite: 194/197 pass; one WebKit timing flake (`projects.spec.ts` reload assertion under suite load — passes in isolation, 9.4s), 2 environment-gated skips. Hosted `e2e` (chromium): pass, 3m21s.
- Hosted checks on `54be2fa`: `validate` 3m4s, `e2e` 3m21s, `audit` 27s, `Devin Review` pass, `Vercel` pass, `Vercel Preview Comments` pass.
- Unresolved review threads: **0**.

### Curriculum archive integrity

`curriculum/pinned-snapshot.tar.xz` (SHA-256 `15bcdf7d3b8df6a0d33ec9256c5c8b6aff166b5fba2a9224fef47df3fdf0d535`) extracts to 3,555 files / 28MB. Direct scan of extracted contents found zero matches for the upstream repository name, owner username, owner name, domain, profile URL, or social handles. Required legal attribution is preserved exclusively in `THIRD_PARTY_NOTICES.md` (full MIT text) and `curriculum/pinned/NOTICE.md` (pinned upstream rev `c81651a83aff5f7bf307ffe4392f0d97f3b27ad6`).

### Isolated Preview re-acceptance on the final head

Vercel deployment `dpl_HUcqPPDthTiC3ExQbzadBuCgniQo` (`54be2fa`, Ready). The authenticated disposable-account session on the isolated Preview passed re-verification: cloud state restored without reload (81 roadmap weeks, acceptance note, one completed lesson, zero pending mutations, `lastSuccessfulSync` set), server independently confirms the same state, and Continue Learning targets `/curriculum/00-setup-and-tooling/02-git-and-collaboration?tab=read`. Evidence: `reports/ui-review/staging-reverify-54be2fa-evidence.json` and `staging-reverify-54be2fa-dashboard.png`.

### Production boundary

No merge, production deploy/promotion, production credential change, learner-data deletion, destructive operation, or Git-history rewrite occurred. Production promotion still requires explicit owner authorization. Rollback baseline: `71462a2e8f316573f0e7674002b7923c983ca208`.
No merge, production deploy/promotion, production credential change, learner-data deletion, destructive operation, or Git-history rewrite occurred. Production promotion still requires explicit owner authorization. Rollback baseline: `71462a2e8f316573f0e7674002b7923c983ca208`.


## Production release — 2026-12-15

Owner authorized production release at the verified final head `8c258ca94c5613a94bbe3b67f667c43fba839f6f`. PR #15 merged into `main` as merge commit `bafc0c72c3d84c07f5562553a4a7aa54b7913d1e` (MERGED 2026-12-15T10:18:07Z) with all six required checks green and zero unresolved review threads.

### Pre-merge production database compatibility

Verified before merging: no migration files changed (only a lint cleanup in `src/db/migrate.ts`), all persistence changes use the existing JSONB `metadata` column and transactional application logic, and no destructive or required migration exists. Production learner data untouched.

### Production deployment

Vercel auto-deployed `main` to Production: deployment `https://ai-engineer-99seiof3n-girishs-projects-b67cdbb2.vercel.app` (READY, build 1m18s, production branch `main`, commit `bafc0c72c3d84c07f5562553a4a7aa54b7913d1e`). Production URL: `https://ai-engineer-os-inky.vercel.app`.

### Post-deployment smoke verification

- `GET /` → 200 via `/settings?callbackUrl=%2F` (unauthenticated users land on the auth wall; `<title>AI Engineer OS` confirmed).
- `GET /dashboard`, `GET /curriculum`, `GET /projects` → 200 through the auth wall.
- `GET /api/auth/status` → 200 `{"configured":true,"providers":["google"],"authenticated":false}` — production Google OAuth configuration live.
- `GET /api/sync/v1` unauthenticated → 401 — server-side session enforcement verified.
- Runtime logs: 0 records, no errors in the post-deploy window.

No learner data was mutated, no IndexedDB reset, no staging-to-production copying, and no destructive operation performed. Rollback baseline remains `71462a2e8f316573f0e7674002b7923c983ca208` (previous production deployment `ai-engineer-aawolnkfv`, 3d old) via Vercel rollback or reviewed git revert.

---

## Frontend UX review package — implementation record (PR #17)

Branch `codex/frontend-ux-improvements`. Presentation-only; backend, sync, auth, and learner data untouched.

### Implemented

- Landing: independent headline ("Your workspace for mastering AI engineering.") + copy; visualization/stats/chapters/sign-in flow unchanged.
- Dashboard: continue-learning hero compacted (type clamp, tighter padding) so next action sits higher.
- Curriculum explorer: scattered controls (search, tier pills, phase actions, count/reset) consolidated into one toolbar; Jump to My Phase prominent.
- Roadmap timeline: "Completed" filter renamed **Past weeks**; Upcoming includes the in-progress week; filters stay reachable on empty results; Jump to current week added; duplicated status pills removed.
- Navigation: sidebar collapse preference persisted (localStorage).
- Analytics: stale hardcoded 541 hint replaced with derived canonical/occurrence counts.

### Round 2 (owner review findings + deeper pass)

- `week-timeline`: Jump to current week now moves keyboard focus to the current week's disclosure button after the filtered rows render, then smooth-scrolls it to center.
- `week-timeline`: Past weeks filters by `endDate < today` alone — expired buffer weeks are no longer hidden (Buffers remains the dedicated buffer view).
- Project Studio: Phase/Skill/Track grouped into collapsible Advanced filters with active-count badge + Clear; humanized option labels replace raw slugs.
- Analytics: metric wall split into primary group + collapsible "More metrics" group.
- Sign-in: destination view wrapped in a bordered surface card with shadow.
- Handoff docs updated per AGENTS.md (this file + `DEVIN_PROGRESS.md`).

### Review-thread classification

| Finding | Verdict | Fix |
|---|---|---|
| Jump focus left behind | CONFIRMED DEFECT | focus + scroll effect after render |
| Past weeks omits expired buffers | CONFIRMED DEFECT | end-date-only filter |
| Handoff docs not updated | CONFIRMED DEFECT | both docs updated |

### Verification

Baseline + after screenshots (`reports/ui-review/`, 1440/768/390 dark + light variants): 0 axe violations, 0px overflow. Typecheck, lint, 63 files / 515 Vitest, production build, 25 affected chromium e2e — all pass. Hosted checks green; isolated Preview READY. Not merged; not promoted.

### Complete-site redesign wave 3

Observatory motion tokens + instrument utilities (globals.css); procedural project art; eyebrow headers across all feature families; spatial-map/figure axe fixes. 33 affected e2e + 12 evidence captures clean.

## Round-7 evidence correction

Owner review of round-6 evidence identified harness defects: fixtures were populated in a disposable browser context (IndexedDB does not survive context close), so "populated" captures showed empty states. Round-7 harness populates through real product flows inside the single shared capture context and asserts populated UI before any capture. The corrected evidence surfaced genuine defects invisible in empty-state captures — a critical tablist aria violation and populated hydration CLS — which were fixed or documented. Lesson: evidence harnesses must validate their own preconditions; unpopulated or unauthenticated captures must fail hard, never produce plausible-looking output.

## Round-8 evidence lessons

Two evidence-harness truths surfaced: (1) browser layout-shift measurement must be done with populated data — empty states hide the staged-render defects that dominate real CLS; (2) product-flow fixtures must respect the product's own lifecycle — study sessions flush on React unmount, so fixtures must leave pages via client-side navigation, and analytics validity rules (>= 60s sessions) define what "populated" means for analytics evidence. Mutation sampling (element heights over time) proved far more effective at isolating staged rendering than shift-attribution alone.

## Production release — 2026-12-16 (PR #17, frontend redesign)

Owner approved PR #17 at the verified final head `4351619956babb5a5303bf595e50b63d1e54e016` and authorized merge and production deploy. PR #17 merged into `main` as merge commit `06a7007451b42ec8ddde1f412e63a8e85d234da7` (MERGED 2026-12-16T03:02:19Z) with all five checks green on the approved head (validate 2m58s, e2e 4m28s, Devin Review, Vercel, Preview Comments) and zero unresolved review threads.

### Rollback target recorded before merge

Pre-merge production deployment `dpl_EHjbH5YxZZJzGCfQQoW4GrABh7YH` (commit `11de751fbfaced7130f9355b0f68f36f8f359b29`, PR #16 state, READY, `isRollbackCandidate: true`) recorded in `reports/ui-review/rollback-target.txt` as the immediate Vercel rollback target. Deep baseline remains `71462a2e8f316573f0e7674002b7923c983ca208` via reviewed git revert.

### Production deployment

Vercel auto-deployed `main` to Production: deployment `dpl_HJ9Gd6289tGCaWGYPEGK18a5MfTW` (READY, commit `06a7007451b42ec8ddde1f412e63a8e85d234da7`). Production URL: `https://ai-engineer-os-inky.vercel.app`. Note: `ai-engineer-os.vercel.app` is NOT a domain of this project; the canonical production alias is the `-inky` domain plus team aliases.

### Post-deployment verification (read-only probes against live production)

- Authentication: sign-in page renders Google + GitHub providers with no config hint; browser click-through reaches `accounts.google.com` with the live client_id — OAuth initiation functional. Unauthenticated routes redirect to `/settings?callbackUrl=…` correctly.
- Navigation: `/`, `/curriculum`, canonical lesson route, `/settings` all resolve — zero 404s on valid routes.
- 3D rendering: real `webgl2` context verified initializing in production via getContext capture; mobile correctly uses fallback rendering.
- Synchronization: `POST /api/sync/v1/pull` unauthenticated → 401 — server-side session enforcement verified, no 5xx.
- Responsive: 390px captures show zero horizontal overflow on landing, lesson and auth routes.
- Runtime health: zero page errors and zero failed requests across all probed routes; runtime-error inspection attributes no errors to the new deployment.

### Pre-release verification recap (approved head)

- Full controlled regression: 63/63 files, 515/515 vitest tests passed.
- 24/24 evidence captures route-valid, populated-asserted (real onboarding-generated roadmap, reading completion, a genuine ≥60s valid study session), theme-verified light/dark; zero axe violations of any severity; zero page errors.
- Performance measured: worst LCP 1052ms; CLS dashboard 0.001 desktop / 0.034 mobile, roadmap 0.014 / 0.071 — all within the ≤ 0.1 target after the `useToday` staged-render fix.
- Evidence package: `reports/ui-review-evidence.zip` (79MB, untracked).

### Known limitations

- Authenticated learner-data flows cannot be automated against production without real OAuth credentials (correct by design); those flows are covered against the identical build by the full e2e suite.
- Pre-existing runtime errors (`invalid_client` Google OAuth, 2026-12-15 03:58 UTC, deployment `dpl_GVZsvsLRdVxtHxJguCR1t7aqJ58n`) predate this release; current OAuth initiation verified working.
- Capture harness renders through SwiftShader software GL; fps figures are worst-case floor values.
- Loading-skeleton heights are matched to the typical populated layout; atypical plans may vary ±0.02 CLS within target.

No application code, production settings, dependencies, or learner data changed in this documentation PR. No destructive operation performed.


## Analytics privacy — verification lessons (PR #22 round 2)

- **Review-driven wire-format analysis beats assumption.** The first round assumed `beforeSend` redaction covered everything because the url field is the obvious channel. Decoding the production script's queue-drain logic revealed the route label is stored module-side (`g = e.route`) and transmitted as `dp` regardless of beforeSend — control the SDK inputs, not just the event filter.
- **HTTP-level channels are separate from payload-level channels.** Same-origin requests carry full URLs in Referer under `strict-origin-when-cross-origin` — the analytics POST itself leaked what the body redaction stripped. Header policy is part of the privacy surface.
- **Fail-closed must cover the write path too, not just reads.** An opt-out that fails to persist but displays as durable is worse than no toggle. Enforcement order: memory first (immediate), storage second (verified by re-read), honest degraded UI state.
- **Proxy auth boundaries must account for infrastructure paths.** Platform-injected endpoints (`/_vercel/insights/*`) are not app routes but still traverse the auth proxy; measurement infrastructure needs explicit narrow exclusions or it silently breaks for signed-out traffic.


## 2026-07 — Analytics beacon investigation: root cause was Vercel anti-bot gating, not a defect

Reported symptom: production tracker loads but `window.vaq` never drains, zero beacons. Root-caused with runtime evidence:

1. **The production tracker script deliberately refuses to initialize in automation-detected browsers** — `if (r()) return;` where `r()` checks `navigator.webdriver` or a `Headless` user agent. Every earlier "failure" observation was a Playwright artifact. This is intentional Vercel bot filtering, not an integration bug.
2. `window.vaq` is never cleared after draining (`forEach` without reset) — queue length is NOT a health signal; `window.vai` is.
3. Verified correct behavior end-to-end with `scripts/verify-analytics-beacons.cjs` (evasion browser + real production script injection): anonymous landing exactly one clean beacon, SPA navigation counted once per navigation with no duplicates, `/settings`+`/onboarding` zero beacons, encoded portfolio usernames normalized in both `o` and `dp` channels, opted-out browsers never even request the script.
4. Server-side confirmation via `aggregate_pageviews`: `/` counted, `/portfolio/~username` ingested — proof redaction reaches Vercel.

**Operational rule: never verify analytics with a stock automation browser — it will always show zero beacons by design.** Use the harness.
