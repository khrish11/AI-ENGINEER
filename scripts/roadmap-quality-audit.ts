import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { occurrenceById, trackById } from "../src/lib/roadmap/config";
import { generateRoadmap } from "../src/lib/roadmap/scheduler";
import type { PlanItem, RoadmapPlan, RoadmapSettings } from "../src/lib/roadmap/types";

const ROOT = process.cwd();
const INPUT = join(ROOT, "reports", "audit-artifacts", "production-roadmap-sanitized.json");
const DATASET = join(ROOT, "reports", "audit-artifacts", "roadmap-quality-dataset.json");
const SUMMARY = join(ROOT, "reports", "audit-artifacts", "roadmap-quality-summary.json");
const KNOWN_SKILLS = new Set(["python", "git", "docker", "transformers", "attention"]);

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value as object).sort().map((key) => [key, stable((value as Record<string, unknown>)[key])]));
}

function hash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(stable(value))).digest("hex");
}

const source = JSON.parse(readFileSync(INPUT, "utf8")) as {
  plan: RoadmapPlan;
  planHash: string;
  settings: RoadmapSettings;
  placement: { estimatedMinutesSaved: number };
};
const { plan, settings } = source;
const track = trackById[settings.trackId];

const itemGroups = new Map<string, Array<{ week: number; item: PlanItem }>>();
for (const week of plan.weeks) {
  for (const item of week.items) {
    const list = itemGroups.get(item.occurrenceId) ?? [];
    list.push({ week: week.weekNumber, item });
    itemGroups.set(item.occurrenceId, list);
  }
}

const scheduledIds = new Set(itemGroups.keys());
const knownIds = new Set(settings.knownOccurrenceIds);
const firstWeek = new Map([...itemGroups].map(([id, parts]) => [id, Math.min(...parts.map((part) => part.week))]));
const dataset = [...itemGroups].map(([occurrenceId, parts]) => {
  const item = parts[0].item;
  const metadata = occurrenceById.get(occurrenceId);
  if (!metadata) throw new Error(`Metadata missing for ${occurrenceId}`);
  const importance = item.importance;
  const manual = settings.manuallyIncluded.includes(occurrenceId);
  const selectionReason = manual
    ? "manual inclusion"
    : importance === "core" || importance === "important"
      ? `${importance} for ${settings.trackId}`
      : "prerequisite closure";
  const knownTags = item.skillTags.filter((skill) => KNOWN_SKILLS.has(skill));
  return {
    occurrenceId,
    canonicalLessonKey: item.canonicalLessonKey,
    title: item.title,
    phase: item.phaseSlug,
    skillTags: item.skillTags,
    estimatedMinutes: item.minutes,
    allocatedMinutes: parts.reduce((sum, part) => sum + part.item.allocatedMinutes, 0),
    prerequisites: item.prerequisites,
    selectionReason,
    importance,
    knownSkillRelationship: knownTags.length === 0 ? "none" : `partial/mixed coverage: ${knownTags.join(", ")}`,
    scheduledWeeks: [...new Set(parts.map((part) => part.week))],
    targetRoleRelevance:
      importance === "core" ? "core requirement" :
      importance === "important" ? "useful advanced material" :
      importance === "optional" ? "optional specialization included as prerequisite" :
      "track-skip item included only as prerequisite",
    trackTargetRoles: track.targetRoles,
    projectRelevant: item.projectRelevant,
  };
}).sort((a, b) => a.scheduledWeeks[0] - b.scheduledWeeks[0] || a.occurrenceId.localeCompare(b.occurrenceId));

const phase = new Map<string, { occurrences: number; minutes: number; core: number; important: number; optional: number; skip: number }>();
const importance = new Map<string, { occurrences: number; minutes: number }>();
for (const row of dataset) {
  const p = phase.get(row.phase) ?? { occurrences: 0, minutes: 0, core: 0, important: 0, optional: 0, skip: 0 };
  p.occurrences += 1;
  p.minutes += row.allocatedMinutes;
  p[row.importance] += 1;
  phase.set(row.phase, p);
  const i = importance.get(row.importance) ?? { occurrences: 0, minutes: 0 };
  i.occurrences += 1;
  i.minutes += row.allocatedMinutes;
  importance.set(row.importance, i);
}

