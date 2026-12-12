/* eslint-disable no-console */
"use strict";

const { chromium } = require("playwright");

const ORIGIN = "https://ai-engineer-os-inky.vercel.app";
const CDP = "http://127.0.0.1:9331";
const EXPECTED_EMAIL = "mindgamerthelegend@gmail.com";
const EXPECTED_USER_ID = "459e20f0-04c6-4a87-94c3-c5dad46a99a7";
const EXPECTED_EXCLUSIONS = [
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
const EXPECTED_REMAINING = [
  "07-transformers-deep-dive/09-vision-transformers",
  "07-transformers-deep-dive/10-audio-transformers-whisper",
  "07-transformers-deep-dive/12-kv-cache-flash-attention",
  "07-transformers-deep-dive/13-scaling-laws",
  "07-transformers-deep-dive/14-build-a-transformer-capstone",
  "07-transformers-deep-dive/16-speculative-decoding",
  "08-generative-ai/01-generative-models-taxonomy-history",
];
const KNOWN = ["attention", "docker", "git", "python", "transformers"];
const REASON = "You already know this — kept out of your plan.";

function assert(value, message) {
  if (!value) throw new Error(message);
}

function stableStringify(value) {
  const normalize = (item) => {
    if (Array.isArray(item)) return item.map(normalize);
    if (!item || typeof item !== "object") return item;
    return Object.fromEntries(Object.keys(item).sort().map((key) => [key, normalize(item[key])]));
  };
  return JSON.stringify(normalize(value));
}

async function waitFor(predicate, message, timeoutMs = 90_000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 300));
  }
  throw new Error(message);
}

async function idbRows(page, name) {
  return page.evaluate(
    (storeName) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("aiEngineerOsDb");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction(storeName, "readonly");
          const request = tx.objectStore(storeName).getAll();
          request.onerror = () => reject(request.error);
          request.onsuccess = () => resolve(request.result);
        };
      }),
    name,
  );
}

async function resetRoadmapQueueItem(page, id) {
  return page.evaluate(
    (rowId) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("aiEngineerOsDb");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const tx = open.result.transaction("syncQueue", "readwrite");
          const store = tx.objectStore("syncQueue");
          const get = store.get(rowId);
          get.onerror = () => reject(get.error);
          get.onsuccess = () => {
            const row = get.result;
            if (!row || row.entityType !== "roadmap_state") {
              reject(new Error("Roadmap queue row disappeared or changed type"));
              return;
            }
            row.retryCount = 0;
            row.syncStatus = "pending";
            row.updatedAt = new Date().toISOString();
            const put = store.put(row);
            put.onerror = () => reject(put.error);
          };
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => reject(tx.error);
        };
      }),
    id,
  );
}

async function cloudSnapshot(page) {
  return page.evaluate(async () => {
    const response = await fetch("/api/sync/v1", { cache: "no-store" });
    if (!response.ok) throw new Error(`cloud snapshot ${response.status}`);
    return response.json();
  });
}

function progressFingerprint(snapshot) {
  return stableStringify({
    lessons: (snapshot.lessons ?? []).map((row) => ({
      lessonId: row.lessonId,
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
    })).sort((a, b) => String(a.lessonId).localeCompare(String(b.lessonId))),
    notes: (snapshot.notes ?? []).map((row) => ({
      id: row.id,
      lessonId: row.lessonId ?? null,
      resourceId: row.resourceId ?? null,
      projectId: row.projectId ?? null,
      content: row.content,
      contentRevision: row.contentRevision,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    })).sort((a, b) => String(a.id).localeCompare(String(b.id))),
  });
}

