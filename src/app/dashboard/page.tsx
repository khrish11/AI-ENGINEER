"use client";

import * as React from "react";
import Link from "next/link";
import {
  Award,
  Bookmark,
  BookOpen,
  Clock,
  Flag,
  Flame,
  FolderKanban,
  Library,
  ListChecks,
} from "lucide-react";
import { PageLayout } from "@/components/page-layout";
import { RoadmapSummaryCard } from "@/components/roadmap/roadmap-summary-card";
import { useBookmarks } from "@/hooks/useBookmarks";
import { useLearnerStats } from "@/hooks/useLearnerStats";
import { lessonStatusLabel } from "@/lib/progress/completion";
import styles from "./dashboard.module.css";

function formatStudyTime(seconds: number) {
  if (seconds < 60) return `${seconds}s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)}m`;
  return `${(seconds / 3600).toFixed(1)}h`;
}

export default function DashboardPage() {
  const { stats, lessons, loading, error } = useLearnerStats();
  const { bookmarks, loading: bookmarksLoading, error: bookmarksError } = useBookmarks();
  const recentLessons = React.useMemo(
    () =>
      lessons
        .filter((lesson) => lesson.status !== "not_started")
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 6),
    [lessons]
  );
  const reviewLessons = lessons.filter((lesson) => lesson.needsReview).slice(0, 6);

  const metrics = [
    { label: "Lessons started", value: stats.lessonsStarted, detail: `${stats.lessonsCompleted} completed`, icon: BookOpen },
    { label: "Study time", value: formatStudyTime(stats.totalStudySeconds), detail: `${stats.studySessionCount} study sessions`, icon: Clock },
    { label: "Current streak", value: `${stats.currentStreak}d`, detail: "Consecutive study days", icon: Flame },
    { label: "Lessons mastered", value: stats.lessonsMastered, detail: "Best quiz score ≥ 80%", icon: Award },
  ];
  const otherMetrics = [
    { label: "Resources completed", value: stats.resourcesCompleted, detail: `${stats.videosWatched} videos watched`, icon: Library },
    { label: "Quiz attempts", value: stats.quizAttempts, detail: "Submitted quizzes", icon: ListChecks },
    { label: "Active projects", value: stats.activeProjects, detail: "Projects in progress", icon: FolderKanban },
    { label: "Review queue", value: stats.reviewQueue, detail: "Lessons flagged for review", icon: Flag },
  ];

  function metricRow(items: typeof metrics) {
    return (
      <dl className={styles.metrics}>
        {items.map(({ label, value, detail, icon: Icon }) => (
          <div className={styles.metric} key={label}>
            <dt><Icon size={16} aria-hidden="true" /> {label}</dt>
            <dd data-testid={`metric-${label.toLowerCase().replace(/\s+/g, "-")}`}>{value}</dd>
            <dd className={styles.metricDetail}>{detail}</dd>
          </div>
        ))}
      </dl>
    );
  }

  return (
    <PageLayout>
      <div className={styles.page}>
        <header className={styles.heading}>
          <h1>Dashboard</h1>
          <Link href="/saved" className={styles.outlineLink}>
            <Bookmark size={16} aria-hidden="true" /> Saved
            <span className={styles.inlineCount}>{!bookmarksLoading && !bookmarksError ? bookmarks.length : ""}</span>
          </Link>
        </header>

        {bookmarksError && <p role="alert" className={styles.loading}>{bookmarksError}</p>}

        <RoadmapSummaryCard />

        {error ? (
          <div role="alert" className={styles.loading}>{error} <button type="button" onClick={() => window.location.reload()}>Reload study activity</button></div>
        ) : loading ? (
          <div role="status" aria-busy="true" aria-label="Loading your study activity">
            <span className="sr-only">Loading your study activity…</span>
            <div className={styles.skeletonPanel} />
            <div className={styles.skeletonColumns}>
              <div className={styles.skeletonBlock} />
              <div className={styles.skeletonBlock} />
            </div>
          </div>
        ) : (
          <>
            <section className={styles.section} aria-labelledby="study-activity-heading">
              <div className={styles.sectionHeading}>
                <h2 id="study-activity-heading">Study activity</h2>
                <Link href="/analytics" className={styles.textLink}>
                  View analytics
                </Link>
              </div>
              <div className={styles.panel}>
                {metricRow(metrics)}
                <details className={styles.moreStats}>
                  <summary>More activity metrics</summary>
                  {metricRow(otherMetrics)}
                </details>
              </div>
            </section>

            <div className={styles.columns}>
              <section className={styles.panel} aria-labelledby="recent-lessons-heading">
                <div className={styles.panelHeading}>
                  <h2 id="recent-lessons-heading">Recent lessons</h2>
                  <BookOpen size={18} aria-hidden="true" />
                </div>
                {recentLessons.length ? (
                  <ul className={styles.lessonList}>
                    {recentLessons.map((lesson) => (
                      <li key={lesson.id}>
                        <Link href={lesson.lessonHref ?? "/curriculum"} className={styles.lessonLink}>
                          <div>
                            <span className={styles.lessonTitle}>{lesson.lessonTitle ?? lesson.lessonId}</span>
                            <span className={styles.lessonMeta}>
                              {lesson.phaseNumber != null ? `Phase ${lesson.phaseNumber} / ` : ""}
                              {lessonStatusLabel(lesson.status)}
                            </span>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.empty}>Start a lesson to pick it up here next time.</p>
                )}
                <Link href="/curriculum" className={styles.panelLink}>
                  Browse curriculum
                </Link>
              </section>

              <section className={styles.panel} aria-labelledby="review-queue-heading">
                <div className={styles.panelHeading}>
                  <h2 id="review-queue-heading">Review queue</h2>
                  <Flag size={18} aria-hidden="true" />
                </div>
                {reviewLessons.length ? (
                  <ul className={styles.lessonList}>
                    {reviewLessons.map((lesson) => (
                      <li key={lesson.id}>
                        <Link href={lesson.lessonHref ?? "/curriculum"} className={styles.lessonLink}>
                          <span className={styles.lessonTitle}>{lesson.lessonTitle ?? lesson.lessonId}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className={styles.empty}>Use “Review later” on a lesson to keep it here.</p>
                )}
              </section>
            </div>
          </>
        )}
        <p className={styles.storage}>
          Check sync status to confirm your latest changes are saved and backed up.
        </p>
      </div>
    </PageLayout>
  );
}
