/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

const crypto = require("node:crypto");

const EXPECTED_EMAIL = "mindgamerthelegend@gmail.com";
const EXPECTED_USER_ID = "459e20f0-04c6-4a87-94c3-c5dad46a99a7";
const BASELINE_STATE_HASH = "0f5ba76b446a27fc3f1ba8804a7d78dbd52558aed6ab5ce46a1241316e673b96";
const BASELINE_PLAN_HASH = "ed028c412943f5f934888cbfaa4caa84cc6943b25b633d1cd23c93476ee9053f";
const ADD_BACK_ID = "07-transformers-deep-dive/01-why-transformers";
const APPROVAL_PHRASE = "AUTHORIZE_EXISTING_ROADMAP_REGENERATION_351_32640";
const KNOWN_REASON = "You already know this — kept out of your plan.";
const KNOWN_SKILLS = ["python", "git", "docker", "transformers", "attention"];
const KNOWN_OCCURRENCE_IDS = [
  "07-transformers-deep-dive/01-why-transformers",
  "07-transformers-deep-dive/02-self-attention-from-scratch",
  "07-transformers-deep-dive/03-multi-head-attention",
  "07-transformers-deep-dive/04-positional-encoding",
  "07-transformers-deep-dive/05-full-transformer",
  "07-transformers-deep-dive/06-bert-masked-language-modeling",
  "07-transformers-deep-dive/07-gpt-causal-language-modeling",
  "07-transformers-deep-dive/08-t5-bart-encoder-decoder",
  "07-transformers-deep-dive/11-mixture-of-experts",
  "07-transformers-deep-dive/15-attention-variants",
];
const REQUIRED_CAPSTONE_IDS = [
  "19-capstone-projects/01-terminal-native-coding-agent",
  "19-capstone-projects/02-rag-over-codebase",
  "19-capstone-projects/08-production-rag-chatbot",
  "19-capstone-projects/11-llm-observability-dashboard",
];

function invariant(condition, message) {
  if (!condition) throw new Error(message);
}

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
}

function stableStringify(value) {
  return JSON.stringify(stable(value));
}

function hash(value) {
  return crypto.createHash("sha256").update(stableStringify(value)).digest("hex");
}

function sorted(values) {
  return [...values].sort((a, b) => String(a).localeCompare(String(b)));
}

function lessonFingerprint(rows) {
  return hash(rows.map((row) => ({
    id: row.id ?? null,
    lessonId: row.lessonId,
    lessonHref: row.lessonHref ?? null,
    status: row.status,
    readingComplete: row.readingComplete,
    requiredResourcesComplete: row.requiredResourcesComplete,
    practiceComplete: row.practiceComplete,
    projectComplete: row.projectComplete,
    masteryScore: row.masteryScore ?? null,
    needsReview: row.needsReview,
    startedAt: row.startedAt ?? null,
    completedAt: row.completedAt ?? null,
    masteredAt: row.masteredAt ?? null,
  })).sort((a, b) => String(a.lessonId).localeCompare(String(b.lessonId))));
}

function noteFingerprint(rows) {
  return hash(rows.map((row) => ({
    id: row.id,
    lessonId: row.lessonId ?? null,
    resourceId: row.resourceId ?? null,
    projectId: row.projectId ?? null,
    content: row.content,
    contentRevision: row.contentRevision,
    createdAt: row.createdAt ?? null,
    updatedAt: row.updatedAt ?? null,
  })).sort((a, b) => String(a.id).localeCompare(String(b.id))));
}

function validateAccount(auth, deviceName) {
  invariant(auth?.authenticated === true, `${deviceName} is not authenticated`);
  invariant(auth.user?.email === EXPECTED_EMAIL, `${deviceName} authenticated email mismatch`);
  invariant(auth.user?.id === EXPECTED_USER_ID, `${deviceName} authenticated user ID mismatch`);
}