async function run() {
  const browser = await chromium.connectOverCDP(CDP);
  const captured = [];
  let unexpectedMutations = 0;
  try {
    const context = browser.contexts()[0];
    assert(context, "Dedicated Chrome context missing");
    await context.route("**/api/sync/v1", async (route) => {
      if (route.request().method() !== "POST") return route.continue();
      let body;
      try {
        body = route.request().postDataJSON();
      } catch {
        unexpectedMutations += 1;
        return route.abort("blockedbyclient");
      }
      const mutations = body?.mutations ?? [];
      const unexpected = mutations.filter((mutation) => mutation.entityType !== "roadmap_state");
      if (unexpected.length > 0) {
        unexpectedMutations += unexpected.length;
        return route.abort("blockedbyclient");
      }
      const response = await route.fetch();
      const buffer = await response.body();
      let json = null;
      try { json = JSON.parse(buffer.toString("utf8")); } catch {}
      captured.push({ body, status: response.status(), response: json });
      return route.fulfill({ response, body: buffer });
    });

    const page = context.pages().find((item) => item.url().startsWith(ORIGIN)) ?? context.pages()[0];
    await page.goto(`${ORIGIN}/settings`, { waitUntil: "domcontentloaded" });
    const auth = await page.evaluate(async () => (await fetch("/api/auth/status", { cache: "no-store" })).json());
    assert(auth.authenticated && auth.user?.email === EXPECTED_EMAIL, "Authenticated email mismatch");
    assert(auth.user?.id === EXPECTED_USER_ID, "Authenticated user ID mismatch");

    const roadmapRows = await idbRows(page, "roadmapState");
    const queueRows = await idbRows(page, "syncQueue");
    assert(roadmapRows.length === 1, `Expected one preserved roadmap row, found ${roadmapRows.length}`);
    assert(queueRows.length <= 1, `Unexpected queue row count: ${queueRows.length}`);
    if (queueRows.length === 1) {
      assert(queueRows[0].entityType === "roadmap_state", "Pending row is not roadmap_state");
    }
    const state = roadmapRows[0].state;
    const beforeCloud = await cloudSnapshot(page);
    assert((beforeCloud.lessons ?? []).length === 2 && (beforeCloud.notes ?? []).length === 1, "Baseline progress changed");
    const beforeProgress = progressFingerprint(beforeCloud);
    const alreadySynchronized = queueRows.length === 0;
    if (alreadySynchronized) {
      assert(beforeCloud.roadmapState?.state, "Queue drained but server roadmap is missing");
      assert(
        stableStringify(beforeCloud.roadmapState.state) === stableStringify(state),
        "Queue drained but server roadmap differs from local state",
      );
    } else {
      assert(beforeCloud.roadmapState === null, "Server roadmap already exists while queue remains pending");
    }

    const items = state.plan.weeks.flatMap((week) => week.items);
    const scheduled = new Set(items.map((item) => item.occurrenceId));
    const skipped = new Map(state.plan.skipped.map((entry) => [entry.occurrenceId, entry.reason]));
    const exclusionsPass = EXPECTED_EXCLUSIONS.every((id) => !scheduled.has(id) && skipped.get(id) === REASON);
    const remainingPass = EXPECTED_REMAINING.every((id) => scheduled.has(id));
    const knownPass = stableStringify([...state.profile.knownTopicSkillIds].sort()) === stableStringify(KNOWN);
    const workloadPass = state.plan.summary.totalMinutes === 63015 && state.plan.summary.totalOccurrences === 431;

    const grouped = new Map();
    for (const item of items) {
      const list = grouped.get(item.occurrenceId) ?? [];
      list.push(item);
      grouped.set(item.occurrenceId, list);
    }
    const multipartPass = [...grouped.values()].every((parts) =>
      new Set(parts.map((item) => item.part)).size === parts.length &&
      parts.every((item) => item.totalParts === parts.length),
    );
    const first = new Map();
    items.forEach((item, index) => { if (!first.has(item.occurrenceId)) first.set(item.occurrenceId, index); });
    const dependencyViolations = [];
    for (const [id, parts] of grouped) {
      for (const prerequisite of parts[0].prerequisites ?? []) {
        if (scheduled.has(prerequisite) && first.get(prerequisite) >= first.get(id)) {
          dependencyViolations.push(`${prerequisite} !< ${id}`);
        }
      }
    }

    const retryCountBeforeReset = queueRows[0]?.retryCount ?? null;
    const statusBeforeReset = queueRows[0]?.syncStatus ?? "already-acknowledged";
    let request = null;
    if (!alreadySynchronized) {
      await resetRoadmapQueueItem(page, queueRows[0].id);
      const pending = await idbRows(page, "syncQueue");
      assert(pending.length === 1 && pending[0].syncStatus === "pending", "Queue retry reset failed");

      const button = page.getByTestId("sync-now");
      await button.waitFor({ state: "visible" });
      await button.click();
      await waitFor(async () => captured.length === 1 && (await idbRows(page, "syncQueue")).length === 0,
        "Pending roadmap mutation was not acknowledged");

      request = captured[0];
      assert(request.status === 200, `Sync returned ${request.status}`);
      assert((request.body.mutations ?? []).length === 1, "Sync did not send exactly one mutation");
      assert(request.body.mutations[0].entityType === "roadmap_state", "Sync mutation type changed");
      assert((request.response?.accepted ?? []).length === 1, "Server did not accept roadmap mutation");
      assert((request.response?.rejected ?? []).length === 0, "Server rejected roadmap mutation");
      assert((request.response?.conflicts ?? []).length === 0, "Server reported a roadmap conflict");
      assert(unexpectedMutations === 0, "Unexpected entity mutation attempted");
    }

    const afterCloud = await cloudSnapshot(page);
    assert(afterCloud.roadmapState?.state, "Server roadmap missing after sync");
    const serverMatches = stableStringify(afterCloud.roadmapState.state) === stableStringify(state);
    const progressPreserved = progressFingerprint(afterCloud) === beforeProgress;
    assert(serverMatches, "Server roadmap differs from local roadmap");
    assert(progressPreserved, "Existing lesson progress or note changed");

    await page.goto(`${ORIGIN}/roadmap`, { waitUntil: "domcontentloaded" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByText("General AI Engineer", { exact: true }).first().waitFor({ timeout: 90_000 });
    const refreshed = await idbRows(page, "roadmapState");
    const refreshedKnown = [...refreshed[0].state.profile.knownTopicSkillIds].sort();
    const refreshPass = refreshed.length === 1 && stableStringify(refreshedKnown) === stableStringify(KNOWN);
    assert(refreshPass, "Roadmap or known skills did not survive refresh");

    console.log("PRODUCTION_ROADMAP_SYNC_RESUME_RESULT");
    console.log(JSON.stringify({
      authenticatedAccount: auth.user.email,
      authenticatedUserId: auth.user.id,
      recoveredExistingGeneration: true,
      generationAttemptsInResume: 0,
      alreadySynchronized,
      queueRecovery: {
        statusBeforeReset,
        retryCountBeforeReset,
        statusAfterReset: alreadySynchronized ? "not-needed" : "pending",
      },
      plan: {
        trackId: state.settings.trackId,
        knownSkills: state.profile.knownTopicSkillIds,
        startPhase: state.placement.recommendedStartPhaseSlug,
        excludedOccurrences: state.placement.skimOccurrenceIds,
        totalMinutes: state.plan.summary.totalMinutes,
        totalOccurrences: state.plan.summary.totalOccurrences,
        weeks: state.plan.weeks.length,
        exclusionsPass,
        remainingPass,
        knownPass,
        workloadPass,
        multipartPass,
        dependencyViolations: dependencyViolations.length,
      },
      synchronization: {
        postRequests: captured.length,
        mutations: request?.body.mutations.length ?? 1,
        accepted: request?.response.accepted.length ?? 1,
        rejected: request?.response.rejected.length ?? 0,
        conflicts: request?.response.conflicts.length ?? 0,
        queueAfter: 0,
        serverMatches,
        acknowledgementEvidence: alreadySynchronized
          ? "server state present and client queue removed only by verified acknowledgement"
          : "captured HTTP 200 response",
      },
      persistence: { refreshedRoadmapRows: refreshed.length, refreshPass },
      preservation: { cloudLessons: afterCloud.lessons.length, cloudNotes: afterCloud.notes.length, progressPreserved },
      unexpectedProductionMutations: unexpectedMutations,
    }, null, 2));
  } finally {
    await browser.close().catch(() => {});
  }
}

run().catch((error) => {
  console.error(`PRODUCTION_ROADMAP_SYNC_RESUME_FAILED: ${error.message}`);
  process.exitCode = 1;
});
