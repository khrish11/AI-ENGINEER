import * as React from "react";
import { isRequiredLessonResource } from "@/lib/resources/lesson-requirements";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageLayout } from "@/components/page-layout";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { MarkdownViewer } from "@/components/curriculum/markdown-viewer";
import { QuizRunner } from "@/components/curriculum/quiz-runner";
import { CodeViewer } from "@/components/curriculum/code-viewer";
import { NotesWorkspace } from "@/components/curriculum/notes-workspace";
import { ResourceList } from "@/components/resources/resource-list";
import {
  LessonOverviewProgress,
  LessonProgressControls,
  LessonProgressDisclosure,
} from "@/components/curriculum/lesson-progress-controls";
import { LessonProjectsPanel } from "@/components/curriculum/lesson-projects-panel";
import { getLessonDetails, getPhaseDetails } from "@/lib/curriculum/service";
import { getResourcesForLesson } from "@/lib/resources/service";
import { getProjectsForPhase } from "@/lib/projects/catalog";
import { InteractiveFigure } from "@/components/lessons/interactive-figure";
import { figureKindForLesson } from "@/components/lessons/figure-kind";
import {
  BookOpen,
  Clock,
  Code2,
  ChevronLeft,
  ChevronRight,
  Video,
  FileText,
  HelpCircle,
  FolderKanban,
  FileCode2,
  CheckCircle2,
  Library,
} from "lucide-react";

interface LessonPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
  params: Promise<{
    phaseSlug: string;
    lessonSlug: string;
  }>;
}

export async function generateMetadata({ params }: LessonPageProps) {
  const { phaseSlug, lessonSlug } = await params;
  const lesson = await getLessonDetails(phaseSlug, lessonSlug);
  if (!lesson) return { title: "Lesson Not Found | AI Engineer OS" };
  return {
    title: `${lesson.title} | AI Engineer OS`,
    description: lesson.tagline ?? lesson.title,
  };
}

