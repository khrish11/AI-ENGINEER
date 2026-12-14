import { todayIso } from "./dates";
import { generateRoadmap, type GenerationResult } from "./scheduler";
import { rescheduleRoadmap } from "./rescheduler";
import {
  buildSettings,
  saveRoadmapStore,
} from "./store-core";
import type { RoadmapSettings, RoadmapStore } from "./types";

export {
  buildSettings,
  defaultSettings,
  emptyStore,
  isRoadmapReady,
  loadRoadmapStore,
  plannedCanonicalKeys,
  saveRoadmapStore,
} from "./store-core";

export interface CompletionInput {
  completed: Iterable<string>;
  mastered?: Iterable<string>;
}

export function generateForSettings(
  settings: RoadmapSettings,
  completion: CompletionInput
): GenerationResult {
  return generateRoadmap({
    trackId: settings.trackId,
    startDate: settings.startDate,
    targetDate: settings.targetDate,
    availableHoursPerWeek: settings.availableHoursPerWeek,
    studyDays: settings.studyDays,
    bufferPreference: settings.bufferPreference,
    manualBufferWeeks: settings.bufferWeeks,
    includeOptionalTopics: settings.includeOptionalTopics,
    completedCanonicalLessonKeys: [...completion.completed],
    masteredCanonicalLessonKeys: [...(completion.mastered ?? [])],
    manuallyIncluded: settings.manuallyIncluded,
    manuallyExcluded: settings.manuallyExcluded,
    manualWeekAssignments: settings.manualWeekAssignments,
    knownOccurrenceIds: settings.knownOccurrenceIds,
    capstoneSelection: settings.capstoneSelection,
  });
}

export async function generateAndSave(
  store: RoadmapStore,
  settings: RoadmapSettings,
  completion: CompletionInput
): Promise<{ store: RoadmapStore; result: GenerationResult }> {
  const result = generateForSettings(settings, completion);
  const knownSkipped = result.plan.skipped.filter(
    (entry) => entry.reason === "You already know this — kept out of your plan."
  ).length;
  const next: RoadmapStore = {
    ...store,
    settings,
    plan: result.plan,
    overrides: {
      ...store.overrides,
      included: settings.manuallyIncluded,
      excluded: settings.manuallyExcluded,
    },
    history: [
      ...store.history,
      {
        at: new Date().toISOString(),
        action: "generate",
        summary:
          `Generated a ${result.plan.weeks.length}-week ${settings.trackId} plan at ` +
          `${settings.availableHoursPerWeek}h/week` +
          (knownSkipped > 0 ? ` (${knownSkipped} topic${knownSkipped === 1 ? "" : "s"} skipped because you already know them).` : "."),
      },
    ].slice(-20),
  };
  await saveRoadmapStore(next);
  return { store: next, result };
}

export async function rescheduleAndSave(
  store: RoadmapStore,
  completion: CompletionInput,
  changes: {
    hoursPerWeek?: number;
    targetDate?: string | null;
    droppedOccurrenceIds?: string[];
    today?: string;
  } = {}
): Promise<{ store: RoadmapStore; result: ReturnType<typeof rescheduleRoadmap> }> {
  if (!store.plan || !store.settings) {
    throw new Error("Cannot reschedule before a roadmap plan exists.");
  }
  const settings = buildSettings(store.settings, {
    availableHoursPerWeek: changes.hoursPerWeek ?? store.settings.availableHoursPerWeek,
    targetDate:
      changes.targetDate !== undefined ? changes.targetDate : store.settings.targetDate,
    manuallyExcluded: [
      ...new Set([
        ...store.settings.manuallyExcluded,
        ...(changes.droppedOccurrenceIds ?? []),
      ]),
    ],
  });

  const result = rescheduleRoadmap({
    plan: store.plan,
    settings,
    today: changes.today ?? todayIso(),
    completedCanonicalLessonKeys: [...completion.completed],
    masteredCanonicalLessonKeys: [...(completion.mastered ?? [])],
    droppedOccurrenceIds: changes.droppedOccurrenceIds,
  });

  const next: RoadmapStore = {
    ...store,
    settings,
    plan: result.plan,
    overrides: {
      ...store.overrides,
      excluded: settings.manuallyExcluded,
    },
    history: [
      ...store.history,
      { at: new Date().toISOString(), action: "reschedule", summary: result.summary },
    ].slice(-20),
  };
  await saveRoadmapStore(next);
  return { store: next, result };
}
