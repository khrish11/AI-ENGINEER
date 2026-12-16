"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useLessonProgress } from "@/hooks/useLessonProgress";
import { useBookmarks } from "@/hooks/useBookmarks";
import { useStudySession } from "@/hooks/useStudySession";
import { useAuthStatus } from "@/hooks/useAuthStatus";
import { lessonStatusLabel, type LessonActivityAvailability } from "@/lib/progress/completion";
import {
  BookOpen,
  Bookmark,
  BookmarkCheck,
  CheckCircle2,
  Circle,
  FolderKanban,
  HelpCircle,
  Library,
  Star,
  LogIn,
} from "lucide-react";

export function LessonProgressControls({
  lessonId,
  title,
  phaseSlug,
  phaseNumber,
  href,
  availability,
}: {
  lessonId: string;
  title: string;
  phaseSlug: string;
  phaseNumber: number;
  href: string;
  availability: LessonActivityAvailability;
}) {
  const router = useRouter();
  const { authStatus, loading } = useAuthStatus();
  const metadata = React.useMemo(
    () => ({ lessonTitle: title, lessonHref: href, phaseSlug, phaseNumber }),
    [title, href, phaseSlug, phaseNumber]
  );
  const { progress, evaluation, loading: progressLoading, error: progressError, markReadingComplete, upsert } = useLessonProgress(
    lessonId,
    availability,
    metadata
  );
  const { bookmarks, toggleBookmark } = useBookmarks();
  useStudySession({ lessonId });
  const bookmarked = bookmarks.some((b) => b.lessonId === lessonId);

  // Hydration + readiness signal for tests/tooling: SSR markup renders these
  // buttons before React attaches handlers, and auth status resolves a beat
  // later. Expose the marker only once the component is mounted, the auth
  // status has settled, AND the lesson's own progress record read has settled,
  // so an outside observer never sees a "ready" control whose label/state is
  // still the pre-read default. Without the progress read in the signal, a
  // restored (cloud-merged) lesson could briefly present as not-complete on a
  // slow engine, which is what raced the cross-device restore assertion.
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);
  const ready = mounted && !loading && !progressLoading && !progressError;

  function runAction(action: () => void): void {
    if (!authStatus.authenticated) {
      // Redirect to settings page to sign in (existing guest behaviour).
      router.push("/settings");
      return;
    }
    action();
  }

  // Show login prompt for guest users when trying to save progress. A click is
  // only acted on once the session is known; while `loading` the buttons are
  // inert (the readiness marker is not yet set), matching the read-only state.
  const handleProgressAction = React.useCallback(
    (action: () => void) => {
      if (loading) return;
      runAction(action);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [authStatus.authenticated, loading]
  );

  if (progressError) {
    return <div role="alert" className="rounded-lg border border-status-warning p-3 text-sm">{progressError} <button type="button" className="underline" onClick={() => window.location.reload()}>Reload lesson</button></div>;
  }

  return (
    <div
      data-progress-hydrated={ready ? "true" : undefined}
      className="flex flex-col gap-3"
    >
      {!loading && !authStatus.authenticated && (
        <div className="w-full flex flex-col gap-1.5 p-3 rounded-[var(--radius-control)] bg-surface border border-action/40 text-foreground text-xs">
          <div className="flex items-center gap-2 font-medium">
            <LogIn className="w-3.5 h-3.5 text-action shrink-0" />
            <span>Guest mode is read-only</span>
          </div>
          <p className="text-muted-foreground">Sign in to save lesson progress across devices.</p>
          <Link href="/settings" className="text-action underline underline-offset-4 font-medium w-fit">
            Sign in with Google
          </Link>
        </div>
      )}
      <div className="flex flex-wrap xl:flex-col items-stretch gap-2">
        <div className="flex flex-wrap items-center gap-1.5 pb-1">
          <Badge
            data-testid="lesson-status"
            variant={
              progress?.status === "completed" || progress?.status === "mastered"
                ? "success"
                : progress?.status === "in_progress"
                  ? "default"
                  : "secondary"
            }
          >
            {lessonStatusLabel(progress?.status ?? "not_started")}
          </Badge>
          {progress?.needsReview && <Badge variant="warning">Needs review</Badge>}
        </div>
        <Button
          data-testid="mark-reading-complete"
          type="button"
          onClick={() => handleProgressAction(() => void markReadingComplete())}
          variant={progress?.readingComplete ? "secondary" : "outline"}
          size="sm"
          className="justify-start gap-1.5"
        >
          <BookOpen className="w-3.5 h-3.5" />
          {progress?.readingComplete ? "Reading complete" : "Mark reading complete"}
        </Button>
        {evaluation?.canMarkComplete && progress?.status !== "completed" && progress?.status !== "mastered" && (
          <Button
            data-testid="mark-lesson-complete"
            type="button"
            size="sm"
            className="justify-start gap-1.5"
            onClick={() => handleProgressAction(() => void upsert({ status: "completed" }))}
          >
            <CheckCircle2 className="w-3.5 h-3.5" /> Mark complete
          </Button>
        )}
        {availability.hasResources && !progress?.requiredResourcesComplete && (
          <Button
            data-testid="mark-resources-complete"
            type="button"
            size="sm"
            variant="outline"
            className="justify-start gap-1.5"
            onClick={() => handleProgressAction(() => void upsert({ requiredResourcesComplete: true }))}
          >
            <Library className="w-3.5 h-3.5" /> Resources complete
          </Button>
        )}
        {availability.hasQuiz && !progress?.practiceComplete && (
          <Button
            data-testid="mark-practice-complete"
            type="button"
            size="sm"
            variant="outline"
            className="justify-start gap-1.5"
            onClick={() => handleProgressAction(() => void upsert({ practiceComplete: true }))}
          >
            <HelpCircle className="w-3.5 h-3.5" /> Practice complete
          </Button>
        )}
        {availability.hasProject && !progress?.projectComplete && (
          <Button
            data-testid="mark-project-complete"
            type="button"
            size="sm"
            variant="outline"
            className="justify-start gap-1.5"
            onClick={() => handleProgressAction(() => void upsert({ projectComplete: true }))}
          >
            <FolderKanban className="w-3.5 h-3.5" /> Project complete
          </Button>
        )}
        <div className="flex flex-wrap xl:flex-col gap-1.5 pt-2 border-t border-border">
          <Button
            data-testid="toggle-needs-review"
            type="button"
            size="sm"
            variant="ghost"
            className="justify-start gap-1.5"
            onClick={() => handleProgressAction(() => void upsert({ needsReview: !progress?.needsReview }))}
          >
            {progress?.needsReview ? (
              <Star className="w-3.5 h-3.5 text-action" />
            ) : (
              <Circle className="w-3.5 h-3.5" />
            )}
            {progress?.needsReview ? "In review queue" : "Review later"}
          </Button>
          <Button
            data-testid="bookmark-lesson"
            type="button"
            onClick={() =>
              handleProgressAction(() =>
                void toggleBookmark({
                  lessonId,
                  resourceId: null,
                  projectId: null,
                  targetType: "lesson",
                  title,
                  href,
                  note: null,
                })
              )
            }
            variant={bookmarked ? "default" : "outline"}
            size="sm"
            className="justify-start gap-1.5"
          >
            {bookmarked ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
            {bookmarked ? "Bookmarked" : "Bookmark"}
          </Button>
        </div>
      </div>
      <Link href={`/curriculum/${phaseSlug}`} className="pt-2 border-t border-border">
        <Button variant="ghost" size="sm" type="button" className="w-full justify-start">
          Back to phase
        </Button>
      </Link>
    </div>
  );
}

/**
 * Collapsible "Your progress" panel. On viewports below xl the secondary
 * controls start collapsed so the lesson workspace sits above the fold;
 * on xl the panel is pinned open as the reading-rail sidebar. The `open`
 * attribute is uncontrolled — React never owns it, the effect only syncs
 * the initial state to the viewport, and native summary toggling keeps working.
 */
export function LessonProgressDisclosure({
  headingId,
  title,
  children,
}: {
  headingId: string;
  title: string;
  children: React.ReactNode;
}) {
  const ref = React.useRef<HTMLDetailsElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof window.matchMedia !== "function") return;
    const q = window.matchMedia("(min-width: 1280px)");
    const sync = () => { el.open = q.matches; };
    sync();
    q.addEventListener("change", sync);
    return () => q.removeEventListener("change", sync);
  }, []);
  return (
    <details ref={ref} className="group/progress">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 [&::-webkit-details-marker]:hidden">
        <h2 id={headingId} className="text-base font-semibold tracking-tight">{title}</h2>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
          className="h-4 w-4 text-muted-foreground transition-transform group-open/progress:rotate-180 xl:hidden">
          <path d="m6 9 6 6 6-6" />
        </svg>
      </summary>
      <div className="space-y-4 pt-4">{children}</div>
    </details>
  );
}