function validateBaselineState(state, expected = { stateHash: BASELINE_STATE_HASH, planHash: BASELINE_PLAN_HASH }) {
  invariant(state?.plan && state?.settings, "V1 roadmap state is missing");
  invariant(hash(state) === expected.stateHash, "V1 roadmap state hash mismatch");
  invariant(hash(state.plan) === expected.planHash, "V1 roadmap plan hash mismatch");
  invariant(state.plan.version === 1, "Baseline plan version mismatch");
  invariant(state.plan.summary?.totalOccurrences === 431, "Baseline occurrence count mismatch");
  invariant(state.plan.summary?.totalMinutes === 63_015, "Baseline workload mismatch");
  invariant(state.plan.weeks?.length === 106, "Baseline week count mismatch");
  invariant(state.settings.capstoneSelection === undefined, "Baseline is already a V2 selection plan");
  invariant((state.settings.knownOccurrenceIds ?? []).length === 10, "Baseline known occurrence count mismatch");
  invariant((state.settings.manuallyIncluded ?? []).length === 0, "Baseline already has a manual inclusion");
  invariant((state.settings.manuallyExcluded ?? []).length === 0, "Baseline has an unexpected manual exclusion");
  return { stateHash: hash(state), planHash: hash(state.plan) };
}

function validateDevicePreflight(device, { requireRoadmap }) {
  validateAccount(device.auth, `Device ${device.name}`);
  invariant(device.queue.length === 0, `Device ${device.name} has pending sync mutations`);
  invariant(device.lessons.length === 2, `Device ${device.name} lesson count mismatch`);
  invariant(device.notes.length === 1, `Device ${device.name} note count mismatch`);
  if (requireRoadmap) {
    invariant(device.roadmap.length === 1, `Device ${device.name} must contain one V1 roadmap`);
    validateBaselineState(device.roadmap[0].state);
  } else {
    invariant(device.roadmap.length === 0, `Device ${device.name} must not have a local roadmap before restore`);
  }
}

function validateProductionBaseline({ deviceA, deviceB, cloud }) {
  // Check both identities and queues before deeper state parsing so a stale
  // secondary device always fails the run at the earliest safety boundary.
  validateAccount(deviceA.auth, "Device A");
  validateAccount(deviceB.auth, "Device B");
  invariant(deviceA.queue.length === 0, "Device A has pending sync mutations");
  invariant(deviceB.queue.length === 0, "Device B has pending sync mutations");
  validateDevicePreflight(deviceA, { requireRoadmap: true });
  validateDevicePreflight(deviceB, { requireRoadmap: false });
  invariant(cloud?.roadmapState?.state, "Cloud V1 roadmap is missing");
  validateBaselineState(cloud.roadmapState.state);
  invariant(stableStringify(deviceA.roadmap[0].state) === stableStringify(cloud.roadmapState.state), "Device A and cloud V1 roadmap differ");
  invariant((cloud.lessons ?? []).length === 2, "Cloud lesson count mismatch");
  invariant((cloud.notes ?? []).length === 1, "Cloud note count mismatch");
  return {
    stateHash: hash(cloud.roadmapState.state),
    planHash: hash(cloud.roadmapState.state.plan),
    localLessonFingerprint: lessonFingerprint(deviceA.lessons),
    localNoteFingerprint: noteFingerprint(deviceA.notes),
    cloudLessonFingerprint: lessonFingerprint(cloud.lessons),
    cloudNoteFingerprint: noteFingerprint(cloud.notes),
  };
}

function logicalOccurrenceIds(plan) {
  return new Set(plan.weeks.flatMap((week) => week.items.map((item) => item.occurrenceId)));
}

