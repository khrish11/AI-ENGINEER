<div align="center">
  <img src="assets/branding/logo.svg" alt="AI Engineer OS" width="96" />

  # AI Engineer OS

  **A local-first learning operating system for mastering AI engineering — from raw math to production systems.**

  [Live application](https://ai-engineer-os-inky.vercel.app) · [Documentation](docs/README.md) · [Contributing](CONTRIBUTING.md) · [Security](SECURITY.md)

  [![CI](https://github.com/khrish11/AI-ENGINEER/actions/workflows/pull-request.yml/badge.svg)](https://github.com/khrish11/AI-ENGINEER/actions/workflows/pull-request.yml)
  [![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
  [![Next.js](https://img.shields.io/badge/Next.js-16-black)](https://nextjs.org)
  [![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)](https://www.typescriptlang.org)
</div>

---

## What is AI Engineer OS?

AI Engineer OS is an open-source learning platform that takes you from linear algebra and probability all the way to deploying production-grade LLM systems — through **542 lessons across 20 phases**, each implemented from first principles before touching a framework.

It is built for engineers who want deep, durable understanding rather than tutorial-level familiarity. Every concept is built by hand first — the tokenizer, backpropagation, the attention mechanism, the agent loop — and then re-run through production libraries so the abstractions stop being black boxes.

**Who it is for:** software engineers transitioning into AI/ML roles, self-taught practitioners filling mathematical gaps, and experienced engineers who want a structured, measurable path through the modern AI engineering landscape.

**Start learning in two ways:**

- **Use the hosted app** — [ai-engineer-os-inky.vercel.app](https://ai-engineer-os-inky.vercel.app), no installation required.
- **Run it locally** — see [Getting started](#getting-started) below.

## Product overview

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/dashboard-dark.png" />
  <source media="(prefers-color-scheme: light)" srcset="assets/screenshots/dashboard-light.png" />
  <img alt="Personalized learning dashboard — generated weekly plan with learning objective and progress" src="assets/screenshots/dashboard-dark.png" width="100%" />
</picture>

*The dashboard adapts to your theme: a generated weekly plan, learning objective, and measurable progress — populated from a real onboarding flow, not mock data.*

<table>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/roadmap-dark.png" />
        <img alt="Personalized roadmap" src="assets/screenshots/roadmap-dark.png" width="100%" />
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/lesson-dark.png" />
        <img alt="Lesson reading experience" src="assets/screenshots/lesson-dark.png" width="100%" />
      </picture>
    </td>
  </tr>
  <tr>
    <td align="center"><sub><b>Personalized roadmap</b> — weekly plan generated from your track, availability and goals</sub></td>
    <td align="center"><sub><b>Lesson experience</b> — deep technical content with interactive figures and progress tracking</sub></td>
  </tr>
  <tr>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/map3d-dark.png" />
        <img alt="3D curriculum spatial map" src="assets/screenshots/map3d-dark.png" width="100%" />
      </picture>
    </td>
    <td width="50%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="assets/screenshots/analytics-dark.png" />
        <img alt="Learning analytics" src="assets/screenshots/analytics-dark.png" width="100%" />
      </picture>
    </td>
  </tr>
  <tr>
    <td align="center"><sub><b>3D curriculum map</b> — a navigable spatial visualization of all 20 phases (WebGL2, with graceful fallbacks)</sub></td>
    <td align="center"><sub><b>Analytics</b> — valid study sessions, completion tracking and streak measurement</sub></td>
  </tr>
</table>

## Key features

- **Complete curriculum** — 542 lessons across 20 phases in a recommended sequence, from mathematical foundations through transformer architecture, RAG systems, agents, evaluation, and production operations.
- **Personalized roadmaps** — an onboarding flow generates a weekly learning plan from your career track (7 tracks), available hours and target outcomes, rendered as a navigable timeline.
- **Local-first progress** — all learner state lives in IndexedDB on your device first, and synchronizes with your account so you can continue across devices.
- **Cloud sync** — authenticated, conflict-aware synchronization across devices through a versioned `/api/sync/v1` protocol with per-user isolation enforced server-side.
- **Interactive visualizations** — a WebGL2 3D curriculum spatial map, scientific loss-landscape rendering, and interactive lesson figures, with tested non-WebGL fallbacks.
- **Projects and assessments** — 24 hands-on engineering projects with rubrics, including capstones, plus optional checkpoint assessments for self-evaluation.
- **Curated resources** — 152 vetted external resources mapped to curriculum phases with a structured contribution pipeline.
- **Learning analytics** — study-session validity measurement (sessions count only with genuine engagement), completion analytics and streaks.
- **MCP integration** — a Model Context Protocol server exposing curriculum structure and learner progress to AI assistants — see [docs/api/MCP_GUIDE.md](docs/api/MCP_GUIDE.md).

## Curriculum overview

The curriculum is organized into 20 phases in a recommended learning sequence — you are free to study them in any order:

| Stages | Coverage |
|---|---|
| Foundations | Mathematics, Python, data engineering, classical machine learning |
| Deep learning | Neural networks from scratch, training dynamics, CNNs, sequence models |
| Transformers & LLMs | Tokenization, attention, transformer architecture, pretraining, fine-tuning, alignment |
| Applied systems | RAG, vector search, agents, tool use, evaluation, prompt engineering |
| Production | Deployment, observability, cost optimization, security, MCP tooling and operations |

Each lesson ships original implementations in Python, TypeScript, Rust or Julia — built from raw math before the framework equivalent. Full specification in [docs/guides/CURRICULUM_SPECIFICATION.md](docs/guides/CURRICULUM_SPECIFICATION.md).

## Architecture

```mermaid
flowchart TB
    subgraph Client["Browser — local-first client"]
        UI["Next.js 16 App Router UI<br/>React 19 server + client components"]
        IDB[("IndexedDB — Dexie<br/>progress, queue, sessions")]
        UI <--> IDB
    end

    subgraph Server["Next.js server"]
        LESSONS["Curriculum service<br/>lesson delivery"]
        API["/api/sync/v1<br/>versioned sync protocol"]
        MCP["/api/mcp<br/>Model Context Protocol"]
        AUTH["NextAuth v5<br/>Google + GitHub OAuth"]
    end

    subgraph Storage["PostgreSQL — Drizzle ORM"]
        PG[("Canonical curriculum<br/>phases · lessons · quizzes")]
        SYNCDB[("Learner sync replicas")]
    end

    subgraph Ingestion["Curriculum ingestion — npm run curriculum:import"]
        SNAP["Pinned curriculum snapshot<br/>curriculum/pinned-snapshot.tar.xz"]
        IMPORT["Importer<br/>hash-verified, ownership-checked"]
        SNAP --> IMPORT
    end

    IMPORT --> PG
    LESSONS --> PG
    UI --> LESSONS
    Client -->|"authenticated sync<br/>(opt-in, conflict-aware)"| API
    API --> SYNCDB
    MCP --> AUTH
```

**Design principles** — full detail in [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md):

- **Local-first**: learner progress is source-of-truth in IndexedDB; the cloud is a replica, never the primary store.
- **Atomic mutations**: entity writes and their sync-queue entries commit in a single Dexie transaction.
- **Server-side trust boundaries**: sync endpoints never trust client-supplied user identity; sessions are verified server-side.
- **Graceful degradation**: WebGL2 visualizations fall back to tested 2D/mobile variants; the core learning loop needs no GPU.

## Technology stack

| Layer | Technology |
|---|---|
| Framework | Next.js 16 (App Router, standalone output) · React 19 · TypeScript strict |
| 3D / visualization | Three.js 0.187 · custom WebGL2 shaders |
| Local storage | Dexie 4 (IndexedDB) · zustand |
| Auth | NextAuth v5 — Google + GitHub OAuth |
| Cloud persistence | PostgreSQL · Drizzle ORM |
| Testing | Vitest (515 tests) · Playwright browser suite · axe accessibility audits |
| Deployment | Vercel (production) · Docker standalone build supported |

## Getting started

**Prerequisites:** Node.js 24.x, npm, and a **local PostgreSQL instance** — required because lesson content is served from the database.

```bash
git clone https://github.com/khrish11/AI-ENGINEER.git
cd AI-ENGINEER
npm ci
cp .env.example .env.local   # set DATABASE_URL — see below
npm run db:migrate           # create the schema
npm run curriculum:import    # extract the pinned snapshot and import lessons into PostgreSQL
npm run dev
```

Open http://localhost:3000 and sign in with Google or GitHub — OAuth provider credentials (`AUTH_GITHUB_*` or `AUTH_GOOGLE_*`) plus `AUTH_SECRET` are required because all learning surfaces are account-gated; there is no anonymous guest mode in the current release. Once signed in, progress, roadmap data and analytics are stored on-device in IndexedDB and synchronized with your account; lesson content is served from your local PostgreSQL database.

### Environment configuration

Copy `.env.example` to `.env.local`. **`DATABASE_URL` is required** — the curriculum is served from PostgreSQL. The remaining groups are optional and unlock additional capabilities. Never commit real secrets — the example file contains placeholders only.

| Group | Variables | Needed for |
|---|---|---|
| Database | `DATABASE_URL` | **Required** — curriculum content and sync persistence |
| Authentication | `AUTH_SECRET` (**required**), plus at least one of `AUTH_GITHUB_ID`/`SECRET` or `AUTH_GOOGLE_ID`/`SECRET` | Sign-in — required to use the app |
| Curriculum | `CURRICULUM_PINNED_SHA`, `CURRICULUM_LOCAL_PATH` | Override pinned snapshot source (optional) |
| MCP | `MCP_ALLOWED_ORIGINS`, `MCP_RATE_LIMIT_*` | AI-assistant integration hardening (optional) |

Detailed setup including test-database provisioning: [docs/guides/LOCAL_DEVELOPMENT.md](docs/guides/LOCAL_DEVELOPMENT.md).

## Repository structure

```text
├── src/                  # Application source (app router, components, lib, db, mcp)
│   ├── app/              # Next.js routes — curriculum, roadmap, dashboard, projects, settings
│   ├── components/       # UI components including WebGL visualizations
│   └── lib/              # Progress engine, sync protocol, analytics, curriculum loading
├── curriculum/           # Pinned curriculum snapshot + provenance notice
├── roadmaps/             # Career tracks, lesson metadata, personalization engine data
├── resources/            # 152 curated resources with validation schema
├── projects/             # 24 portfolio project specifications and rubrics
├── assessments/          # Checkpoint assessment definitions
├── docs/                 # Architecture, guides, API, releases, audits — see docs/README.md
├── assets/               # Branding and product screenshots used in documentation
├── e2e/                  # Playwright browser end-to-end suites
├── scripts/              # Content validators, curriculum tooling, dev servers
└── .github/              # CI workflows, issue templates, PR template, CODEOWNERS
```

## Testing and quality

```bash
npm run typecheck     # strict TypeScript
npm run lint          # ESLint
npm test              # Vitest unit/integration — 515 tests
npm run build         # production build
npm run test:e2e      # full Playwright browser suite (requires a build)
```

Content integrity validators: `npm run resources:validate`, `roadmap:validate`, `projects:validate`, `assessments:validate`, `mcp:validate` — all enforced in CI. Full testing philosophy and evidence standards: [docs/guides/TESTING.md](docs/guides/TESTING.md).

## API and MCP integration

- **Sync API** — versioned `/api/sync/v1` protocol with mutation identity, revision tracking and retry bounds: [docs/api/API_DOCUMENTATION.md](docs/api/API_DOCUMENTATION.md)
- **MCP server** — expose curriculum and progress to MCP-compatible AI assistants: [docs/api/MCP_GUIDE.md](docs/api/MCP_GUIDE.md) · client setup in [docs/api/MCP_CLIENT_CONFIG.md](docs/api/MCP_CLIENT_CONFIG.md)

## Contributing

Contributions are welcome — curriculum corrections, resource suggestions, documentation improvements and core platform work. Start with [CONTRIBUTING.md](CONTRIBUTING.md), which covers the development workflow, content schemas, validation requirements and review process. New contributors may want the architecture tour in [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md) first.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Security and privacy

- **Privacy model**: learner progress is stored locally in IndexedDB and synchronized with your authenticated account; self-hosting keeps all data on infrastructure you control. Details: [docs/guides/PRIVACY.md](docs/guides/PRIVACY.md).
- **Vulnerability reports**: see [SECURITY.md](SECURITY.md) — please do not open public issues for security vulnerabilities.

## License

[MIT](LICENSE) © AI Engineer OS contributors. Third-party attributions in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

---

<div align="center">
  <sub>If this project helps your learning journey, a star helps others discover it.</sub>
</div>
