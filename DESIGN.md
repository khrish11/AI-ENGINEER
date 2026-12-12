# AI Engineer OS — Learning landscape

The interface uses the course's own subject matter: a loss surface and a gradient-descent path. Teal explains geometry; amber identifies the learner's actions and progress. No decorative ambient animation or invented activity data is used.

## Tokens and hierarchy

`src/styles/design-tokens.css` is the palette, type-scale, spacing, and radius source. Light mode uses warm paper, dark mode warm charcoal. Space Grotesk is self-hosted through Next's font pipeline; JetBrains Mono is reserved for quantities and code. Legacy `accent-cyan` and `accent-violet` utility names resolve to the same amber action token for compatibility with existing components. Semantic success, warning, and error colors remain available for system status.

Content has restrained borders and small corners. Navigation is organized by spacing and type weight. Dashboard statistics are divided ledger cells, not floating cards. The reading workspace keeps a narrow column, clear headings, and an adjacent progress rail.

## Screen behavior

- **Welcome:** a lazy-loaded Three.js surface renders the actual valley, bowl, or saddle function. Finite-difference gradient descent follows that function. Orbit, rotate buttons, reset, pause, and replay are available. The animation ends rather than looping. Offscreen and background animation pauses; geometries, materials, controls, observers, and renderer are disposed on unmount. No WebGL dependencies load for the mobile/reduced-motion static mode.
- **Curriculum:** a semantic ordered list becomes a perspective sequence around a continuous spine. Actual completed lessons determine completion and the first unfinished phase. Every phase remains available. Filters preserve curriculum order. Topics expand in place. A flat-list toggle, keyboard operation, and automatic mobile/reduced-motion flattening retain all content.
- **Dashboard:** the phase overview uses the same numbered planes and amber state markers. The existing roadmap scheduler still provides the Continue destination; the visualization does not change scheduling. Statistics, recent activity, and review lists use recorded data.
- **Settings:** Appearance, Account, Sync, Data, and Privacy use keyboard-operable tabs. Account remains the initial section so authentication and cloud-merge continuation stay visible. Reset remains confirmation-gated and separated inside Data. Tab selection itself does not save learning settings.
- **Projects:** existing milestone/evidence status determines the To build, In progress, and Milestones done columns. Each project links to its curriculum phase. Filters and prerequisite advice remain available.
- **Analytics:** recorded study time and dated lesson completions drive charts. Velocity uses UTC seven-day intervals, excludes unknown completion dates and incomplete lessons, and includes a data-table alternative. Empty data is shown honestly.
- **Roadmap, Resources, Saved, Practice, and lesson tools:** inherit the shared palette, typography, controls, and surfaces. Decorative uppercase labels are removed from roadmap and resource views.

## Constraints and maintenance

The 3D experience is progressive enhancement. Below 900 px, with reduced motion, or after WebGL failure, the welcome screen uses the existing surface illustration. Dashboard and curriculum use CSS depth, without a GPU animation loop. Completed progress is never inferred from viewing a screen. Existing roadmap generation, persistence, cloud sync, notes, and authentication contracts are retained.

Use a single arrow for a screen's primary action. Use teal only for data and depth; use amber for actions and progress. Keep status labels alongside semantic status colors. Do not use color alone to convey completion or errors.

Validate desktop/tablet/mobile (1440/768/390), both themes, keyboard flow, reduced motion, WebGL failure, and empty/recorded data states. Local browser verification must use the isolated test database; `.env.local` is not a safe development database configuration.

Verification evidence and screenshots for this iteration are stored under `reports/ui-review/landscape-*`. No production deployment or production-data changes are part of this redesign.
