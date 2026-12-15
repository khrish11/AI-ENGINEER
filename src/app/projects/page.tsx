"use client";

import * as React from "react";
import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageLayout } from "@/components/page-layout";
import { useAllProjectProgress } from "@/hooks/useProjectProgress";
import { useAllProjectEvidence } from "@/hooks/useProjectEvidence";
import { filterProjects, projectCatalog } from "@/lib/projects/catalog";
import type { ProjectDefinition, ProjectLevel } from "@/lib/projects/schema";
import { auditPrerequisites } from "@/lib/projects/completion";
import { ProjectArt } from "@/components/projects/project-art";
import { Clock, FolderKanban } from "lucide-react";

const LEVELS: ProjectLevel[] = ["beginner", "intermediate", "advanced", "capstone"];

const FILTER_ACRONYMS = new Set(["ai", "api", "cli", "llm", "mcp", "ml", "nlp", "rag", "sql", "ui"]);

function labelizeFilterOption(slug: string): string {
  return slug
    .replace(/[-_]+/g, " ")
    .replace(/\b\w+/g, (word) =>
      FILTER_ACRONYMS.has(word.toLowerCase())
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1)
    );
}

export default function ProjectsPage() {
  const [search, setSearch] = React.useState("");
  const [levels, setLevels] = React.useState<ProjectLevel[]>([]);
  const [phaseSlug, setPhaseSlug] = React.useState<string>("all");
  const [skill, setSkill] = React.useState<string>("all");
  const [track, setTrack] = React.useState<string>("all");

  const progressByProject = useProjectCompletionSummary();
  const completedProjectIds = React.useMemo(
    () =>
      new Set(
        projectCatalog
          .filter((p) => (progressByProject.get(p.id) ?? "not_started") === "completed" || (progressByProject.get(p.id) ?? "") === "mastered")
          .map((p) => p.id)
      ),
    [progressByProject]
  );

  const phaseOptions = React.useMemo(() => {
    const slugs = new Set<string>();
    for (const project of projectCatalog) for (const p of project.phaseSlugs) slugs.add(p);
    return [...slugs].sort();
  }, []);

  const skillOptions = React.useMemo(() => {
    const skills = new Set<string>();
    for (const project of projectCatalog) for (const s of project.skills) skills.add(s);
    return [...skills].sort();
  }, []);

  const trackOptions = React.useMemo(() => {
    const tracks = new Set<string>();
    for (const project of projectCatalog) for (const t of project.relevantTracks) tracks.add(t);
    return [...tracks].sort();
  }, []);

  const filtered = React.useMemo(
    () =>
      filterProjects({
        level: levels.length ? levels : undefined,
        phaseSlugs: phaseSlug === "all" ? undefined : [phaseSlug],
        skillIds: skill === "all" ? undefined : [skill],
        trackIds: track === "all" ? undefined : [track],
        status: "active" as const,
        search,
      }),
    [levels, phaseSlug, skill, track, search]
  );

  const advancedFilterCount =
    (phaseSlug !== "all" ? 1 : 0) + (skill !== "all" ? 1 : 0) + (track !== "all" ? 1 : 0);

  return (
    <PageLayout>
      <div className="container mx-auto px-4 md:px-6 py-6 md:py-8 space-y-8 max-w-7xl">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-border">
          <div>
            <p className="obs-eyebrow mb-1">Proof-of-work studio</p>
            <div className="flex items-center gap-2.5 mb-1.5">
              <h1 className="text-4xl font-semibold leading-tight tracking-[-0.055em] text-foreground">Project Studio</h1>
              <Badge variant="secondary">Proof-of-Work</Badge>
            </div>
            <p className="text-sm text-muted-foreground max-w-2xl">
              Structured engineering projects with milestones, deliverables, evidence, and
              self-assessed rubrics. Completion requires real milestone work and attached
              evidence — opening a page is never enough.
            </p>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="text-xs text-muted-foreground space-y-1">
            <span>Search</span>
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Vector RAG, attention, MCP…"
              aria-label="Search projects"
            />
          </label>
          <fieldset className="text-xs text-muted-foreground">
            <legend className="mb-1">Level</legend>
            <div className="flex flex-wrap gap-1">
              {LEVELS.map((level) => (
                <button
                  key={level}
                  type="button"
                  aria-pressed={levels.includes(level)}
                  className={`rounded-md border px-2 py-1 capitalize ${
                    levels.includes(level)
                      ? "border-accent-cyan bg-accent-cyan/10 text-accent-cyan"
                      : "border-border bg-surface"
                  }`}
                  onClick={() =>
                    setLevels((current) =>
                      current.includes(level)
                        ? current.filter((l) => l !== level)
                        : [...current, level]
                    )
                  }
                >
                  {level}
                </button>
              ))}
            </div>
          </fieldset>
        </div>

        <details className="group rounded-lg border border-border bg-surface/50">
          <summary className="flex min-h-10 cursor-pointer items-center justify-between gap-3 px-3 text-sm font-medium text-foreground select-none">
            <span>
              Advanced filters
              {advancedFilterCount > 0 && (
                <span className="ml-2 rounded-full bg-accent-cyan/15 px-2 py-0.5 text-xs font-semibold text-accent-cyan">
                  {advancedFilterCount} active
                </span>
              )}
            </span>
            <span className="text-xs text-muted-foreground">Phase, skill, track</span>
          </summary>
          <div className="grid gap-3 border-t border-border/60 px-3 py-3 sm:grid-cols-3">
            <label className="text-xs text-muted-foreground space-y-1">
              <span>Phase</span>
              <select
                className="h-9 w-full rounded-lg border border-border bg-surface px-2 text-sm text-foreground"
                value={phaseSlug}
                onChange={(e) => setPhaseSlug(e.target.value)}
                aria-label="Filter by phase"
              >
                <option value="all">All phases</option>
                {phaseOptions.map((slug) => (
                  <option key={slug} value={slug}>{labelizeFilterOption(slug)}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted-foreground space-y-1">
              <span>Skill</span>
              <select
                className="h-9 w-full rounded-lg border border-border bg-surface px-2 text-sm text-foreground"
                value={skill}
                onChange={(e) => setSkill(e.target.value)}
                aria-label="Filter by skill"
              >
                <option value="all">All skills</option>
                {skillOptions.map((s) => (
                  <option key={s} value={s}>{labelizeFilterOption(s)}</option>
                ))}
              </select>
            </label>
            <label className="text-xs text-muted-foreground space-y-1">
              <span>Track</span>
              <select
                className="h-9 w-full rounded-lg border border-border bg-surface px-2 text-sm text-foreground"
                value={track}
                onChange={(e) => setTrack(e.target.value)}
                aria-label="Filter by career track"
              >
                <option value="all">All tracks</option>
                {trackOptions.map((t) => (
                  <option key={t} value={t}>{labelizeFilterOption(t)}</option>
                ))}
              </select>
            </label>
          </div>
          {advancedFilterCount > 0 && (
            <div className="flex justify-end border-t border-border/60 px-3 py-2">
              <button
                type="button"
                className="text-xs font-medium text-accent-cyan hover:underline"
                onClick={() => {
                  setPhaseSlug("all");
                  setSkill("all");
                  setTrack("all");
                }}
              >
                Clear advanced filters
              </button>
            </div>
          )}
        </details>

        <p className="text-xs text-muted-foreground" data-testid="project-count">
          {filtered.length} of {projectCatalog.length} projects
        </p>

        {(() => {
          const toBuild = filtered.filter((p) => (progressByProject.get(p.id) ?? "not_started") === "not_started");
          const inProgress = filtered.filter((p) => (progressByProject.get(p.id) ?? "not_started") === "in_progress");
          const milestonesDone = filtered.filter((p) => {
            const st = progressByProject.get(p.id) ?? "not_started";
            return st === "submitted" || st === "completed" || st === "mastered";
          });
          const activeBoard = inProgress.length > 0 || milestonesDone.length > 0;

          if (filtered.length === 0) {
            return (
              <Card variant="surface" className="text-center p-10 border-dashed">
                <FolderKanban className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                <h3 className="text-base font-semibold mb-1">No projects match those filters</h3>
                <p className="text-sm text-muted-foreground">Try clearing a filter or the search box.</p>
              </Card>
            );
          }

          const renderEmptyStage = (message: string) => (
            <div className="rounded-[var(--radius-content)] border border-dashed border-border/80 bg-surface/40 px-4 py-8 text-center">
              <p className="text-sm text-muted-foreground">{message}</p>
            </div>
          );

          if (!activeBoard) {
            const tierBuckets = [
              { id: "foundations", label: "Foundations · Phases 00–05", match: (n: number) => n <= 5 },
              { id: "intermediate", label: "Intermediate · Phases 06–09", match: (n: number) => n >= 6 && n <= 9 },
              { id: "advanced", label: "Advanced · Phases 10–14", match: (n: number) => n >= 10 && n <= 14 },
              { id: "mastery", label: "Mastery & Capstones · Phases 15–19", match: (n: number) => n >= 15 },
            ]
              .map((tier) => ({
                ...tier,
                items: toBuild.filter((project) => {
                  const phaseNum = parseInt(project.phaseSlugs[0] ?? "0", 10);
                  return tier.match(Number.isNaN(phaseNum) ? 0 : phaseNum);
                }),
              }))
              .filter((tier) => tier.items.length > 0);
            const hasProjectFilter = Boolean(
              search || levels.length > 0 || phaseSlug !== "all" || skill !== "all" || track !== "all"
            );

            return (
              <div className="grid items-start gap-6 xl:grid-cols-3">
                <section aria-label="To build" className="min-w-0 border-t-2 border-border pt-4 xl:col-span-2">
                  <h2 className="mb-4 flex items-center justify-between text-lg font-semibold">
                    To build
                    <span className="font-mono text-sm text-muted-foreground">{toBuild.length}</span>
                  </h2>
                  <div className="space-y-4">
                    {tierBuckets.map((tier, tierIdx) => (
                      <details
                        key={tier.id}
                        open={hasProjectFilter || tierIdx === 0}
                        className="rounded-[var(--radius-content)] border border-border bg-surface/30 px-4 py-3"
                      >
                        <summary className="flex cursor-pointer items-center justify-between gap-3 py-1 text-sm font-semibold text-foreground select-none">
                          <span>{tier.label}</span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {tier.items.length} project{tier.items.length === 1 ? "" : "s"}
                          </span>
                        </summary>
                        <div className="mt-4 grid gap-4 md:grid-cols-2">
                          {tier.items.map((project) => (
                            <ProjectCard
                              key={project.id}
                              project={project}
                              status={progressByProject.get(project.id) ?? "not_started"}
                              prereqMissing={auditPrerequisites(project, completedProjectIds).missing}
                            />
                          ))}
                        </div>
                      </details>
                    ))}
                  </div>
                </section>
                <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-1">
                  <section aria-label="In progress" className="min-w-0 border-t-2 border-border pt-4">
                    <h2 className="mb-4 flex items-center justify-between text-lg font-semibold">
                      In progress
                      <span className="font-mono text-sm text-muted-foreground">0</span>
                    </h2>
                    {renderEmptyStage("Start any project milestone to track it here.")}
                  </section>
                  <section aria-label="Milestones done" className="min-w-0 border-t-2 border-border pt-4">
                    <h2 className="mb-4 flex items-center justify-between text-lg font-semibold">
                      Milestones done
                      <span className="font-mono text-sm text-muted-foreground">0</span>
                    </h2>
                    {renderEmptyStage("Completed project milestones appear here.")}
                  </section>
                </div>
              </div>
            );
          }

          return (
            <div className="grid items-start gap-6 xl:grid-cols-3">
              {([
                ["To build", toBuild, "All filtered projects are underway or completed."],
                ["In progress", inProgress, "No projects currently in progress."],
                ["Milestones done", milestonesDone, "No completed project milestones yet."],
              ] as const).map(([label, items, emptyMessage]) => (
                <section key={label} aria-label={label} className="min-w-0 border-t-2 border-border pt-4">
                  <h2 className="mb-4 flex items-center justify-between text-lg font-semibold">
                    {label}
                    <span className="font-mono text-sm text-muted-foreground">{items.length}</span>
                  </h2>
                  {items.length > 0 ? (
                    <div className="space-y-4">
                      {items.map((project) => (
                        <ProjectCard
                          key={project.id}
                          project={project}
                          status={progressByProject.get(project.id) ?? "not_started"}
                          prereqMissing={auditPrerequisites(project, completedProjectIds).missing}
                        />
                      ))}
                    </div>
                  ) : (
                    renderEmptyStage(emptyMessage)
                  )}
                </section>
              ))}
            </div>
          );
        })()}
      </div>
    </PageLayout>
  );
}

/** Small helper: merges Phase 4 milestone records into ProjectStatus summaries. */
function useProjectCompletionSummary(): Map<string, string> {
  const progress = useAllProjectProgress();
  const evidence = useAllProjectEvidence();
  return React.useMemo(() => {
    const summary = new Map<string, string>();
    const milestoneStateByProject = new Map<string, number>();
    for (const row of progress) {
      milestoneStateByProject.set(row.projectId, (milestoneStateByProject.get(row.projectId) ?? 0) + 1);
    }
    const next = new Map<string, string>();
    for (const project of projectCatalog) {
      const doneMilestones = progress.filter(
        (row) => row.projectId === project.id && row.completed
      ).length;
      const hasEvidence = evidence.some((row) => row.projectId === project.id);
      if (doneMilestones === 0 && !hasEvidence) {
        next.set(project.id, "not_started");
      } else if (doneMilestones < project.milestones.filter((m) => m.required).length) {
        next.set(project.id, "in_progress");
      } else {
        next.set(project.id, "submitted");
      }
    }
    void milestoneStateByProject;
    void summary;
    return next;
  }, [progress, evidence]);
}

const LEVEL_BADGE: Record<ProjectLevel, "success" | "info" | "warning" | "secondary"> = {
  beginner: "success",
  intermediate: "info",
  advanced: "warning",
  capstone: "secondary",
};

function ProjectCard({
  project,
  status,
  prereqMissing,
}: {
  project: ProjectDefinition;
  status: string;
  prereqMissing: string[];
}) {
  return (
    <Card variant="interactive" className="obs-tilt flex flex-col justify-between">
      <CardHeader className="pb-3">
        <ProjectArt project={project} />
        <div className="flex items-center justify-between mb-2">
          <Badge variant={LEVEL_BADGE[project.level]} className="capitalize">
            {project.level}
          </Badge>
          <Link href={`/curriculum/${project.phaseSlugs[0]}`} className="font-mono text-xs text-depth hover:text-action underline underline-offset-4">
            Phase {String(parseInt(project.phaseSlugs[0], 10)).padStart(2, "0")}
          </Link>
        </div>
        <CardTitle className="text-lg font-bold">{project.title}</CardTitle>
        <CardDescription className="line-clamp-2">{project.description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-1">
          {project.skills.slice(0, 4).map((skill) => (
            <Badge key={skill} variant="muted" className="text-[10px]">
              {skill}
            </Badge>
          ))}
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" /> ~{project.estimatedHours}h
          </span>
          <span data-testid={`project-progress-${project.slug}`}>
            {status === "not_started"
              ? "Not started"
              : status === "in_progress"
                ? "In progress"
                : "Milestones done"}
          </span>
        </div>
        {prereqMissing.length > 0 && project.level === "capstone" && (
          <p className="text-[11px] text-status-warning">
            Prerequisites recommended first: {prereqMissing.map((slug) => slug.replace("proj-", "")).join(", ")}
          </p>
        )}
      </CardContent>
      <CardFooter>
        <Link href={`/projects/${project.slug}`} className="w-full">
          <Button variant="outline" className="w-full gap-1.5" data-testid={`open-project-${project.slug}`}>
            {status === "not_started" ? "Start" : "Continue"}
          </Button>
        </Link>
      </CardFooter>
    </Card>
  );
}