const canonicalGroups = new Map<string, string[]>();
const titleGroups = new Map<string, string[]>();
for (const row of dataset) {
  canonicalGroups.set(row.canonicalLessonKey, [...(canonicalGroups.get(row.canonicalLessonKey) ?? []), row.occurrenceId]);
  const normalized = row.title.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  titleGroups.set(normalized, [...(titleGroups.get(normalized) ?? []), row.occurrenceId]);
}
const duplicateCanonical = [...canonicalGroups].filter(([, ids]) => ids.length > 1);
const duplicateTitles = [...titleGroups].filter(([, ids]) => ids.length > 1);

const dependencyViolations: string[] = [];
const missingUnsatisfied: string[] = [];
let knownPrerequisitesSatisfied = 0;
for (const row of dataset) {
  for (const prerequisite of row.prerequisites) {
    if (scheduledIds.has(prerequisite)) {
      if ((firstWeek.get(prerequisite) ?? Infinity) > (firstWeek.get(row.occurrenceId) ?? -1)) {
        dependencyViolations.push(`${prerequisite} after ${row.occurrenceId}`);
      }
    } else if (knownIds.has(prerequisite)) {
      knownPrerequisitesSatisfied += 1;
    } else {
      missingUnsatisfied.push(`${row.occurrenceId} missing ${prerequisite}`);
    }
  }
}

const visiting = new Set<string>();
const visited = new Set<string>();
let cycleCount = 0;
function visit(id: string): void {
  if (visiting.has(id)) { cycleCount += 1; return; }
  if (visited.has(id)) return;
  visiting.add(id);
  const row = dataset.find((entry) => entry.occurrenceId === id);
  for (const prerequisite of row?.prerequisites ?? []) if (scheduledIds.has(prerequisite)) visit(prerequisite);
  visiting.delete(id);
  visited.add(id);
}
for (const id of scheduledIds) visit(id);

const exclusionRows = settings.knownOccurrenceIds.map((id) => {
  const item = occurrenceById.get(id);
  if (!item) throw new Error(`Excluded metadata missing for ${id}`);
  return { occurrenceId: id, title: item.title, phase: item.phaseSlug, minutes: item.estimatedMinutes ?? 0, skillTags: item.skillTags };
});
const excludedMinutes = exclusionRows.reduce((sum, row) => sum + row.minutes, 0);
const weeklyCapacity = settings.availableHoursPerWeek * 60;
const calculatedMinutes = dataset.reduce((sum, row) => sum + row.allocatedMinutes, 0);
const overflowWeeks = plan.weeks.filter((week) => week.scheduledMinutes > week.capacityMinutes).map((week) => week.weekNumber);

const generated = generateRoadmap({
  trackId: settings.trackId,
  startDate: settings.startDate,
  targetDate: settings.targetDate,
  availableHoursPerWeek: settings.availableHoursPerWeek,
  studyDays: settings.studyDays,
  bufferPreference: settings.bufferPreference,
  manualBufferWeeks: settings.bufferWeeks,
  includeOptionalTopics: settings.includeOptionalTopics,
  completedCanonicalLessonKeys: [],
  masteredCanonicalLessonKeys: [],
  manuallyIncluded: settings.manuallyIncluded,
  manuallyExcluded: settings.manuallyExcluded,
  manualWeekAssignments: settings.manualWeekAssignments,
  knownOccurrenceIds: settings.knownOccurrenceIds,
});
const reincludeId = settings.knownOccurrenceIds[0];
const reinclude = generateRoadmap({
  trackId: settings.trackId,
  startDate: settings.startDate,
  targetDate: settings.targetDate,
  availableHoursPerWeek: settings.availableHoursPerWeek,
  studyDays: settings.studyDays,
  bufferPreference: settings.bufferPreference,
  manualBufferWeeks: settings.bufferWeeks,
  includeOptionalTopics: settings.includeOptionalTopics,
  completedCanonicalLessonKeys: [],
  masteredCanonicalLessonKeys: [],
  manuallyIncluded: [reincludeId],
  manuallyExcluded: settings.manuallyExcluded,
  manualWeekAssignments: settings.manualWeekAssignments,
  knownOccurrenceIds: settings.knownOccurrenceIds,
});
const nonCoreCapstones = dataset
  .filter((row) => row.phase === "19-capstone-projects" && row.importance !== "core")
  .map((row) => row.occurrenceId);
