<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## AI Engineer OS agent handoff

### Architecture

- Next.js 16 standalone production app (`output: "standalone"`, webpack build).
- Local learner state lives in Dexie/IndexedDB under `src/lib/progress/`; durable upload mutations live in `db.syncQueue`.
- Cloud synchronization lives under `src/lib/progress/sync/` and `/api/sync/v1`; PostgreSQL persistence is under `src/db/`.
- Atomicity is a release requirement: repository entity writes and their corresponding queue mutation must commit in one Dexie transaction.
- The coordinator must be notified only after a transaction commits. Atomic paths use `enqueueInTransaction()`; the coordinator observes committed non-failed queue rows with `liveQuery`. Do not notify inside an uncommitted transaction.
- Authentication/session checks are server-side; sync APIs must never trust a client-supplied user id.

### Commands

- Typecheck: `npm run typecheck` (`next typegen && tsc --noEmit --incremental false`).
- Lint: `npm run lint`.
- Controlled full unit/integration regression: `npm test -- --run --pool=threads --maxWorkers=1 --fileParallelism=false --reporter=dot`.
- Production build: `npm run build`.
- Full browser suite: `npm run test:e2e` (builds must exist first; the runner serves `.next/standalone` on the isolated E2E port).
- Focused browser reproduction: `npm run test:e2e -- --project=chromium e2e/sync.spec.ts -g "automatically synchronizes" --reporter=line --trace=on`.
- Validators: `npm run resources:validate`, `npm run roadmap:validate`, `npm run projects:validate`, `npm run assessments:validate`, `npm run mcp:validate`.

### Testing and data-safety rules

- Use only the localhost test database (`ai_engineer_os_test`) and disposable Playwright auth users; never production learner data.
- Do not weaken, delete, skip, or fabricate tests/assertions to obtain a green run.
- Preserve explicit acknowledgement, mutation identity, payload/revision retention, retry bounds, failed-mutation recovery, account isolation, offline persistence, backup compatibility, and monotonic queue ordering.
- Treat a `Synced` badge as valid only when IndexedDB has an actual acknowledged `lastSuccessfulSync` timestamp; do not force UI state.
- Browser E2E assertions must wait for settled application contracts such as `data-progress-hydrated`, not transient SSR frames; WebKit can exceed the default 5s assertion window under the full suite.
- Run builds and dependent type checks sequentially to avoid generated-file conflicts.

### Security and release rules

- Never commit secrets, auth artifacts, `.env*` files, or `playwright/.auth` state.
- Never commit, push, merge, deploy, reset Git history, delete learner data, or run destructive DB operations without explicit owner authorization.
- Keep production, isolated candidate, and E2E databases/accounts separate.
- For release, preserve the baseline rollback commit `71462a2e8f316573f0e7674002b7923c983ca208`; use Vercel rollback or a reviewed git revert rather than learner-data deletion.
- Update `docs/development/DEVIN_PROGRESS.md` and `docs/development/LEARNING_IMPROVEMENT_REVIEW.md` after material implementation or verification changes so the next agent can resume without reconstructing history.