function validateFinalState(state) {
  invariant(state?.plan && state?.settings && state?.profile, "Final roadmap state is incomplete");
  invariant(state.plan.summary?.totalOccurrences === 351, "Final occurrence count must be 351");
  invariant(state.plan.summary?.totalMinutes === 32_640, "Final workload must be 32,640 minutes");
  invariant(state.plan.weeks?.length === 55, "Final schedule must be 55 weeks");
  invariant(state.settings.trackId === "general-ai", "Final track mismatch");
  invariant(stableStringify(sorted(state.profile.knownTopicSkillIds ?? [])) === stableStringify(sorted(KNOWN_SKILLS)), "Five known skills were not preserved");
  invariant(stableStringify(sorted(state.settings.knownOccurrenceIds ?? [])) === stableStringify(sorted(KNOWN_OCCURRENCE_IDS)), "Known occurrence IDs changed");
  invariant(stableStringify(state.settings.manuallyIncluded ?? []) === stableStringify([ADD_BACK_ID]), "Manual Add back mismatch");
  invariant((state.settings.manuallyExcluded ?? []).length === 0, "Unexpected manual exclusion");
  const selection = state.settings.capstoneSelection;
  invariant(selection?.version === 1, "Capstone selection version mismatch");
  invariant((selection.selectedProductIds ?? []).length === 0, "Optional capstone product selected");
  invariant((selection.selectedTrackIds ?? []).length === 0, "Optional capstone track selected");

  const ids = logicalOccurrenceIds(state.plan);
  invariant(ids.size === 351, "Final plan contains duplicate or missing logical occurrences");
  invariant(ids.has(ADD_BACK_ID), "Manual Add back occurrence is not scheduled");
  const capstones = sorted([...ids].filter((id) => id.startsWith("19-capstone-projects/")));
  invariant(stableStringify(capstones) === stableStringify(sorted(REQUIRED_CAPSTONE_IDS)), "Final capstones are not exactly the four required core projects");
  const skipped = new Map((state.plan.skipped ?? []).map((entry) => [entry.occurrenceId, entry.reason]));
  invariant(!skipped.has(ADD_BACK_ID), "Manual Add back remains skipped");
  for (const id of KNOWN_OCCURRENCE_IDS.filter((value) => value !== ADD_BACK_ID)) {
    invariant(!ids.has(id), `Known occurrence was unexpectedly scheduled: ${id}`);
    invariant(skipped.get(id) === KNOWN_REASON, `Known exclusion reason changed: ${id}`);
  }
  return { stateHash: hash(state), planHash: hash(state.plan), entityState: state };
}

function validateCoreOnlyState(state) {
  invariant(state?.plan && state?.settings && state?.profile, "Core-only roadmap state is incomplete");
  invariant(state.plan.summary?.totalOccurrences === 350, "Core-only occurrence count must be 350");
  invariant(state.plan.summary?.totalMinutes === 32_595, "Core-only workload must be 32,595 minutes");
  invariant(state.plan.weeks?.length === 55, "Core-only schedule must be 55 weeks");
  invariant(stableStringify(sorted(state.profile.knownTopicSkillIds ?? [])) === stableStringify(sorted(KNOWN_SKILLS)), "Core-only known skills mismatch");
  invariant(stableStringify(sorted(state.settings.knownOccurrenceIds ?? [])) === stableStringify(sorted(KNOWN_OCCURRENCE_IDS)), "Core-only known occurrence IDs changed");
  invariant((state.settings.manuallyIncluded ?? []).length === 0, "Core-only plan already has a manual inclusion");
  const selection = state.settings.capstoneSelection;
  invariant(selection?.version === 1, "Core-only capstone selection version mismatch");
  invariant((selection.selectedProductIds ?? []).length === 0, "Core-only plan selected an optional product");
  invariant((selection.selectedTrackIds ?? []).length === 0, "Core-only plan selected an optional track");
  const ids = logicalOccurrenceIds(state.plan);
  const capstones = sorted([...ids].filter((id) => id.startsWith("19-capstone-projects/")));
  invariant(stableStringify(capstones) === stableStringify(sorted(REQUIRED_CAPSTONE_IDS)), "Core-only capstones are not exactly the four required projects");
  for (const id of KNOWN_OCCURRENCE_IDS) invariant(!ids.has(id), `Core-only known occurrence was scheduled: ${id}`);
  return { stateHash: hash(state), planHash: hash(state.plan) };
}

function validatePreservation(baseline, { localLessons, localNotes, cloudLessons, cloudNotes }) {
  invariant(lessonFingerprint(localLessons) === baseline.localLessonFingerprint, "Local lesson progress fingerprint changed");
  invariant(noteFingerprint(localNotes) === baseline.localNoteFingerprint, "Local note fingerprint changed");
  if (cloudLessons) invariant(lessonFingerprint(cloudLessons) === baseline.cloudLessonFingerprint, "Cloud lesson progress fingerprint changed");
  if (cloudNotes) invariant(noteFingerprint(cloudNotes) === baseline.cloudNoteFingerprint, "Cloud note fingerprint changed");
}

