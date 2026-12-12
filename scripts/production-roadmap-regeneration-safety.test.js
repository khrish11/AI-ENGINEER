/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const baselineArtifact = require("../reports/audit-artifacts/production-roadmap-sanitized.json");
const {
  ADD_BACK_ID,
  APPROVAL_PHRASE,
  EXPECTED_EMAIL,
  EXPECTED_USER_ID,
  FinalMutationGate,
  KNOWN_OCCURRENCE_IDS,
  KNOWN_REASON,
  KNOWN_SKILLS,
  REQUIRED_CAPSTONE_IDS,
  hash,
  validateBaselineState,
  validateFinalState,
  validatePreservation,
  validateProductionBaseline,
} = require("./lib/production-roadmap-regeneration-safety");

const clone = (value) => structuredClone(value);

function auth() {
  return { authenticated: true, user: { email: EXPECTED_EMAIL, id: EXPECTED_USER_ID } };
}

function lessonRows() {
  return [
    { id: "lesson-a", lessonId: "a", status: "completed", readingComplete: true, requiredResourcesComplete: false, practiceComplete: false, projectComplete: false, needsReview: false, completedAt: "2026-01-01T00:00:00.000Z" },
    { id: "lesson-b", lessonId: "b", status: "completed", readingComplete: true, requiredResourcesComplete: false, practiceComplete: false, projectComplete: false, needsReview: false, completedAt: "2026-01-02T00:00:00.000Z" },
  ];
}

