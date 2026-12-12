"use client";

import * as React from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Search,
  BookOpen,
  Clock,
  Code2,
  HelpCircle,
  FileCode2,
} from "lucide-react";
import type { LessonSummary } from "@/lib/curriculum/service";
import { useAllLessonProgress } from "@/hooks/useProgressOverview";
import { lessonStatusLabel } from "@/lib/progress/completion";

interface PhaseLessonListProps {
  phaseSlug: string;
  lessons: LessonSummary[];
}

const STATUS_FILTERS = [
  { id: "all", label: "All" },
  { id: "not_started", label: "Not Started" },
  { id: "in_progress", label: "In Progress" },
  { id: "completed", label: "Completed" },
  { id: "mastered", label: "Mastered" },
  { id: "needs_review", label: "Needs Review" },
] as const;

export function PhaseLessonList({ phaseSlug, lessons }: PhaseLessonListProps) {
  const [searchQuery, setSearchQuery] = React.useState("");
  const [selectedDifficulty, setSelectedDifficulty] = React.useState<string>("all");
  const [selectedFilter, setSelectedFilter] = React.useState<string>("all");
  const [selectedStatus, setSelectedStatus] = React.useState<string>("all");
  const { byLessonId } = useAllLessonProgress();

  const filteredLessons = React.useMemo(() => {
    return lessons.filter((lesson) => {
      // Search filter
      const matchesSearch =
        searchQuery === "" ||
        lesson.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (lesson.tagline && lesson.tagline.toLowerCase().includes(searchQuery.toLowerCase())) ||
        lesson.lessonSlug.toLowerCase().includes(searchQuery.toLowerCase());

      // Difficulty filter
      const matchesDifficulty =
        selectedDifficulty === "all" ||
        lesson.difficulty.toLowerCase() === selectedDifficulty.toLowerCase();

      // Feature filter
      const matchesFeature =
        selectedFilter === "all" ||
        (selectedFilter === "code" && lesson.hasCode) ||
        (selectedFilter === "quiz" && lesson.hasQuiz) ||
        (selectedFilter === "notebook" && lesson.hasNotebook);

      const row = byLessonId.get(lesson.id);
      const status = row?.status ?? "not_started";
      const failsStatusFilter =
        selectedStatus === "all"
          ? false
          : selectedStatus === "needs_review"
            ? !row?.needsReview
            : selectedStatus === "completed"
              ? status !== "completed" && status !== "mastered"
              : status !== selectedStatus;

      return matchesSearch && matchesDifficulty && matchesFeature && !failsStatusFilter;
    });
  }, [lessons, searchQuery, selectedDifficulty, selectedFilter, selectedStatus, byLessonId]);

  return (
    <div className="space-y-6">
      <div className="grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-[minmax(12rem,1fr)_11rem_11rem]">
        <label className="relative block sm:col-span-2 xl:col-span-1">
          <span className="mb-1.5 block text-sm font-medium">Search lessons</span>
          <Search aria-hidden="true" className="pointer-events-none absolute bottom-3.5 left-3 h-4 w-4 text-muted-foreground" />
          <Input
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            placeholder={`Search ${lessons.length} lessons in this phase…`}
            className="h-11 bg-card pl-9 text-base sm:text-sm"
          />
        </label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">
          Difficulty
          <select value={selectedDifficulty} onChange={(event) => setSelectedDifficulty(event.target.value)}
            className="h-11 rounded-lg border border-input bg-card px-2.5 text-base font-normal text-foreground sm:text-sm">
            <option value="all">All levels</option>
            <option value="beginner">Beginner</option>
            <option value="intermediate">Intermediate</option>
            <option value="advanced">Advanced</option>
          </select>
        </label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium">
          Format
          <select value={selectedFilter} onChange={(event) => setSelectedFilter(event.target.value)}
            className="h-11 rounded-lg border border-input bg-card px-2.5 text-base font-normal text-foreground sm:text-sm">
            <option value="all">All formats</option>
            <option value="code">Code</option>
            <option value="quiz">Quiz</option>
            <option value="notebook">Notebook</option>
          </select>
        </label>
      </div>

      {/* Progress status filters */}
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter lessons by progress" data-testid="lesson-status-filters">
        {STATUS_FILTERS.map((filter) => (
          <button
            key={filter.id}
            type="button"
            aria-pressed={selectedStatus === filter.id}
            onClick={() => setSelectedStatus(filter.id)}
            className={`min-h-10 px-3 py-1 rounded-full border text-xs font-medium transition-colors ${
              selectedStatus === filter.id
                ? "border-accent-cyan bg-accent-cyan/10 text-accent-cyan"
                : "border-border bg-surface text-muted-foreground hover:text-foreground"
            }`}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span role="status">
          Showing <strong className="text-foreground">{filteredLessons.length}</strong> of {lessons.length} lessons
        </span>
        {(searchQuery ||
          selectedDifficulty !== "all" ||
          selectedFilter !== "all" ||
          selectedStatus !== "all") && (
          <button
            onClick={() => {
              setSearchQuery("");
              setSelectedDifficulty("all");
              setSelectedFilter("all");
              setSelectedStatus("all");
            }}
            className="min-h-10 text-accent-cyan hover:underline"
          >
            Reset filters
          </button>
        )}
      </div>

      {/* Lesson List Cards */}
      {filteredLessons.length === 0 ? (
        <Card className="text-center py-12 border-dashed">
          <CardContent className="space-y-3">
            <BookOpen className="w-8 h-8 text-muted-foreground mx-auto opacity-50" />
            <p className="text-sm font-semibold text-foreground">No lessons found</p>
            <p className="text-xs text-muted-foreground">
              Try adjusting your search terms or filters.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {filteredLessons.map((lesson) => {
            const displayIndex = String(lessons.indexOf(lesson) + 1).padStart(2, "0");
            const lessonUrl = `/curriculum/${phaseSlug}/${lesson.lessonSlug}`;

            return (
              <Card
                key={lesson.id}
                className="group border-border hover:border-accent-cyan/50 transition-all duration-200 hover:shadow-md bg-card/80"
              >
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between p-4 sm:p-5 gap-4">
                  {/* Left: Index + Title + Details */}
                  <div className="flex items-start gap-4 flex-1 min-w-0">
                    <span className="shrink-0 text-sm font-mono font-bold text-muted-foreground group-hover:text-accent-cyan transition-colors pt-0.5" aria-hidden="true">
                      {displayIndex}
                    </span>

                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={lessonUrl}
                          className="font-semibold text-sm sm:text-base text-foreground group-hover:text-accent-cyan transition-colors break-words"
                        >
                          {lesson.title}
                        </Link>
                        <Badge
                          variant={
                            lesson.difficulty === "Beginner"
                              ? "success"
                              : lesson.difficulty === "Intermediate"
                              ? "secondary"
                              : "warning"
                          }
                          className="text-[10px] h-5"
                        >
                          {lesson.difficulty}
                        </Badge>
                        <Badge
                          data-testid={`lesson-status-${lesson.lessonSlug}`}
                          variant={
                            (byLessonId.get(lesson.id)?.status ?? "not_started") === "mastered"
                              ? "info"
                              : (byLessonId.get(lesson.id)?.status ?? "not_started") === "completed"
                                ? "success"
                                : (byLessonId.get(lesson.id)?.status ?? "not_started") ===
                                    "in_progress"
                                  ? "default"
                                  : "muted"
                          }
                          className="text-[10px] h-5"
                        >
                          {lessonStatusLabel(byLessonId.get(lesson.id)?.status ?? "not_started")}
                        </Badge>
                        {byLessonId.get(lesson.id)?.needsReview && (
                          <Badge variant="warning" className="text-[10px] h-5">
                            Needs review
                          </Badge>
                        )}
                      </div>

                      {lesson.tagline && (
                        <p className="text-sm text-muted-foreground leading-relaxed">
                          {lesson.tagline}
                        </p>
                      )}

                      {/* Meta badges: time, code, quiz, languages */}
                      <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground pt-1">
                        <span className="flex items-center gap-1 font-mono">
                          <Clock className="w-3 h-3 text-muted-foreground" />
                          {lesson.estimatedMinutes}m
                        </span>

                        {lesson.hasCode && (
                          <span className="flex items-center gap-1 text-accent-cyan">
                            <Code2 className="w-3 h-3" />
                            Code Sandbox
                          </span>
                        )}

                        {lesson.hasQuiz && (
                          <span className="flex items-center gap-1 text-status-success">
                            <HelpCircle className="w-3 h-3" />
                            Interactive Quiz
                          </span>
                        )}

                        {lesson.hasNotebook && (
                          <span className="flex items-center gap-1 text-accent-violet">
                            <FileCode2 className="w-3 h-3" />
                            Notebook
                          </span>
                        )}

                        {lesson.languages.length > 0 && (
                          <div className="flex items-center gap-1">
                            {lesson.languages.slice(0, 3).map((lang) => (
                              <span
                                key={lang}
                                className="px-1.5 py-0.5 rounded bg-muted text-[10px] font-mono text-muted-foreground"
                              >
                                {lang}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Action button */}
                  <div className="shrink-0 flex items-center justify-end sm:border-l sm:border-border/60 sm:pl-4">
                    <Link href={lessonUrl} aria-label={`Open Lesson — ${lesson.title}`}
                      className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm font-semibold text-accent-cyan hover:bg-muted">
                      Open Lesson
                    </Link>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
