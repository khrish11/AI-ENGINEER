import type { PlanItem, RoadmapPlan } from "./types";

export function nextActionableItem(
  plan: RoadmapPlan,
  completedCanonicalKeys: Set<string>,
  excludedOccurrenceIds: Iterable<string> = []
): PlanItem | null {
  const excluded = new Set(excludedOccurrenceIds);
  for (const week of plan.weeks) {
    for (const item of week.items) {
      if (excluded.has(item.occurrenceId)) continue;
      if (!completedCanonicalKeys.has(item.canonicalLessonKey)) return item;
    }
  }
  return null;
}
