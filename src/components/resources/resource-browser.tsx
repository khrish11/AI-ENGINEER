"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ResourceList } from "@/components/resources/resource-list";
import { typeMeta } from "@/components/resources/resource-card";
import type { ResourceView } from "@/lib/resources/service";
import { RESOURCE_TYPES, type ResourceType } from "@/lib/resources/types";
import { cn } from "@/lib/utils";
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal, X } from "lucide-react";

const PAGE_SIZE = 12;

export interface ResourceBrowserFilters {
  q: string;
  type: string;
  phase: string;
}

export interface PhaseOption {
  value: string;
  label: string;
  count: number;
}

export interface ResourceBrowserProps {
  resources: ResourceView[];
  phases: PhaseOption[];
  initialFilters: ResourceBrowserFilters;
}

const SORT_OPTIONS = [
  { value: "recommended", label: "Recommended first" },
  { value: "title", label: "A–Z" },
] as const;

function matchesQuery(resource: ResourceView, query: string): boolean {
  if (!query) return true;
  const q = query.toLowerCase();
  const haystack = [
    resource.title,
    resource.description ?? "",
    resource.organization ?? "",
    resource.authorName ?? "",
    resource.sourcePlatform ?? "",
    ...resource.tags,
    resource.github ? `${resource.github.owner}/${resource.github.repository}` : "",
    resource.paper?.title ?? "",
    resource.youtube?.channelName ?? "",
    ...resource.lessons.map((l) => `${l.lessonTitle} ${l.phaseSlug}`),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

export function ResourceBrowser({
  resources,
  phases,
  initialFilters,
}: ResourceBrowserProps) {
  const router = useRouter();
  const [query, setQuery] = React.useState(initialFilters.q);
  const [type, setType] = React.useState(initialFilters.type || "all");
  const [phase, setPhase] = React.useState(initialFilters.phase || "all");
  const [showAllPhases, setShowAllPhases] = React.useState(
    Boolean(initialFilters.q || (initialFilters.type && initialFilters.type !== "all") || (initialFilters.phase && initialFilters.phase !== "all"))
  );
  const [currentPage, setCurrentPage] = React.useState(1);
  const [sort, setSort] = React.useState<(typeof SORT_OPTIONS)[number]["value"]>(
    "recommended"
  );

  const defaultPhase = phases[0] ?? null;
  const usingDefaultScope =
    !showAllPhases && query.trim() === "" && type === "all" && phase === "all" && Boolean(defaultPhase);

  const typeCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const r of resources) counts[r.type] = (counts[r.type] ?? 0) + 1;
    return counts;
  }, [resources]);

  const phaseLabelBySlug = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const p of phases) map.set(p.value, p.label);
    return map;
  }, [phases]);

  const filtered = React.useMemo(() => {
    const effectivePhase = usingDefaultScope ? defaultPhase!.value : phase;
    const list = resources.filter((r) => {
      if (type !== "all" && r.type !== type) return false;
      if (effectivePhase !== "all" && !r.lessons.some((l) => l.phaseSlug === effectivePhase))
        return false;
      return matchesQuery(r, query);
    });

    return [...list].sort((a, b) => {
      if (sort === "title") return a.title.localeCompare(b.title);
      const aRec = a.lessons.some((l) => l.recommended) ? 1 : 0;
      const bRec = b.lessons.some((l) => l.recommended) ? 1 : 0;
      if (aRec !== bRec) return bRec - aRec;
      if (b.bestScore !== a.bestScore) return b.bestScore - a.bestScore;
      return a.title.localeCompare(b.title);
    });
  }, [resources, type, phase, query, sort, usingDefaultScope, defaultPhase]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const paginated = React.useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filtered.slice(start, start + PAGE_SIZE);
  }, [filtered, safePage]);

  const groupedByPhase = React.useMemo(() => {
    const activePhaseFilter = usingDefaultScope ? defaultPhase!.value : phase !== "all" ? phase : null;
    const groups = new Map<string, { phaseSlug: string; label: string; items: ResourceView[] }>();
    for (const resource of paginated) {
      const matchedLesson = activePhaseFilter
        ? resource.lessons.find((l) => l.phaseSlug === activePhaseFilter)
        : resource.lessons[0];
      const slug = matchedLesson?.phaseSlug ?? "general";
      const label =
        phaseLabelBySlug.get(slug) ??
        (slug === "general" ? "Cross-curriculum references" : slug);
      const existing = groups.get(slug);
      if (existing) {
        existing.items.push(resource);
      } else {
        groups.set(slug, { phaseSlug: slug, label, items: [resource] });
      }
    }
    return [...groups.values()].sort((a, b) => a.phaseSlug.localeCompare(b.phaseSlug));
  }, [paginated, usingDefaultScope, defaultPhase, phase, phaseLabelBySlug]);

  React.useEffect(() => {
    setCurrentPage(1);
  }, [query, type, phase, sort, showAllPhases]);

  // Keep the URL in sync so filtered views are shareable/bookmarkable.
  React.useEffect(() => {
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (type !== "all") params.set("type", type);
    if (phase !== "all") params.set("phase", phase);
    const qs = params.toString();
    router.replace(qs ? `/resources?${qs}` : "/resources", { scroll: false });
  }, [query, type, phase, router]);

  const hasActiveFilters =
    query !== "" || type !== "all" || phase !== "all";

  const clearFilters = () => {
    setQuery("");
    setType("all");
    setPhase("all");
    setShowAllPhases(false);
    setCurrentPage(1);
  };

  return (
    <div className="space-y-6">
      {/* Filter toolbar */}
      <div className="rounded-xl border border-border bg-surface/60 p-4 space-y-4">
        <div className="flex flex-col xl:flex-row gap-3">
          <div className="relative min-w-0 flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search resources, authors, tags, or lessons…"
              className="pl-9"
              aria-label="Search resources"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="grid min-w-0 gap-3 sm:grid-cols-2">
            <select
              value={usingDefaultScope ? defaultPhase!.value : phase}
              onChange={(e) => {
                const next = e.target.value;
                setPhase(next);
                setShowAllPhases(next === "all");
              }}
              aria-label="Filter by phase"
              className="h-10 min-w-0 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
            >
              <option value="all">All phases</option>
              {phases.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label} ({p.count})
                </option>
              ))}
            </select>

            <select
              value={sort}
              onChange={(e) =>
                setSort(e.target.value as (typeof SORT_OPTIONS)[number]["value"])
              }
              aria-label="Sort resources"
              className="h-10 min-w-0 w-full rounded-lg border border-border bg-surface px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-cyan"
            >
              {SORT_OPTIONS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Type filter pills */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1 text-xs font-semibold text-muted-foreground">
            <SlidersHorizontal className="w-3.5 h-3.5" /> Type
          </span>
          <button type="button" onClick={() => setType("all")}>
            <Badge
              variant={type === "all" ? "default" : "muted"}
              className={cn("cursor-pointer", type === "all" && "ring-1 ring-accent-cyan/40")}
            >
              All ({resources.length})
            </Badge>
          </button>
          {RESOURCE_TYPES.filter((t) => (typeCounts[t] ?? 0) > 0).map((t) => {
            const meta = typeMeta(t as ResourceType);
            const isActive = type === t;
            return (
              <button key={t} type="button" onClick={() => setType(t)}>
                <Badge
                  variant={isActive ? meta.variant : "muted"}
                  className={cn(
                    "cursor-pointer gap-1",
                    isActive && "ring-1 ring-accent-cyan/40"
                  )}
                >
                  <meta.Icon className="w-3 h-3" />
                  {meta.label} ({typeCounts[t]})
                </Badge>
              </button>
            );
          })}
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              onClick={clearFilters}
              className="gap-1 text-xs ml-auto"
            >
              <X className="w-3.5 h-3.5" /> Clear filters
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground" role="status">
          Showing{" "}
          <span className="font-mono font-semibold text-foreground">{paginated.length}</span>{" "}
          of <span className="font-mono font-semibold text-foreground">{filtered.length}</span>{" "}
          {usingDefaultScope ? `resources in ${defaultPhase?.label}` : `matching resources (${resources.length} total)`}
        </p>
        <div className="flex items-center gap-2">
          {usingDefaultScope ? (
            <Button variant="outline" size="sm" onClick={() => setShowAllPhases(true)}>
              Show all phases
            </Button>
          ) : !hasActiveFilters && defaultPhase ? (
            <Button variant="ghost" size="sm" onClick={() => setShowAllPhases(false)}>
              Focus on {defaultPhase.label.split(" · ")[0]}
            </Button>
          ) : null}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-[var(--radius-content)] border border-dashed border-border bg-surface/40 p-10 text-center space-y-3">
          <h3 className="text-base font-semibold text-foreground">No resources match these filters</h3>
          <p className="text-sm text-muted-foreground max-w-md mx-auto">
            Try another keyword, resource type, or phase to view matching references.
          </p>
          {hasActiveFilters && (
            <Button variant="outline" size="sm" onClick={clearFilters}>
              Clear filters
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {groupedByPhase.map((group) => (
            <section key={group.phaseSlug} aria-label={group.label} className="space-y-4">
              <div className="flex items-baseline justify-between gap-3 border-b border-border pb-2">
                <h2 className="text-lg font-semibold tracking-tight text-foreground">{group.label}</h2>
                <span className="font-mono text-xs text-muted-foreground">
                  {group.items.length} shown
                </span>
              </div>
              <ResourceList resources={group.items} />
            </section>
          ))}

          {totalPages > 1 && (
            <nav aria-label="Resources pagination" className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <p className="font-mono text-xs text-muted-foreground">
                Page {safePage} of {totalPages}
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="w-4 h-4" aria-hidden="true" /> Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={safePage >= totalPages}
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next <ChevronRight className="w-4 h-4" aria-hidden="true" />
                </Button>
              </div>
            </nav>
          )}
        </div>
      )}
    </div>
  );
}
