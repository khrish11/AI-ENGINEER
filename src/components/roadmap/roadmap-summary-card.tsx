"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Route } from "lucide-react";
import { useRoadmapSnapshot } from "@/hooks/useRoadmapSnapshot";
import { useCurrentWeek } from "@/hooks/useCurrentWeek";
import { useRoadmapProgress } from "@/hooks/useRoadmapProgress";
import { formatMinutes, trackById } from "@/lib/roadmap/config";
import { formatLongDate } from "@/lib/roadmap/dates";
import { phaseTitle } from "@/lib/roadmap/placement";
import { PhasePath } from "@/components/curriculum/phase-path";
import { nextActionableItem } from "@/lib/roadmap/next-action";
import { canonicalKeyForProgress } from "@/lib/roadmap/progress";
import styles from "@/app/dashboard/dashboard.module.css";

const PACE_LABEL = {
  ahead: "Ahead of pace",
  "on-track": "On track",
  behind: "Behind pace",
} as const;

export function RoadmapSummaryCard() {
  const { ready, loading, error, store, plan, settings, completion, progress: records } = useRoadmapSnapshot();
  const weekView = useCurrentWeek(plan, completion);
  const progress = useRoadmapProgress(store, completion);
  const hasPlan = ready && plan && settings;
  const nextLesson = hasPlan ? nextActionableItem(plan, completion.completed, settings.manuallyExcluded) : null;
  const nextId = nextLesson?.occurrenceId;
  const [objective, setObjective] = useState<{ id: string; text: string } | null>(null);
  useEffect(() => {
    if (!nextId) return;
    const controller = new AbortController();
    void fetch(`/api/v1/lessons/${nextLesson.phaseSlug}/${nextLesson.lessonSlug}`, { signal: controller.signal })
      .then(async response => {
        if (!response.ok) return;
        const body = await response.json();
        const text = body.data?.learningObjectives?.[0] ?? body.data?.tagline;
        if (typeof text === "string" && !controller.signal.aborted) setObjective({ id: nextId, text });
      }).catch(() => { /* The lesson remains accessible if its summary is unavailable. */ });
    return () => controller.abort();
  }, [nextId, nextLesson]);

  if (loading) {
    return <div className={styles.heroLoading} role="status" aria-busy="true">Loading your roadmap…</div>;
  }
  if (error) return <div role="alert" className={styles.heroLoading}>{error} <button type="button" onClick={() => window.location.reload()}>Reload saved progress</button></div>;

  const record = nextLesson ? records.find(row => canonicalKeyForProgress(row) === nextLesson.canonicalLessonKey) : undefined;
  // The saved flags do not encode which activities this lesson requires.
  // Its overview resolves those requirements from the real lesson content.
  const resumeTab = record?.readingComplete ? "overview" : "read";
  const track = hasPlan ? trackById[settings.trackId] : null;
  const heading = !hasPlan ? "Plan your learning week." : nextLesson?.title ?? "Your planned lessons are complete.";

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
                ? `${phaseTitle(nextLesson.phaseSlug)} · ${formatMinutes(nextLesson.minutes)} estimated lesson time`
                : "Review your completed roadmap or explore another topic at your own pace."}
          </p>
          {nextLesson && <div className="mt-3 space-y-2 text-sm leading-relaxed text-muted-foreground min-h-[4.75rem]">
            {objective && objective.id === nextId && <p><span className="font-medium text-foreground">Learning objective: </span>{objective.text}</p>}
            <p>{record?.status === "in_progress" ? "Resume your unfinished lesson. Your saved activities are preserved." : "This is the first unfinished lesson in your scheduled learning sequence, including any earlier work still outstanding."}</p>
          </div>}
          <div className={styles.heroActions}>
            {!hasPlan ? (
              <Link href="/onboarding" className={styles.primary} data-testid="dashboard-start-onboarding">
                Build my roadmap <ArrowRight size={16} aria-hidden="true" />
              </Link>
            ) : nextLesson ? (
              <Link href={`/curriculum/${nextLesson.occurrenceId}?tab=${resumeTab}`} className={styles.primary} data-testid="dashboard-continue-lesson">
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
