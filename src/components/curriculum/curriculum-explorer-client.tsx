"use client";

import * as React from "react";
import Link from "next/link";
import { BookOpen, CheckCircle, ChevronDown, Clock, GitCommit, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useRoadmapSnapshot } from "@/hooks/useRoadmapSnapshot";
import { nextActionableItem } from "@/lib/roadmap/next-action";
import { SpatialMap } from "@/components/curriculum/spatial-map";

export interface PhaseDisplayData {
  number: number;
  slug: string;
  title: string;
  tier: "Foundations" | "Intermediate" | "Advanced" | "Mastery";
  description: string;
  lessonCount: number;
  estimatedHours: number;
  topics: string[];
  status: "Completed" | "In Progress" | "Not Started";
}

interface CurriculumExplorerClientProps {
  initialPhases: PhaseDisplayData[];
  stats: {
    phaseCount: number;
    lessonCount: number;
    quizCount: number;
    commitSha?: string | null;
  };
}

export function CurriculumExplorerClient({
  initialPhases,
  stats,
}: CurriculumExplorerClientProps) {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedTier, setSelectedTier] = React.useState<string>("all");
  const { progress, plan, completion, error, store } = useRoadmapSnapshot();
  const [collapsed, setCollapsed] = React.useState<string[]>([]);
  const [preferencesReady, setPreferencesReady] = React.useState(false);
  const [jumpRequested, setJumpRequested] = React.useState(false);
  // Compact toolbar on small screens: secondary bulk actions collapse into a
  // disclosure so the tier pills and count stay reachable without scrolling.
  const [compactTools, setCompactTools] = React.useState(false);
  React.useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const q = window.matchMedia("(max-width: 639px)");
    const update = () => setCompactTools(q.matches);
    update();
    q.addEventListener("change", update);
    return () => q.removeEventListener("change", update);
  }, []);

  const phaseCounts = React.useMemo(() => {
    const map = new Map<string, { started: number; completed: number }>();
    for (const row of progress) {
      if (!row.phaseSlug) continue;
      const entry = map.get(row.phaseSlug) ?? { started: 0, completed: 0 };
      if (row.status !== "not_started") entry.started += 1;
      if (row.status === "completed" || row.status === "mastered") entry.completed += 1;
      map.set(row.phaseSlug, entry);
    }
    return map;
  }, [progress]);

  const filteredPhases = React.useMemo(() => {
    return initialPhases.filter((phase) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        q === "" ||
        phase.title.toLowerCase().includes(q) ||
        phase.description.toLowerCase().includes(q) ||
        `phase ${String(phase.number).padStart(2, "0")}`.includes(q) ||
        phase.topics.some((t) => t.toLowerCase().includes(q));

      const matchesTier =
        selectedTier === "all" || phase.tier.toLowerCase() === selectedTier.toLowerCase();

      return matchesSearch && matchesTier;
    });
  }, [initialPhases, searchQuery, selectedTier]);

  const [flat, setFlat] = React.useState(false);
  React.useEffect(() => {
    try {
      const stored = JSON.parse(localStorage.getItem("curriculum-navigation-v1") ?? "null");
      if (stored?.version === 1) {
        setFlat(stored.flat === true);
        if (Array.isArray(stored.collapsed)) setCollapsed(stored.collapsed.filter((slug: unknown) => typeof slug === "string" && initialPhases.some(phase => phase.slug === slug)));
      }
    } catch { /* Storage is optional; browsing must work in restricted browsers. */ }
    setPreferencesReady(true);
  }, [initialPhases]);
  React.useEffect(() => {
    if (!preferencesReady) return;
    try { localStorage.setItem("curriculum-navigation-v1", JSON.stringify({ version: 1, flat, collapsed })); } catch { /* Device preference only. */ }
  }, [preferencesReady, flat, collapsed]);
  const currentPhase = plan
    ? nextActionableItem(plan, completion.completed, store?.settings?.manuallyExcluded ?? [])?.phaseSlug
    : initialPhases.find(phase => (phaseCounts.get(phase.slug)?.completed ?? 0) < phase.lessonCount)?.slug;
  React.useEffect(() => {
    if (!jumpRequested || !currentPhase) return;
    document.getElementById(`phase-${currentPhase}`)?.focus();
    setJumpRequested(false);
  }, [jumpRequested, currentPhase]);
  const [view, setView] = React.useState<"list" | "map">("list");
  const mapPhases = React.useMemo(() => filteredPhases.map((phase) => {
    const counts = phaseCounts.get(phase.slug) ?? { started: 0, completed: 0 };
    const status: "completed" | "current" | "started" | "upcoming" =
      counts.completed >= phase.lessonCount && phase.lessonCount > 0 ? "completed"
      : phase.slug === currentPhase ? "current"
      : counts.started > 0 ? "started" : "upcoming";
    return { slug: phase.slug, number: phase.number, title: phase.title, lessonCount: phase.lessonCount, status };
  }), [filteredPhases, phaseCounts, currentPhase]);
  const hasFilter = Boolean(searchQuery || selectedTier !== "all");
  function resetFilters() {
    setSearchQuery("");
    setSelectedTier("all");
  }

  if (error) return <div role="alert">{error} <button type="button" onClick={() => window.location.reload()}>Reload saved progress</button></div>;

  return (
    <div className="min-w-0 space-y-7">
      <header className="flex flex-wrap items-end justify-between gap-6 border-b border-border pb-7 pt-2">
        <div className="max-w-xl">
          <h1 className="text-4xl font-semibold leading-tight tracking-[-0.055em] text-foreground lg:text-5xl">Curriculum Explorer</h1>
          <p className="mt-3 max-w-lg text-base leading-relaxed text-muted-foreground">
            Find a phase by topic or level, then work through its lessons at your own pace.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-xs text-muted-foreground">
          <span>{stats.phaseCount} Phases</span>
          {stats.lessonCount > 0 && <span>{stats.lessonCount} Lessons</span>}
          {stats.quizCount > 0 && <span>{stats.quizCount} Quizzes</span>}
        </div>
      </header>

      {error && (
        <div role="alert" className="rounded-lg border border-status-warning/40 bg-status-warning/10 p-3 text-sm text-foreground">
          Saved roadmap progress is unreadable, but the curriculum catalog remains available. <button type="button" className="underline" onClick={() => window.location.reload()}>Reload saved progress</button>
        </div>
      )}

      <section aria-label="Browse curriculum phases">
        <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
          <div><h2 className="text-2xl font-semibold tracking-tight">Browse phases</h2><p className="mt-1 text-sm text-muted-foreground">Follow the sequence. Every phase is open to explore.</p></div>
          <div className="relative w-full sm:max-w-sm">
            <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filter by title, topic or phase"
              className="h-11 bg-card pl-10 pr-10 text-base sm:text-sm"
              aria-label="Filter phases"
            />
            {searchQuery && (
              <button type="button" aria-label="Clear search" onClick={() => setSearchQuery("")}
                className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-lg text-muted-foreground hover:text-foreground">
                <X aria-hidden="true" size={15} />
              </button>
            )}
          </div>
        </div>

        <div className="mb-5 space-y-3 rounded-2xl border border-border bg-card p-3 sm:p-4" role="group" aria-label="Curriculum controls">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter by tier">
            {["all", "foundations", "intermediate", "advanced", "mastery"].map((tier) => (
              <button key={tier} type="button" aria-pressed={selectedTier === tier} onClick={() => setSelectedTier(tier)}
                className={`min-h-9 sm:min-h-10 rounded-full border px-3 sm:px-4 text-xs sm:text-sm font-medium capitalize transition-colors ${selectedTier === tier ? "border-accent-cyan bg-accent-cyan text-[rgb(var(--action-foreground))]" : "border-border bg-transparent text-muted-foreground hover:border-foreground/50 hover:text-foreground"}`}>
                {tier}
              </button>
            ))}
          </div>
          {(() => {
            const jumpButton = (
              <button type="button" disabled={!currentPhase} onClick={() => {
                resetFilters();
                setView("list");
                setCollapsed(values => values.filter(slug => slug !== currentPhase));
                setJumpRequested(true);
              }} className="min-h-10 sm:min-h-11 rounded border border-accent-cyan/40 bg-accent-cyan/10 px-3 text-sm font-medium text-accent-cyan disabled:opacity-50">Jump to My Phase</button>
            );
            const bulkGroup = (
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Expand and collapse phases">
                <button type="button" onClick={() => setCollapsed([])} className="min-h-10 sm:min-h-11 rounded border border-border px-3 text-sm">Expand All</button>
                <button type="button" onClick={() => setCollapsed(initialPhases.map(phase => phase.slug))} className="min-h-10 sm:min-h-11 rounded border border-border px-3 text-sm">Collapse All</button>
                <button type="button" onClick={() => setCollapsed(initialPhases.filter(phase => phase.lessonCount > 0 && (phaseCounts.get(phase.slug)?.completed ?? 0) >= phase.lessonCount).map(phase => phase.slug))} className="min-h-10 sm:min-h-11 rounded border border-border px-3 text-sm">Collapse completed phases</button>
              </div>
            );
            return compactTools ? (
              <>
                {jumpButton}
                <details className="group/tools">
                  <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 text-sm font-medium text-muted-foreground [&::-webkit-details-marker]:hidden">
                    Phase tools
                    <ChevronDown aria-hidden="true" size={15} className="transition-transform group-open/tools:rotate-180" />
                  </summary>
                  <div className="pt-2">{bulkGroup}</div>
                </details>
              </>
            ) : (
              <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Phase navigation">
                {jumpButton}
                {bulkGroup}
              </div>
            );
          })()}
          <div className="flex min-h-8 items-center justify-between gap-4 border-t border-border/60 pt-3">
            <p role="status" className="text-sm text-muted-foreground">
              {filteredPhases.length} of {initialPhases.length} phases
            </p>
            {hasFilter && filteredPhases.length > 0 && (
              <button type="button" onClick={resetFilters} className="min-h-9 text-sm font-medium text-accent-cyan underline-offset-4 hover:underline">
                Reset filters
              </button>
            )}
          </div>
        </div>

        {filteredPhases.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-14 text-center">
            <Search className="mx-auto mb-3 h-6 w-6 text-muted-foreground" aria-hidden="true" />
            <h3 className="text-lg font-semibold">No matching phases found</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">Try another topic or clear your filters to see the full curriculum.</p>
            <button type="button" onClick={resetFilters} className="mt-4 min-h-11 rounded-lg border border-border px-4 text-sm font-semibold hover:bg-muted">Reset Filters</button>
          </div>
        ) : (
          <div>
          <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              aria-pressed={flat}
              onClick={() => setFlat(!flat)}
              className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] border border-border bg-surface px-3.5 text-sm font-medium text-foreground transition-colors hover:border-action hover:text-action"
            >
              {flat ? "Show spine view" : "Show flat list"}
            </button>
            <div className="flex items-center gap-2">
              <div role="group" aria-label="Curriculum view" className="inline-flex rounded-full border border-border p-0.5">
                {(["list", "map"] as const).map((v) => (
                  <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)}
                    className={`min-h-9 rounded-full px-3.5 text-xs font-semibold capitalize ${view === v ? "bg-accent-cyan text-[rgb(var(--action-foreground))]" : "text-muted-foreground hover:text-foreground"}`}>
                    {v === "list" ? "List" : "Spatial map"}
                  </button>
                ))}
              </div>
              <div className="hidden md:flex flex-wrap items-center gap-4 text-xs text-muted-foreground" aria-hidden="true">
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 bg-action" /> Completed / Current</span>
                <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 border border-depth bg-background" /> Ahead on path</span>
              </div>
            </div>
          </div>
            {view === "map" ? (
              <SpatialMap phases={mapPhases} />
            ) : (
            <ol className={`phase-sequence ${flat ? "phase-flat" : ""}`} aria-label="Ordered curriculum phases">
              {filteredPhases.map((phase) => {
                const { started, completed } = phaseCounts.get(phase.slug) ?? { started: 0, completed: 0 };
                const isComplete = phase.lessonCount > 0 && completed >= phase.lessonCount;
                const isCurrent = phase.slug === currentPhase;
                const percent = phase.lessonCount > 0 ? Math.min(100, Math.round(completed / phase.lessonCount * 100)) : 0;
                return (
                  <li key={phase.slug} data-state={isComplete ? "complete" : isCurrent ? "current" : "future"}>
                    <article className="phase-surface group relative min-w-0 p-5 sm:p-6">
                      <div className="phase-marker" aria-hidden="true">{String(phase.number).padStart(2, "0")}</div>
                      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-semibold text-action">Phase <span className="font-mono">{String(phase.number).padStart(2, "0")}</span></span>
                        <span aria-hidden="true" className="h-3 w-px bg-border" />
                        <span className="text-muted-foreground">{phase.tier}</span>
                        {isComplete ? <span className="ml-auto flex items-center gap-1 font-medium text-action"><CheckCircle size={14} /> Done</span>
                          : isCurrent ? <span className="ml-auto font-medium text-action">{started > 0 ? "In Progress" : "Up next"}</span>
                            : started > 0 && <span className="ml-auto font-medium text-action">In Progress</span>}
                      </div>
                      <h3 id={`phase-${phase.slug}`} tabIndex={-1} className="scroll-mt-24 text-xl font-semibold leading-snug tracking-tight text-foreground group-hover:text-accent-cyan">{phase.title}</h3>
                      <button type="button" aria-expanded={!collapsed.includes(phase.slug)} aria-controls={`phase-details-${phase.slug}`} onClick={() => setCollapsed(values => values.includes(phase.slug) ? values.filter(slug => slug !== phase.slug) : [...values, phase.slug])} className="mt-2 min-h-10 text-sm font-medium text-action">
                        {collapsed.includes(phase.slug) ? "Show phase details" : "Hide phase details"}
                      </button>
                      <div id={`phase-details-${phase.slug}`} hidden={collapsed.includes(phase.slug)}>
                      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{phase.description}</p>
                      <details className="mt-3"><summary className="min-h-10 cursor-pointer text-sm font-medium">Topics in this phase</summary>
                        <ul aria-label="Topics" className="mt-4 flex flex-wrap gap-x-1.5 gap-y-1 text-xs text-muted-foreground">
                          {phase.topics.map((topic) => <li key={topic} className="rounded-md bg-muted px-2 py-1">{topic}</li>)}
                        </ul></details>
                      </div>
                      <div className="mt-auto pt-5">
                        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border pt-3 text-xs text-muted-foreground">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span className="inline-flex items-center gap-1.5"><BookOpen size={14} aria-hidden="true" />{completed} / {phase.lessonCount} lessons completed</span>
                            <span className="inline-flex items-center gap-1.5"><Clock size={14} aria-hidden="true" />~{phase.estimatedHours} hrs</span>
                          </div>
                          <Link href={`/curriculum/${phase.slug}`} aria-label={`${started && !isComplete ? "Resume Phase" : "Explore Phase"} — ${phase.title}`}
                            className="inline-flex min-h-10 items-center gap-2 rounded text-sm font-semibold text-accent-cyan focus-visible:outline-offset-4">
                            {started > 0 && !isComplete ? "Resume Phase" : "Explore Phase"}
                          </Link>
                        </div>
                        <div role="progressbar" aria-label={`Phase ${phase.number} lesson progress`} aria-valuenow={percent}
                          aria-valuemin={0} aria-valuemax={100} className="mt-1.5 h-1 overflow-hidden rounded-full bg-muted">
                          <div className="h-full bg-accent-cyan" style={{ width: `${percent}%` }} />
                        </div>
                      </div>
                    </article></li>
                );
              })}
            </ol>)}</div>
        )}
      </section>

      <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-4 text-xs leading-relaxed text-muted-foreground">
        <p>AI Engineer OS curriculum · Attribution and license details are maintained in the project notices.</p>
        {stats.commitSha && <span className="flex items-center gap-1.5 font-mono"><GitCommit size={14} aria-hidden="true" /> Revision {stats.commitSha.slice(0, 7)}</span>}
      </footer>
    </div>
  );
}
