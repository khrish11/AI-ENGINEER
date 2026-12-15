import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { useLearnerStats } from "@/hooks/useLearnerStats";
import { useRoadmap } from "@/hooks/useRoadmap";
import { useLessonProgress } from "@/hooks/useLessonProgress";
import { useNotes } from "@/hooks/useNotes";
import { useBookmarks } from "@/hooks/useBookmarks";
import { getLearnerStats } from "@/lib/progress/learner-stats";
import { lessonProgressRepo } from "@/lib/progress/repositories/lesson-progress";
import { loadRoadmapStore } from "@/lib/roadmap/store";
import { notesRepo } from "@/lib/progress/repositories/notes";
import { bookmarksRepo } from "@/lib/progress/repositories/bookmarks";

const progressState = vi.hoisted(() => ({ loading: false }));

vi.mock("@/lib/progress/learner-stats", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/progress/learner-stats")>(),
  getLearnerStats: vi.fn(),
}));
vi.mock("@/lib/progress/repositories/lesson-progress", () => ({
  lessonProgressRepo: { getAll: vi.fn(), getByLesson: vi.fn() },
}));
vi.mock("@/lib/progress/repositories/notes", () => ({
  notesRepo: { getByLesson: vi.fn(), getByResource: vi.fn(), getByProject: vi.fn(), upsert: vi.fn() },
}));
vi.mock("@/lib/progress/repositories/bookmarks", () => ({
  bookmarksRepo: { getAll: vi.fn(), toggleBookmark: vi.fn(), remove: vi.fn() },
}));
vi.mock("@/lib/roadmap/store", async (importOriginal) => ({
  ...await importOriginal<typeof import("@/lib/roadmap/store")>(),
  loadRoadmapStore: vi.fn(),
}));
vi.mock("@/hooks/useProgressOverview", () => ({
  useAllLessonProgress: () => ({
    progress: [], loading: progressState.loading, error: null, refetch: vi.fn(),
  }),
}));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
  progressState.loading = false;
});

describe("saved-data loading failures", () => {
  it("leaves the dashboard loading state and presents an actionable error when study reads fail", async () => {
    vi.mocked(getLearnerStats).mockRejectedValue(new Error("IndexedDB unavailable"));
    vi.mocked(lessonProgressRepo.getAll).mockResolvedValue([]);
    const { result } = renderHook(() => useLearnerStats());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toMatch(/could not be loaded/);
  });

  it("leaves roadmap loading without replacing unreadable saved data", async () => {
    progressState.loading = true;
    vi.mocked(loadRoadmapStore).mockRejectedValue(new Error("Unreadable saved data"));
    const { result } = renderHook(() => useRoadmap());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toMatch(/could not be loaded/);
    expect(result.current.store).toBeNull();
  });

  it("blocks lesson mutations when saved progress cannot be read", async () => {
    vi.mocked(lessonProgressRepo.getByLesson).mockRejectedValue(new Error("IndexedDB unavailable"));
    const { result } = renderHook(() => useLessonProgress("lesson-a"));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toMatch(/Reload before changing/);
  });

  it("blocks note editing when the existing note cannot be read", async () => {
    vi.mocked(notesRepo.getByLesson).mockRejectedValue(new Error("IndexedDB unavailable"));
    const { result } = renderHook(() => useNotes("lesson-a", "lesson"));
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.loadError).toBe(true);
    expect(result.current.error).toMatch(/Reload before editing/);
  });

  it("settles bookmark loading with an explicit error when storage is denied", async () => {
    vi.mocked(bookmarksRepo.getAll).mockRejectedValue(new Error("IndexedDB unavailable"));
    const { result } = renderHook(() => useBookmarks());
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.error).toMatch(/could not be read/);
  });
});
