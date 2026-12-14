import { roadmapStateRepo } from "@/lib/progress/repositories/roadmap-state";
import { todayIso } from "./dates";
import { RoadmapStoreSchema, type RoadmapSettings, type RoadmapStore } from "./types";

export function emptyStore(): RoadmapStore {
  return {
    version: 1,
    profile: null,
    settings: null,
    plan: null,
    overrides: {
      included: [],
      excluded: [],
      manualWeeks: {},
      deferred: [],
      dropped: [],
    },
    placement: null,
    history: [],
  };
}

export function defaultSettings(): RoadmapSettings {
  return {
    trackId: "general-ai",
    availableHoursPerWeek: 10,
    startDate: todayIso(),
    targetDate: null,
    studyDays: [1, 3, 5],
    bufferPreference: "monthly",
    includeOptionalTopics: false,
    bufferWeeks: [],
    manuallyIncluded: [],
    manuallyExcluded: [],
    manualWeekAssignments: {},
    knownOccurrenceIds: [],
  };
}

export async function loadRoadmapStore(): Promise<RoadmapStore> {
  const record = await roadmapStateRepo.get();
  if (!record) return emptyStore();
  const parsed = RoadmapStoreSchema.safeParse(record.state);
  if (!parsed.success) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("Ignoring unreadable roadmap state:", parsed.error.message);
    }
    throw new Error("Saved roadmap state is unreadable");
  }
  return parsed.data;
}

export async function saveRoadmapStore(store: RoadmapStore): Promise<RoadmapStore> {
  const parsed = RoadmapStoreSchema.parse(store);
  await roadmapStateRepo.set(parsed);
  return parsed;
}

export function buildSettings(
  base: RoadmapSettings,
  changes: Partial<RoadmapSettings>
): RoadmapSettings {
  return {
    ...base,
    ...changes,
    studyDays: [...(changes.studyDays ?? base.studyDays)].sort((a, b) => a - b),
    manuallyIncluded: changes.manuallyIncluded ?? base.manuallyIncluded,
    manuallyExcluded: changes.manuallyExcluded ?? base.manuallyExcluded,
    manualWeekAssignments: changes.manualWeekAssignments ?? base.manualWeekAssignments,
    knownOccurrenceIds: changes.knownOccurrenceIds ?? base.knownOccurrenceIds,
  };
}

/** The set of canonical lessons the active plan expects, for progress display. */
export function plannedCanonicalKeys(store: RoadmapStore): Set<string> {
  const keys = new Set<string>();
  if (!store.plan) return keys;
  for (const week of store.plan.weeks) {
    for (const item of week.items) keys.add(item.canonicalLessonKey);
  }
  return keys;
}

export function isRoadmapReady(store: RoadmapStore): boolean {
  return Boolean(store.settings && store.plan && store.plan.weeks.length > 0);
}
