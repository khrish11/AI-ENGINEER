import { describe, expect, it } from "vitest";
import { nextActionableItem } from "@/lib/roadmap/next-action";
import { isRequiredLessonResource } from "@/lib/resources/lesson-requirements";
import type { RoadmapPlan } from "@/lib/roadmap/types";
import type { ResourceView } from "@/lib/resources/service";

const plan = {
  weeks: [{
    items: [
      { occurrenceId: "phase/one", canonicalLessonKey: "one", phaseSlug: "phase", lessonSlug: "one", title: "One", minutes: 10 },
      { occurrenceId: "phase/two", canonicalLessonKey: "two", phaseSlug: "phase", lessonSlug: "two", title: "Two", minutes: 10 },
    ],
  }],
} as unknown as RoadmapPlan;

describe("review learning-experience regressions", () => {
  it("does not recommend a manually excluded lesson as the next continuation target", () => {
    expect(nextActionableItem(plan, new Set(), ["phase/one"])?.occurrenceId).toBe("phase/two");
  });

  it("treats only primary and prerequisite resources as required study", () => {
    const base = { lessons: [] } as unknown as ResourceView;
    expect(isRequiredLessonResource({ ...base, lessons: [{ lessonId: "l", role: "primary" }] } as unknown as ResourceView, "l")).toBe(true);
    expect(isRequiredLessonResource({ ...base, lessons: [{ lessonId: "l", role: "prerequisite" }] } as unknown as ResourceView, "l")).toBe(true);
    expect(isRequiredLessonResource({ ...base, lessons: [{ lessonId: "l", role: "enrichment" }] } as unknown as ResourceView, "l")).toBe(false);
    expect(isRequiredLessonResource({ ...base, lessons: [{ lessonId: "l", role: "supplemental" }] } as unknown as ResourceView, "l")).toBe(false);
  });
});
