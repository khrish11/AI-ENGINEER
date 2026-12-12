"use client";

import Link from "next/link";
import { useAllLessonProgress } from "@/hooks/useProgressOverview";
import { occurrences } from "@/lib/roadmap/config";
import { phaseTitle } from "@/lib/roadmap/placement";

// Derive phase boundaries from canonical curriculum occurrences, never sample data.
const phases = [...new Set(occurrences.map(o => o.phaseSlug))].sort();
const totals = new Map(phases.map(slug => [slug, new Set(occurrences.filter(o => o.phaseSlug === slug && !o.isAlias).map(o => o.canonicalLessonKey)).size]));

export function PhasePath() {
  const { progress } = useAllLessonProgress();
  const done = new Map<string, number>();
  for (const row of progress) {
    if (row.phaseSlug && (row.status === "completed" || row.status === "mastered")) done.set(row.phaseSlug, (done.get(row.phaseSlug) ?? 0) + 1);
  }
  const current = phases.find(slug => (done.get(slug) ?? 0) < (totals.get(slug) ?? 0));
  return <figure className="phase-mini" aria-label="Your position in the curriculum">
    <ol className="phase-mini-path">
      {phases.map((slug, i) => {
        const completed = done.get(slug) ?? 0;
        const total = totals.get(slug) ?? 0;
        return <li key={slug} style={{ gridRow: Math.floor(i / 5) + 1, gridColumn: Math.floor(i / 5) % 2 ? 5 - i % 5 : i % 5 + 1 }} data-state={slug === current ? "current" : completed >= total ? "complete" : "future"}>
          <Link href={`/curriculum/${slug}`} title={`${phaseTitle(slug)}: ${completed} of ${total} lessons complete`} aria-label={`${phaseTitle(slug)}: ${completed} of ${total} lessons complete${slug === current ? ", first unfinished phase" : ""}`}>
            {String(i).padStart(2, "0")}
          </Link>
        </li>;
      })}
    </ol>
    <figcaption>{current ? `First unfinished: ${phaseTitle(current)}` : "All phases complete"}</figcaption>
  </figure>;
}