export function LessonOverviewProgress({
  lessonId,
  availability,
}: {
  lessonId: string;
  availability: LessonActivityAvailability;
}) {
  const { progress, evaluation, error } = useLessonProgress(lessonId, availability);
  if (error) return <div role="alert" className="rounded-lg border border-status-warning p-3 text-sm">{error}</div>;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Progress & mastery</CardTitle>
      </CardHeader>
      <CardContent className="space-y-2 text-sm">
        <p data-testid="overview-status">
          Status: {lessonStatusLabel(progress?.status ?? "not_started")}
        </p>
        <p>Progress: {evaluation?.progressPercent ?? 0}%</p>
        <ul className="list-disc pl-5 text-muted-foreground">
          <li>Reading {progress?.readingComplete ? "complete" : "required"}</li>
          {availability.hasResources && (
            <li>Resources {progress?.requiredResourcesComplete ? "complete" : "required"}</li>
          )}
          {availability.hasQuiz && (
            <li>Practice {progress?.practiceComplete ? "complete" : "required"}</li>
          )}
          {availability.hasProject && (
            <li>Project {progress?.projectComplete ? "complete" : "required"}</li>
          )}
        </ul>
        {evaluation?.canMarkMastered && <Badge variant="success">Ready for mastery</Badge>}
      </CardContent>
    </Card>
  );
}
