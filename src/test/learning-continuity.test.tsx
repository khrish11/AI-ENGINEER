import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { generateRoadmap } from "@/lib/roadmap/scheduler";
import { completionSets } from "@/lib/roadmap/progress";
import { defaultSettings } from "@/lib/roadmap/store";
import { RoadmapSummaryCard } from "@/components/roadmap/roadmap-summary-card";
import { CurriculumExplorerClient } from "@/components/curriculum/curriculum-explorer-client";

const state = vi.hoisted(() => ({ value: {} as Record<string, unknown> }));
vi.mock("@/hooks/useRoadmapSnapshot", () => ({ useRoadmapSnapshot: () => state.value }));
vi.mock("@/hooks/useCurrentWeek", () => ({ useCurrentWeek: () => ({ items: [], overdueCount: 2, week: null }) }));
vi.mock("@/hooks/useRoadmapProgress", () => ({ useRoadmapProgress: () => ({ completedRequired: 0, totalRequired: 20, percent: 0, pace: "behind" }) }));
vi.mock("@/components/curriculum/phase-path", () => ({ PhasePath: () => null }));

beforeEach(() => {
  localStorage.clear();
  const settings = defaultSettings();
  const plan = generateRoadmap({ ...settings, startDate: "2020-01-06" }).plan;
  state.value = { ready: true, loading: false, plan, settings, store: null, completion: completionSets([]), progress: [] };
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ data: { learningObjectives: ["A real curriculum objective"] } }), { status: 200 })));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe("learning continuity", () => {
  it("offers unfinished work even when the calendar week has no tasks", async () => {
    render(<RoadmapSummaryCard />);
    const plan = state.value.plan as ReturnType<typeof generateRoadmap>["plan"];
    expect(screen.getByTestId("dashboard-continue-lesson").getAttribute("href")).toBe(`/curriculum/${plan.weeks[0].items[0].occurrenceId}?tab=read`);
    await screen.findByText("A real curriculum objective");
  });
  it("resumes the activity checklist after reading instead of restarting reading", () => {
    const plan = state.value.plan as ReturnType<typeof generateRoadmap>["plan"];
    const item = plan.weeks[0].items[0];
    state.value.progress = [{ lessonId: item.occurrenceId, status: "in_progress", readingComplete: true }];
    render(<RoadmapSummaryCard />);
    expect(screen.getByTestId("dashboard-continue-lesson").getAttribute("href")).toContain("?tab=overview");
  });
  it("distinguishes a completed roadmap from a clear calendar week", () => {
    const plan = state.value.plan as ReturnType<typeof generateRoadmap>["plan"];
    state.value.completion = { ...completionSets([]), completed: new Set(plan.weeks.flatMap(week => week.items.map(item => item.canonicalLessonKey))) };
    render(<RoadmapSummaryCard />);
    expect(screen.getByText("Your planned lessons are complete.")).toBeTruthy();
    expect(screen.queryByTestId("dashboard-continue-lesson")).toBeNull();
  });
  it("offers onboarding to a new learner", () => {
    state.value.ready = false;
    render(<RoadmapSummaryCard />);
    expect(screen.getByTestId("dashboard-start-onboarding")).toBeTruthy();
  });
});

describe("curriculum navigation", () => {
  it("persists collapsed details and resets filters when jumping to the learner phase", async () => {
    state.value.plan = null;
    const phases = [{ number: 0, slug: "setup", title: "Setup", tier: "Foundations" as const, description: "Prepare tools", lessonCount: 2, estimatedHours: 1, topics: ["Git"], status: "Not Started" as const }];
    const props = { initialPhases: phases, stats: { phaseCount: 1, lessonCount: 2, quizCount: 0 } };
    const { unmount } = render(<CurriculumExplorerClient {...props} />);
    fireEvent.click(screen.getByText("Collapse All"));
    await waitFor(() => expect(JSON.parse(localStorage.getItem("curriculum-navigation-v1")!).collapsed).toEqual(["setup"]));
    unmount();
    render(<CurriculumExplorerClient {...props} />);
    await screen.findByText("Show phase details");
    fireEvent.change(screen.getByRole("textbox", { name: "Filter phases" }), { target: { value: "missing" } });
    fireEvent.click(screen.getByText("Jump to My Phase"));
    expect(screen.getByRole("heading", { name: "Setup" })).toBe(document.activeElement);
    expect(screen.getByText("Hide phase details")).toBeTruthy();
  });
});