const coreCapstoneIllustration = generateRoadmap({
  trackId: settings.trackId,
  startDate: settings.startDate,
  targetDate: settings.targetDate,
  availableHoursPerWeek: settings.availableHoursPerWeek,
  studyDays: settings.studyDays,
  bufferPreference: settings.bufferPreference,
  manualBufferWeeks: settings.bufferWeeks,
  includeOptionalTopics: settings.includeOptionalTopics,
  completedCanonicalLessonKeys: [],
  masteredCanonicalLessonKeys: [],
  manuallyIncluded: [],
  manuallyExcluded: nonCoreCapstones,
  manualWeekAssignments: settings.manualWeekAssignments,
  knownOccurrenceIds: settings.knownOccurrenceIds,
});

const summary = {
  productionPlanHash: source.planHash,
  deterministicLocalPlanHash: hash(generated.plan),
  deterministicPlanMatch: hash(generated.plan) === source.planHash,
  totals: {
    occurrences: dataset.length,
    minutes: calculatedMinutes,
    reportedMinutes: plan.summary.totalMinutes,
    weeks: plan.weeks.length,
    weeklyCapacity,
    theoreticalWeeks: Math.ceil(calculatedMinutes / weeklyCapacity),
    finalWeekMinutes: plan.weeks.at(-1)?.scheduledMinutes ?? 0,
    overflowWeeks,
  },
  phaseWorkload: Object.fromEntries(phase),
  importanceWorkload: Object.fromEntries(importance),
  selection: {
    defaultTrackSelections: dataset.filter((row) => row.importance === "core" || row.importance === "important").length,
    prerequisiteOnlySelections: dataset.filter((row) => row.importance === "optional" || row.importance === "skip").length,
    manualSelections: dataset.filter((row) => row.selectionReason === "manual inclusion").length,
  },
  knownTopicCoverage: {
    knownSkills: [...KNOWN_SKILLS],
    excludedOccurrences: exclusionRows,
    excludedMinutes,
    reportedSavedMinutes: source.placement.estimatedMinutesSaved,
    scheduledMixedCoverageOccurrences: dataset.filter((row) => row.knownSkillRelationship !== "none").length,
    fullyKnownScheduledOccurrences: dataset.filter((row) => row.skillTags.length > 0 && row.skillTags.every((skill) => KNOWN_SKILLS.has(skill))).length,
  },
  redundancy: {
    duplicateCanonicalGroups: duplicateCanonical,
    exactNormalizedTitleGroups: duplicateTitles,
    confirmedRedundantRequirements: 0,
  },
  prerequisites: {
    dependencyViolations,
    missingUnsatisfied,
    knownPrerequisitesSatisfied,
    cycleCount,
  },
  manualReinclusionOracle: {
    occurrenceId: reincludeId,
    totalOccurrences: reinclude.plan.summary.totalOccurrences,
    totalMinutes: reinclude.plan.summary.totalMinutes,
    weeks: reinclude.plan.weeks.length,
    knownExclusionsRemaining: reinclude.plan.skipped.filter((entry) => entry.reason.startsWith("You already know")).length,
  },
  illustrativeCoreCapstonesOnly: {
    caveat: "Local what-if only: manually excludes every non-core capstone; not a production recommendation or authorized mutation.",
    excludedCapstones: nonCoreCapstones.length,
    totalOccurrences: coreCapstoneIllustration.plan.summary.totalOccurrences,
    totalMinutes: coreCapstoneIllustration.plan.summary.totalMinutes,
    weeks: coreCapstoneIllustration.plan.weeks.length,
    minutesDifference: plan.summary.totalMinutes - coreCapstoneIllustration.plan.summary.totalMinutes,
  },
};

mkdirSync(dirname(DATASET), { recursive: true });
writeFileSync(DATASET, `${JSON.stringify({ generatedAt: new Date().toISOString(), sourcePlanHash: source.planHash, rows: dataset }, null, 2)}\n`, "utf8");
writeFileSync(SUMMARY, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
console.log(JSON.stringify(summary, null, 2));
