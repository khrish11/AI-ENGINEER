# Local Development

## Prerequisites

- Node.js 24.x and npm (committed lockfile)
- A local PostgreSQL instance — required, because lesson content is served from the database. Never point development or CI at the production database.

## Setup

```bash
npm ci
cp .env.example .env.local
```

Edit `.env.local` and set `DATABASE_URL` to your local database, for example:

```bash
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/ai_engineer_os_dev
```

Then initialize the database schema and import the pinned curriculum:

```bash
npm run db:migrate          # creates the schema (ownership marker enforced)
npm run curriculum:import   # extracts curriculum/pinned-snapshot.tar.xz and imports lessons into PostgreSQL
npm run dev
```

Open http://localhost:3000. The importer verifies database ownership before writing and refuses to run against a database that does not belong to this application.

## Authentication and sync (optional)

Guest Mode works without OAuth credentials — progress is stored locally in IndexedDB. To exercise sign-in and cloud synchronization locally, additionally configure `AUTH_SECRET` and the GitHub/Google OAuth variables in `.env.local`; see `.env.example` for the full list.

## Validation

Before opening a pull request, run `npm run validate`. Use `npm run validate:full` for the build and Playwright gate. Run `npm run mcp:start` to start the local read-only MCP adapter.
