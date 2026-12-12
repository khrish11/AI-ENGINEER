"use client";

import Link from "next/link";
import { ArrowRight, Route } from "lucide-react";
import { useRoadmap } from "@/hooks/useRoadmap";
import { useCurrentWeek } from "@/hooks/useCurrentWeek";
import { useRoadmapProgress } from "@/hooks/useRoadmapProgress";
import { formatMinutes, trackById } from "@/lib/roadmap/config";
import { formatLongDate } from "@/lib/roadmap/dates";
import { phaseTitle } from "@/lib/roadmap/placement";
import { PhasePath } from "@/components/curriculum/phase-path";
import styles from "@/app/dashboard/dashboard.module.css";

const PACE_LABEL = {
  ahead: "Ahead of pace",
  "on-track": "On track",
  behind: "Behind pace",
} as const;

export function RoadmapSummaryCard() {
  const { ready, loading, store, plan, settings, completion } = useRoadmap();
  const weekView = useCurrentWeek(plan, completion);
  const progress = useRoadmapProgress(store, completion);

  if (loading) {
    return <div className={styles.heroLoading} role="status" aria-busy="true">Loading your roadmap…</div>;
  }

  const hasPlan = ready && plan && settings;
  const nextLesson = hasPlan ? weekView.items[0] : undefined;
  const track = hasPlan ? trackById[settings.trackId] : null;
  const heading = !hasPlan ? "Plan your learning week." : nextLesson?.title ?? "Your week is clear.";

  return (
    <section className={styles.roadmap} aria-labelledby="dashboard-roadmap-heading">
      <div className={styles.roadmapTop}>
        <PhasePath />
        <div className={styles.roadmapCopy}>
          <p className={styles.eyebrow}>
            <Route size={16} aria-hidden="true" />
            {track ? track.name : "Personal roadmap"}
            {hasPlan && weekView.week && <span>Week {weekView.week.weekNumber}</span>}
          </p>
          <h2 id="dashboard-roadmap-heading">{heading}</h2>
          <p className={styles.heroDescription}>
            {!hasPlan
              ? "Choose a track, tell us what you already know, and fit the curriculum to your study hours."
              : nextLesson
                ? `${phaseTitle(nextLesson.phaseSlug)} (${formatMinutes(nextLesson.allocatedMinutes)})`
                : "Open your timeline to review your plan and see what’s coming up."}
          </p>
          <div className={styles.heroActions}>
            {!hasPlan ? (
              <Link href="/onboarding" className={styles.primary} data-testid="dashboard-start-onboarding">
                Build my roadmap <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ) : nextLesson ? (
              <Link href={`/curriculum/${nextLesson.occurrenceId}`} className={styles.primary} data-testid="dashboard-continue-lesson">
                Continue lesson <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ) : (
              <Link href="/roadmap" className={styles.primary}>Open roadmap <ArrowRight size={16} aria-hidden="true" /></Link>
            )}
            {nextLesson ? (
              <Link href="/roadmap" className={styles.heroLink}>Open roadmap</Link>
            ) : !hasPlan && (
              <Link href="/curriculum" className={styles.heroLink}>Browse curriculum</Link>
            )}
          </div>
        </div>
      </div>
      {hasPlan && (
        <div className={styles.planFooter}>
          <div className={styles.planProgress}>
            <div>
              <strong>{progress.completedRequired} of {progress.totalRequired} planned lessons complete</strong>
              <span>{progress.percent}%</span>
            </div>
            <progress value={progress.percent} max={100} aria-label="Roadmap progress" />
          </div>
          <dl className={styles.planFacts}>
            <div><dt>This week</dt><dd>{weekView.items.length} tasks left</dd></div>
            <div><dt>Projected finish</dt><dd>{progress.projectedEnd ? formatLongDate(progress.projectedEnd) : "—"}</dd></div>
            <div><dt>Plan workload</dt><dd>{formatMinutes(progress.analysis?.requiredMinutes ?? plan.summary.totalMinutes)}</dd></div>
          </dl>
          <div className={styles.planMeta}>
            <span>{PACE_LABEL[progress.pace]}, {progress.analysis?.feasibility ?? "achievable"}, {weekView.overdueCount} overdue</span>
            <Link href="/roadmap/paths" className={styles.textLink}>Compare tracks</Link>
          </div>
        </div>
      )}
    </section>
  );
}