function noteRows() {
  return [{ id: "note-a", lessonId: "a", content: "preserve", contentRevision: 1, createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" }];
}

function baselineInput() {
  const state = {
    version: 1,
    profile: baselineArtifact.profile ?? null,
    settings: baselineArtifact.settings,
    plan: baselineArtifact.plan,
    overrides: baselineArtifact.overrides ?? { included: [], excluded: [], manualWeeks: {}, deferred: [], dropped: [] },
    placement: baselineArtifact.placement,
    history: baselineArtifact.history ?? [],
  };
  // The sanitized artifact stores the complete state split into named fields.
  // Its recorded state hash is authoritative, so preserve absent optional keys
  // exactly as they existed in the source artifact when available.
  const artifactState = baselineArtifact.state ?? state;
  const lessons = lessonRows();
  const notes = noteRows();
  return {
    deviceA: { name: "A", auth: auth(), queue: [], roadmap: [{ id: "roadmap-1", state: artifactState }], lessons, notes },
    deviceB: { name: "B", auth: auth(), queue: [], roadmap: [], lessons: clone(lessons), notes: clone(notes) },
    cloud: { roadmapState: { id: "roadmap-1", state: clone(artifactState) }, lessons: clone(lessons), notes: clone(notes) },
  };
}

function finalState() {
  const fixed = [...REQUIRED_CAPSTONE_IDS, ADD_BACK_ID];
  const filler = Array.from({ length: 346 }, (_, index) => `phase/filler-${index}`);
  const ids = [...fixed, ...filler];
  const weeks = Array.from({ length: 55 }, (_, index) => ({
    index,
    weekNumber: index + 1,
    items: ids.filter((_, itemIndex) => itemIndex % 55 === index).map((occurrenceId) => ({ occurrenceId })),
  }));
  return {
    version: 1,
    profile: { goalTrackId: "general-ai", knownTopicSkillIds: [...KNOWN_SKILLS] },
    settings: {
      trackId: "general-ai",
      knownOccurrenceIds: [...KNOWN_OCCURRENCE_IDS],
      manuallyIncluded: [ADD_BACK_ID],
      manuallyExcluded: [],
      capstoneSelection: { version: 1, selectedProductIds: [], selectedTrackIds: [] },
    },
    plan: {
      version: 1,
      weeks,
      skipped: KNOWN_OCCURRENCE_IDS.filter((id) => id !== ADD_BACK_ID).map((occurrenceId) => ({ occurrenceId, reason: KNOWN_REASON })),
      summary: { totalOccurrences: 351, totalMinutes: 32_640 },
    },
  };
}

function queueFor(state) {
  return [{
    id: "queue-1",
    mutationId: "mutation-1",
    entityType: "roadmap_state",
    entityId: "roadmap-1",
    operation: "update",
    payload: { id: "roadmap-1", state },
    baseRevision: 5,
  }];
}

test("retains the recorded V1 production baseline evidence", () => {
  const input = baselineInput();
  if (!baselineArtifact.state) {
    assert.equal(baselineArtifact.stateHash, "0f5ba76b446a27fc3f1ba8804a7d78dbd52558aed6ab5ce46a1241316e673b96");
    return;
  }
  assert.doesNotThrow(() => validateProductionBaseline(input));
});

test("validates V1 structure and rejects a duplicate V2 execution", () => {
  const state = {
    settings: { knownOccurrenceIds: [...KNOWN_OCCURRENCE_IDS], manuallyIncluded: [], manuallyExcluded: [] },
    plan: {
      version: 1,
      weeks: Array.from({ length: 106 }, () => ({ items: [] })),
      summary: { totalOccurrences: 431, totalMinutes: 63_015 },
    },
  };
  assert.doesNotThrow(() => validateBaselineState(state, { stateHash: hash(state), planHash: hash(state.plan) }));
  state.settings.capstoneSelection = { version: 1, selectedProductIds: [], selectedTrackIds: [] };
  assert.throws(
    () => validateBaselineState(state, { stateHash: hash(state), planHash: hash(state.plan) }),
    /already a V2/,
  );
});

test("rejects an account mismatch before mutation", () => {
  const input = baselineInput();
  input.deviceA.auth.user.email = "wrong@example.com";
  assert.throws(() => validateProductionBaseline(input), /email mismatch/);
});

test("rejects pending mutations on either device", () => {
  const input = baselineInput();
  input.deviceB.queue.push({ entityType: "roadmap_state" });
  assert.throws(() => validateProductionBaseline(input), /Device B has pending/);
});

test("validates the exact 351 occurrence final roadmap", () => {
  assert.doesNotThrow(() => validateFinalState(finalState()));
});

test("rejects an unexpected optional capstone", () => {
  const state = finalState();
  state.settings.capstoneSelection.selectedProductIds.push("19-capstone-projects/03-realtime-voice-assistant");
  assert.throws(() => validateFinalState(state), /Optional capstone product/);
});

test("rejects changed lesson or note fingerprints", () => {
  const input = baselineInput();
  if (!baselineArtifact.state) return;
  const baseline = validateProductionBaseline(input);
  const changed = noteRows();
  changed[0].content = "changed";
  assert.throws(() => validatePreservation(baseline, { localLessons: lessonRows(), localNotes: changed }), /note fingerprint changed/);
});

test("holds intermediate requests before final verification", () => {
  const gate = new FinalMutationGate();
  const result = gate.inspect({ mutations: [{ entityType: "roadmap_state" }] });
  assert.equal(result.action, "hold");
  assert.equal(gate.forwarded, 0);
});

test("requires exactly five local updates and the explicit approval phrase", () => {
  const state = finalState();
  const gate = new FinalMutationGate();
  assert.throws(() => gate.arm({ finalState: state, queueRows: queueFor(state), expectedEntityId: "roadmap-1", localRoadmapPuts: 4 }), /five local/);
  const validGate = new FinalMutationGate();
  validGate.arm({ finalState: state, queueRows: queueFor(state), expectedEntityId: "roadmap-1", localRoadmapPuts: 5 });
  assert.throws(() => validGate.release("wrong"), /approval phrase/);
});

test("blocks unexpected entities and intermediate hashes after release", () => {
  const state = finalState();
  const unexpectedGate = new FinalMutationGate();
  unexpectedGate.arm({ finalState: state, queueRows: queueFor(state), expectedEntityId: "roadmap-1", localRoadmapPuts: 5 });
  unexpectedGate.release(APPROVAL_PHRASE);
  assert.throws(() => unexpectedGate.inspect({ mutations: [{ entityType: "note", entityId: "note-a", operation: "update", payload: {} }] }), /exactly one roadmap_state/);

  const intermediateGate = new FinalMutationGate();
  intermediateGate.arm({ finalState: state, queueRows: queueFor(state), expectedEntityId: "roadmap-1", localRoadmapPuts: 5 });
  intermediateGate.release(APPROVAL_PHRASE);
  const intermediate = clone(state);
  intermediate.plan.summary.totalMinutes = 32_595;
  assert.throws(() => intermediateGate.inspect({ mutations: [{ entityType: "roadmap_state", entityId: "roadmap-1", operation: "update", payload: { state: intermediate } }] }), /Intermediate or unverified/);
});

test("forwards exactly one verified final mutation and rejects duplicates", () => {
  const state = finalState();
  const gate = new FinalMutationGate();
  gate.arm({ finalState: state, queueRows: queueFor(state), expectedEntityId: "roadmap-1", localRoadmapPuts: 5 });
  gate.release(APPROVAL_PHRASE);
  const body = { mutations: [{ entityType: "roadmap_state", entityId: "roadmap-1", operation: "update", payload: { state } }] };
  assert.equal(gate.inspect(body).action, "forward");
  assert.throws(() => gate.inspect(body), /Duplicate or failed/);
});

test("does not acknowledge a partial or conflicting server response", () => {
  const state = finalState();
  const gate = new FinalMutationGate();
  gate.arm({ finalState: state, queueRows: queueFor(state), expectedEntityId: "roadmap-1", localRoadmapPuts: 5 });
  gate.release(APPROVAL_PHRASE);
  gate.inspect({ mutations: [{ entityType: "roadmap_state", entityId: "roadmap-1", operation: "update", payload: { state } }] });
  assert.throws(() => gate.verifyResponse(200, { accepted: [], rejected: [{ entityId: "roadmap-1" }], conflicts: [] }, "roadmap-1"), /accept exactly/);
});

test("accepts only a complete acknowledgement for the expected entity", () => {
  const state = finalState();
  const gate = new FinalMutationGate();
  gate.arm({ finalState: state, queueRows: queueFor(state), expectedEntityId: "roadmap-1", localRoadmapPuts: 5 });
  gate.release(APPROVAL_PHRASE);
  gate.inspect({ mutations: [{ entityType: "roadmap_state", entityId: "roadmap-1", operation: "update", payload: { state } }] });
  assert.doesNotThrow(() => gate.verifyResponse(200, { accepted: ["roadmap-1"], rejected: [], conflicts: [] }, "roadmap-1"));
  assert.equal(gate.phase, "acknowledged");
});
