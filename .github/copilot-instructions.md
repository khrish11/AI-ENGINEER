# AI Engineer OS Copilot Instructions

## Architecture

- Next.js 16 App Router, React 19, and TypeScript with Tailwind CSS.
- Local-first learning state uses Dexie/IndexedDB. PostgreSQL 17 and Drizzle ORM
  provide authenticated cloud storage, API keys, webhooks, portfolios, and
  synchronization batches.
- Auth.js/NextAuth v5 handles Google/GitHub authentication.
- Roadmap and curriculum logic lives in `src/lib/roadmap` and
  `src/lib/curriculum`. Canonical lesson identity is mandatory for analytics,
  completion, scheduling, and dashboard totals.
- Synchronization uses `/api/sync/v1`, explicit server acknowledgements,
  mutation identities/payloads, conflict handling, bounded retries, and account
  isolation.

## Repository layout

- `src/app`: App Router routes, layouts, API handlers, and server actions.
- `src/components`: reusable UI and route-specific client components.
- `src/hooks`: client state, IndexedDB live queries, sync, and auth state.
- `src/lib/progress`: IndexedDB schema, repositories, queue, conflict, backup,
  and synchronization logic.
- `src/lib/roadmap`: scheduler, curriculum graph, rescheduling, and capstones.
- `src/lib/analytics`: canonical curriculum, dashboard, skills, study, and
  assessment analytics.
- `src/test`: Vitest unit/integration coverage.
- `e2e`: Playwright Chromium, Firefox, WebKit, and mobile coverage.
- `reports/ui-review`: release evidence and screenshots.

## Development commands

- Install: `npm ci`
- Development: `npm run dev`
- Typecheck: `npm run typecheck`
- Lint: `npm run lint`
- Unit/integration: `npm test -- --run`
- Controlled full Vitest: `npm test -- --run --pool=threads --maxWorkers=1 --fileParallelism=false --reporter=dot`
- Production build: `npm run build`
- Browser suite: `npm run test:e2e`
- Full validation: `npm run validate:full`
- Resource audit: `npm run resources:audit`

Never run E2E against `.env.local` unless `DATABASE_URL` is explicitly localhost.
The E2E runner refuses non-local databases and creates disposable accounts.

## Coding conventions

- Preserve existing visual identity and component patterns.
- Use Next App Router navigation APIs in Client Components.
- Prefer existing repositories/helpers over direct database access in UI code.
- Keep changes surgical; do not reset or replace the working tree.
- Add focused regression tests for behavior changes.
- Do not weaken assertions or increase deadlines to conceal defects.

## Data integrity

- Progress is local-first. Mutations must be queued durably before cloud sync.
- Preserve canonical lesson identities and legacy occurrence/slug compatibility.
- Never count duplicate lesson/completion records as separate canonical lessons.
- Merge lesson status monotonically: never downgrade completion/mastery.
- Preserve existing learner data and backups during migrations or imports.

## Authentication and synchronization

- Never trust a client-supplied user ID for account ownership.
- Verify server session/auth identity for protected and sync APIs.
- Remove queued mutations only after an explicit server acknowledgement.
- Preserve original mutation ID, entity payload, revision, and account scope.
- Serialize concurrent pumps and bound transient retries.
- On exhausted retry recovery, preserve mutation identity and payload.
- Never clear IndexedDB or production learner state during diagnosis.

## Verification and evidence

- Tests pass only if the original complete inventory exits green.
- Browser evidence must come from the exact final production build.
- Screenshots must show populated, meaningful content rather than skeletons.
- Historical reports are not a substitute for reruns after code changes.
- Record exact commands, pass/fail counts, build identity, and remaining blockers.

## Release restrictions

- Do not commit, push, merge, or deploy unless explicitly authorized.
- Do not change production learner data or create roadmap/study records.
- Use only disposable accounts for isolated local and production acceptance.
- Preserve `.env.local`, credentials, auth state, and local backups.
- Roll back by deployment/revert only; never use destructive Git/database resets.