function validateFinalQueue(queueRows, expectedEntityId) {
  invariant(queueRows.length === 1, "Final queue must contain exactly one coalesced mutation");
  const row = queueRows[0];
  invariant(row.entityType === "roadmap_state", "Final queue contains a non-roadmap mutation");
  invariant(row.entityId === expectedEntityId, "Final queue roadmap entity ID changed");
  invariant(row.operation === "update", "Existing roadmap must synchronize as an update");
  invariant(row.payload?.state, "Final queue payload is missing roadmap state");
  return row;
}

class FinalMutationGate {
  constructor() {
    this.phase = "hold";
    this.expectedEntityId = null;
    this.expectedStateHash = null;
    this.forwarded = 0;
    this.held = 0;
  }

  arm({ finalState, queueRows, expectedEntityId, localRoadmapPuts }) {
    invariant(this.phase === "hold", "Mutation gate cannot be armed twice");
    invariant(localRoadmapPuts === 5, "Expected exactly five local roadmap updates");
    validateFinalState(finalState);
    const row = validateFinalQueue(queueRows, expectedEntityId);
    invariant(hash(row.payload.state) === hash(finalState), "Queued roadmap is not the verified final roadmap");
    this.expectedEntityId = expectedEntityId;
    this.expectedStateHash = hash(finalState);
    this.phase = "armed";
  }

  release(approvalPhrase) {
    invariant(this.phase === "armed", "Mutation gate is not armed");
    invariant(approvalPhrase === APPROVAL_PHRASE, "Explicit regeneration approval phrase mismatch");
    this.phase = "released";
  }

  inspect(body) {
    const mutations = Array.isArray(body?.mutations) ? body.mutations : [];
    const roadmapOnly = mutations.length === 1 && mutations[0]?.entityType === "roadmap_state";
    if (this.phase === "hold" || this.phase === "armed") {
      invariant(roadmapOnly, "Intermediate batch contains an unexpected or duplicate mutation");
      this.held += 1;
      return { action: "hold", reason: "final roadmap has not been explicitly released" };
    }
    invariant(this.phase === "released", "Duplicate or failed mutation release attempted");
    invariant(this.forwarded === 0, "Only one production sync POST may be forwarded");
    invariant(roadmapOnly, "Outgoing batch must contain exactly one roadmap_state mutation");
    const mutation = mutations[0];
    invariant(mutation.operation === "update", "Outgoing roadmap mutation must be an update");
    invariant(mutation.entityId === this.expectedEntityId, "Outgoing roadmap entity ID mismatch");
    invariant(mutation.payload?.state, "Outgoing roadmap payload is missing state");
    invariant(hash(mutation.payload.state) === this.expectedStateHash, "Intermediate or unverified roadmap payload was blocked");
    this.forwarded += 1;
    this.phase = "consumed";
    return { action: "forward", mutation };
  }

  verifyResponse(status, response, entityId) {
    invariant(this.phase === "consumed" && this.forwarded === 1, "No final mutation was forwarded");
    invariant(status === 200, `Sync returned HTTP ${status}`);
    invariant(stableStringify(response?.accepted ?? []) === stableStringify([entityId]), "Server did not accept exactly the expected roadmap entity");
    invariant((response?.rejected ?? []).length === 0, "Server rejected the roadmap mutation");
    invariant((response?.conflicts ?? []).length === 0, "Server reported a roadmap conflict");
    this.phase = "acknowledged";
  }
}

module.exports = {
  ADD_BACK_ID,
  APPROVAL_PHRASE,
  BASELINE_PLAN_HASH,
  BASELINE_STATE_HASH,
  EXPECTED_EMAIL,
  EXPECTED_USER_ID,
  FinalMutationGate,
  KNOWN_OCCURRENCE_IDS,
  KNOWN_REASON,
  KNOWN_SKILLS,
  REQUIRED_CAPSTONE_IDS,
  hash,
  invariant,
  lessonFingerprint,
  noteFingerprint,
  stableStringify,
  validateAccount,
  validateBaselineState,
  validateCoreOnlyState,
  validateFinalQueue,
  validateFinalState,
  validatePreservation,
  validateProductionBaseline,
};