export default async function LessonPage({ params, searchParams }: LessonPageProps) {
  const { phaseSlug, lessonSlug } = await params;
  const { tab } = await searchParams;
  const initialTab = typeof tab === "string" && ["overview", "read", "videos", "github", "resources", "practice", "projects", "notes"].includes(tab) ? tab : "read";

  const lesson = await getLessonDetails(phaseSlug, lessonSlug);
  if (!lesson) {
    notFound();
  }

  const phaseInfo = await getPhaseDetails(phaseSlug);
  const lessonsList = phaseInfo?.lessons || [];
  const currentIndex = lessonsList.findIndex((l) => l.lessonSlug === lessonSlug);
  const prevLesson = currentIndex > 0 ? lessonsList[currentIndex - 1] : null;
  const nextLesson =
    currentIndex >= 0 && currentIndex < lessonsList.length - 1
      ? lessonsList[currentIndex + 1]
      : null;

  // Curated learning resources attached to this lesson (Phase 3 registry).
  const lessonResources = await getResourcesForLesson(lesson.id);
  const videoResources = lessonResources.filter(
    (r) => r.type === "youtube_video" || r.type === "youtube_playlist"
  );
  const repoResources = lessonResources.filter(
    (r) => r.type === "github_repo" || r.type === "project_starter"
  );
  const mappedProjects = getProjectsForPhase(phaseSlug);

  // Completion rules adapt to what this specific lesson actually contains.
  const availability = {
    hasVideo: videoResources.length > 0,
    hasQuiz: lesson.quizzes.length > 0,
    hasProject: mappedProjects.length > 0,
    hasResources: lessonResources.some((resource) => isRequiredLessonResource(resource, lesson.id)),
  };

  const lessonHref = `/curriculum/${phaseSlug}/${lessonSlug}`;
  const figureKind = figureKindForLesson(lessonSlug);

  return (
    <PageLayout>
      <div className="container mx-auto px-4 md:px-6 py-6 space-y-6 max-w-6xl">
        <header className="space-y-4 border-b border-border pb-6">
          <nav aria-label="Lesson breadcrumb" className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
            <Link href="/curriculum" className="rounded hover:text-accent-cyan">Curriculum</Link>
            <ChevronRight size={14} aria-hidden="true" />
            <Link href={`/curriculum/${phaseSlug}`} className="rounded font-medium text-accent-cyan hover:underline">
              Phase {String(lesson.phaseNumber).padStart(2, "0")}
            </Link>
            {currentIndex >= 0 && <><ChevronRight size={14} aria-hidden="true" /><span>Lesson {currentIndex + 1} of {lessonsList.length}</span></>}
          </nav>
          <h1 className="max-w-3xl text-4xl font-semibold leading-tight tracking-[-0.05em] text-foreground lg:text-5xl">{lesson.title}</h1>
          {lesson.tagline && <p className="max-w-2xl text-base leading-relaxed text-muted-foreground">{lesson.tagline}</p>}
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
              <Badge variant="muted">{lesson.difficulty}</Badge>
              <span>{lesson.lessonType}</span>
              <span className="inline-flex items-center gap-1.5 font-mono text-xs"><Clock size={14} aria-hidden="true" />{lesson.estimatedMinutes}m</span>
            </div>
            <nav aria-label="Navigate lessons" className="flex items-center gap-2">
              {prevLesson && (
                <Link href={`/curriculum/${phaseSlug}/${prevLesson.lessonSlug}`} rel="prev" title={prevLesson.title}
                  className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border px-3 text-sm hover:bg-muted">
                  <ChevronLeft size={16} aria-hidden="true" /> Prev
                </Link>
              )}
              <Link href={nextLesson ? `/curriculum/${phaseSlug}/${nextLesson.lessonSlug}` : `/curriculum/${phaseSlug}`}
                rel={nextLesson ? "next" : undefined} title={nextLesson?.title}
                className="inline-flex min-h-11 items-center gap-1 rounded-lg border border-border bg-card px-3 text-sm font-semibold hover:bg-muted">
                {nextLesson ? <>Next <ChevronRight size={16} aria-hidden="true" /></> : <>Finish Phase <CheckCircle2 size={16} aria-hidden="true" /></>}
              </Link>
            </nav>
          </div>
        </header>

        <div className="grid min-w-0 items-start gap-8 xl:grid-cols-[minmax(0,1fr)_16.5rem]">
          <aside aria-labelledby="lesson-activity" className="min-w-0 border-t border-border pt-3 xl:col-start-2 xl:row-start-1 xl:border-l xl:border-t-0 xl:pl-6 xl:pt-0">
            <LessonProgressDisclosure headingId="lesson-activity" title="Your progress">
              <LessonProgressControls
                lessonId={lesson.id}
                title={lesson.title}
                phaseSlug={phaseSlug}
                phaseNumber={lesson.phaseNumber}
                href={lessonHref}
                availability={availability}
              />
            </LessonProgressDisclosure>
          </aside>

          <Tabs defaultValue={initialTab} className="min-w-0 gap-5 xl:col-start-1 xl:row-start-1">
          <TabsList aria-label="Lesson workspace" className="h-auto min-h-11 w-full flex-wrap justify-start gap-1 rounded-none border-b border-border bg-transparent p-0 pb-1 [&>button]:min-h-10">
            <TabsTrigger value="overview" className="gap-1.5 text-xs sm:text-sm">
              <BookOpen className="w-3.5 h-3.5" /> Overview
            </TabsTrigger>
            <TabsTrigger value="read" className="gap-1.5 text-xs sm:text-sm">
              <FileText className="w-3.5 h-3.5" /> Read
            </TabsTrigger>
            <TabsTrigger value="videos" className="gap-1.5 text-xs sm:text-sm">
              <Video className="w-3.5 h-3.5" /> Videos
            </TabsTrigger>
            <TabsTrigger value="github" className="gap-1.5 text-xs sm:text-sm">
              <FileCode2 className="w-3.5 h-3.5" /> GitHub Code ({lesson.codeFiles.length})
            </TabsTrigger>
            <TabsTrigger value="resources" className="gap-1.5 text-xs sm:text-sm">
              <Library className="w-3.5 h-3.5" /> Resources ({lessonResources.length})
            </TabsTrigger>
            <TabsTrigger value="practice" className="gap-1.5 text-xs sm:text-sm">
              <HelpCircle className="w-3.5 h-3.5" /> Practice ({lesson.quizzes.length})
            </TabsTrigger>
            <TabsTrigger value="projects" className="gap-1.5 text-xs sm:text-sm">
              <FolderKanban className="w-3.5 h-3.5" /> Projects
            </TabsTrigger>
            <TabsTrigger value="notes" className="gap-1.5 text-xs sm:text-sm">
              <Code2 className="w-3.5 h-3.5" /> Notes
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: Overview */}
          <TabsContent value="overview" className="space-y-6">
            <LessonOverviewProgress lessonId={lesson.id} availability={availability} />
            {figureKind && <InteractiveFigure kind={figureKind} />}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Learning Objectives</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {lesson.learningObjectives.length > 0 ? (
                  <ul className="space-y-2">
                    {lesson.learningObjectives.map((obj, i) => (
                      <li key={i} className="flex items-start gap-2.5 text-sm text-foreground">
                        <CheckCircle2 className="w-4 h-4 text-status-success mt-0.5 shrink-0" />
                        <span>{obj}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-sm text-muted-foreground">
                    Master the core concepts presented in this lesson module.
                  </p>
                )}

                <div className="grid sm:grid-cols-2 gap-4 pt-4 border-t border-border">
                  <div className="space-y-1">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Languages & Frameworks
                    </span>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {lesson.languages.length > 0 ? (
                        lesson.languages.map((lang) => (
                          <span
                            key={lang}
                            className="text-xs px-2 py-0.5 rounded bg-muted font-mono"
                          >
                            {lang}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs text-muted-foreground">Python, Shell</span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <span className="text-xs font-semibold text-muted-foreground">
                      Permanent Canonical Identity
                    </span>
                    <p className="text-xs font-mono text-muted-foreground pt-1 truncate">
                      UUID: {lesson.id}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* Tab 2: Read (Markdown with Math, Headings, and Code blocks) */}
          <TabsContent value="read" className="space-y-6">
            <div className="min-w-0 bg-surface/60 px-4 py-6 sm:px-8 sm:py-9 border border-border/70 rounded-[var(--radius-content)]">
              <article className="mx-auto max-w-[68ch]" aria-label="Lesson reading">
                <MarkdownViewer content={lesson.markdownContent} />
              </article>
            </div>
          </TabsContent>

          {/* Tab 3: Videos (curated) */}
          <TabsContent value="videos" className="space-y-6">
            {videoResources.length > 0 ? (
              <ResourceList
                resources={videoResources}
                columns={2}
                emptyIcon={Video}
                lessonId={lesson.id}
              />
            ) : (
              <Card variant="surface" className="text-center p-12 border-dashed">
                <Video className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
                <h3 className="text-lg font-semibold mb-1">
                  No Curated Videos For This Lesson
                </h3>
                <p className="text-sm text-muted-foreground max-w-md mx-auto mb-4">
                  Video resources for this lesson are still being curated. Browse
                  the full registry for alternatives across the curriculum.
                </p>
                <Link href="/resources?type=youtube_video" className="inline-flex min-h-11 items-center rounded-lg border border-border px-4 text-sm font-medium hover:bg-muted">
                  Browse Video Library
                </Link>
              </Card>
            )}
          </TabsContent>

          {/* Tab 4: GitHub Code Viewer */}
          <TabsContent value="github" className="space-y-6">
            {repoResources.length > 0 && (
              <div className="space-y-3">
                <h3 className="text-sm font-semibold text-muted-foreground">
                  Referenced Repositories
                </h3>
                <ResourceList
                  resources={repoResources}
                  columns={2}
                  lessonId={lesson.id}
                />
              </div>
            )}
            <CodeViewer files={lesson.codeFiles} />
          </TabsContent>

          {/* Tab 5: All Curated Resources */}
          <TabsContent value="resources" className="space-y-6">
            <ResourceList
              resources={lessonResources}
              columns={3}
              emptyIcon={Library}
              lessonId={lesson.id}
              emptyTitle="No Resources Curated Yet"
              emptyMessage="This lesson has no attached resources in the registry yet. Resources are added continuously as the catalog grows."
            />
          </TabsContent>

          {/* Tab 6: Practice (Interactive Quiz) */}
          <TabsContent value="practice" className="space-y-6">
            <QuizRunner
              quizzes={lesson.quizzes}
              lessonId={lesson.id}
              availability={availability}
            />
          </TabsContent>

          {/* Tab 7: Projects */}
          <TabsContent value="projects" className="space-y-6">
            <LessonProjectsPanel
              lessonId={lesson.id}
              phaseSlug={phaseSlug}
              availability={availability}
            />
          </TabsContent>

          {/* Tab 8: Notes */}
          <TabsContent value="notes" className="space-y-6">
            <NotesWorkspace lessonId={lesson.id} lessonTitle={lesson.title} />
          </TabsContent>
          </Tabs>
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-border py-4 text-xs text-muted-foreground">
          <p>{lesson.upstreamAttribution.author} · {lesson.upstreamAttribution.license} · <code className="font-mono">{lesson.upstreamAttribution.commitSha.slice(0, 8)}</code></p>
          <p>Complete attribution is preserved in the project notices.</p>
        </footer>
      </div>
    </PageLayout>
  );
}
