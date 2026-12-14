import type { PlanItem, RoadmapPlan } from "./types";

export function nextActionableItem(
  plan: RoadmapPlan,
  completedCanonicalKeys: Set<string>
): PlanItem | null {
  for (const week of plan.weeks) {
    for (const item of week.items) {
      if (!completedCanonicalKeys.has(item.canonicalLessonKey)) return item;
    }
  }
  return null;
}
