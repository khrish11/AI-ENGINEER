import * as React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageLayout } from "@/components/page-layout";
import { PhaseLessonList } from "@/components/curriculum/phase-lesson-list";
import { PhaseProgressSummary } from "@/components/curriculum/phase-progress-summary";
import { getPhaseDetails } from "@/lib/curriculum/service";
import {
  BookOpen,
  Clock,
  ChevronLeft,
  ArrowRight,
} from "lucide-react";

interface PhasePageProps {
  params: Promise<{
    phaseSlug: string;
  }>;
}

export async function generateMetadata({ params }: PhasePageProps) {
  const { phaseSlug } = await params;
  const phaseInfo = await getPhaseDetails(phaseSlug);
  if (!phaseInfo) {
    return { title: "Phase Not Found | AI Engineer OS" };
  }
  return {
    title: `Phase ${phaseInfo.phase.phaseNumber}: ${phaseInfo.phase.title} | AI Engineer OS`,
    description: `Master ${phaseInfo.phase.title} with ${phaseInfo.phase.lessonCount} comprehensive lessons, code sandboxes, and interactive quizzes.`,
  };
}

export default async function PhasePage({ params }: PhasePageProps) {
  const { phaseSlug } = await params;
  const phaseInfo = await getPhaseDetails(phaseSlug);

  if (!phaseInfo) {
    notFound();
  }

  const { phase, lessons } = phaseInfo;

  // Calculate total estimated minutes
  const totalMinutes = lessons.reduce(
    (sum, l) => sum + (l.estimatedMinutes || 45),
    0
  );
  const totalHours = Math.max(1, Math.round(totalMinutes / 60));

  // Determine tier based on phase number
  const tier =
    phase.phaseNumber <= 5
      ? "Foundations"
      : phase.phaseNumber <= 9
      ? "Intermediate"
      : phase.phaseNumber <= 14
      ? "Advanced"
      : "Mastery";

  const firstLesson = lessons[0];

  return (
    <PageLayout>
      <div className="container mx-auto px-4 md:px-6 py-6 space-y-8 max-w-6xl">
        {/* Breadcrumb Navigation */}
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <Link
            href="/curriculum"
            className="flex items-center gap-1 hover:text-accent-cyan transition-colors"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            Curriculum Explorer
          </Link>
          <span>/</span>
          <span className="text-foreground font-mono font-medium">
            Phase {String(phase.phaseNumber).padStart(2, "0")}
          </span>
        </div>

        <header className="space-y-5 border-b border-border pb-7">
          <p className="text-sm font-medium text-accent-cyan">{tier}</p>
          <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-[-0.05em] text-foreground lg:text-5xl">{phase.title}</h1>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2"><BookOpen size={16} aria-hidden="true" />{phase.lessonCount} Lessons</span>
            <span className="inline-flex items-center gap-2"><Clock size={16} aria-hidden="true" />About {totalHours} hours</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-5 rounded-xl border border-border bg-card px-5 py-4">
            <div className="min-w-0 flex-1 basis-48">
              <PhaseProgressSummary lessonIds={lessons.map((lesson) => lesson.id)} />
            </div>
            {firstLesson && (
              <Link href={`/curriculum/${phaseSlug}/${firstLesson.lessonSlug}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-foreground px-4 text-sm font-semibold text-background hover:opacity-90">
                Start Lesson 01 <ArrowRight size={16} aria-hidden="true" />
              </Link>
            )}
          </div>
        </header>

        <section aria-labelledby="sequence-title" className="space-y-5">
          <h2 id="sequence-title" className="text-2xl font-semibold tracking-tight">Curriculum Sequence</h2>
          <PhaseLessonList phaseSlug={phaseSlug} lessons={lessons} />
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-border py-4 text-xs leading-relaxed text-muted-foreground">
          <p>Curriculum by <a href="https://github.com/rohitg00/ai-engineering-from-scratch" target="_blank" rel="noreferrer"
            className="break-words font-medium text-foreground underline underline-offset-4 hover:text-accent-cyan">rohitg00/ai-engineering-from-scratch</a> · MIT License</p>
          <span className="break-all font-mono">{phase.permanentKey}</span>
        </footer>
      </div>
    </PageLayout>
  );
}
