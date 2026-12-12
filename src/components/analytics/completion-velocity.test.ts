import { expect, it } from "vitest";
import { weeklyCompletions } from "./completion-velocity";

it("counts unique completed lessons in UTC intervals, respecting the selected period", () => {
  const row = { lessonId: "a", status: "completed" as const, completedAt: "2026-12-08T09:00:00Z" };
  const weeks = weeklyCompletions([row, row,
    { ...row, lessonId: "b", status: "in_progress" },
    { ...row, lessonId: "c", completedAt: "2026-11-01T00:00:00Z" },
    { ...row, lessonId: "d", completedAt: null },
  ], new Date("2026-12-08T10:00:00Z"), new Date("2026-12-01T00:00:00Z"));
  expect(weeks.reduce((n, w) => n + w.count, 0)).toBe(1);
  expect(weeks.at(-1)?.count).toBe(1);
});
