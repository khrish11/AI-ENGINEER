# Changelog

All notable changes to this project are documented here. This project is
continuously deployed rather than published as versioned packages; the
`package.json` version remains `0.1.0` during pre-1.0 development. Entries
below are dated production release milestones, not npm version bumps.

## Release milestone — 2026-12-16

Frontend redesign release (PR #17, production deployment `dpl_HJ9Gd6289tGCaWGYPEGK18a5MfTW`).

- Complete frontend transformation: custom-shader WebGL hero, true 3D curriculum spatial map,
  cinematic motion system and redesigned workspace surfaces.
- Mobile compaction pass: collapsed progress disclosures, responsive layouts verified at 390px.
- Performance: worst measured LCP about 1s; populated CLS within 0.1 target on all routes
  (dashboard 0.001/0.034, roadmap 0.014/0.071 desktop/mobile); zero axe violations across
  24 populated, theme-verified evidence captures.
- Accessibility: correct pressed-toggle group semantics, semantic heading structure in
  analytics panels.
- Documentation: release record in `docs/development/DEVIN_PROGRESS.md` with rollback reference.

## Release milestone — pre-redesign production baseline

Production baseline `71462a2e` (rollback reference).

- Guest Mode, onboarding-generated personalized roadmaps, curriculum explorer,
  projects workspace, analytics, MCP adapter hardening, production security headers
  and synchronization hardening.

## 0.1.0

Initial release candidate.

- 20-phase MIT-licensed AI engineering curriculum with 542 distinct lesson identities.
- 152 curated learning resources and 24 project-workspace entries.
- Offline Guest Mode with IndexedDB progress and versioned JSON export/import.
- Optional Auth.js GitHub/Google authentication and PostgreSQL synchronization.
- Deterministic roadmap planning with seven career tracks.
- Interactive assessments, project evidence, analytics, and privacy-reviewed public portfolios.
- Read-only local MCP adapter for curriculum and learner-context tools.
- Contributor validation, CI workflows, Docker self-hosting, health checks, security headers,
  identity migrations, and backup/recovery guidance.

Known limitations:

- Cloud account deletion removes application-owned data, but does not delete the learner's external
  OAuth provider account.
- OAuth E2E checks require maintainer-provided credentials.
- Runtime dependency advisories remain for Auth.js, PostCSS/Next.js, and the KaTeX dependency
  chain; see the release audit report.
