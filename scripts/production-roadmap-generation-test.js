/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ORIGIN = "https://ai-engineer-os-inky.vercel.app";
const EXPECTED_EMAIL = "mindgamerthelegend@gmail.com";
const EXPECTED_USER_ID = "459e20f0-04c6-4a87-94c3-c5dad46a99a7";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PROFILE = path.join(
  process.env.LOCALAPPDATA || "",
  "AIEngineerOS-Production-Test",
  "Device-A",
);
const CDP_PORT = 9331;
const CDP_ENDPOINT = `http://127.0.0.1:${CDP_PORT}`;

const KNOWN_SKILLS = ["python", "git", "docker", "transformers", "attention"];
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
const KNOWN_REASON = "You already know this — kept out of your plan.";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitFor(predicate, message, timeoutMs = 60_000, intervalMs = 300) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const value = await predicate();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  throw new Error(`${message}${lastError ? `: ${lastError.message}` : ""}`);
}

async function endpointIsLive() {
  try {
    const response = await fetch(`${CDP_ENDPOINT}/json/version`, {
      signal: AbortSignal.timeout(800),
    });
    return response.ok;
  } catch {
    return false;
  }
}

async function launchDedicatedChrome() {
  assert(fs.existsSync(CHROME_PATH), `Chrome not found: ${CHROME_PATH}`);
  assert(fs.existsSync(PROFILE), `Dedicated profile not found: ${PROFILE}`);
  const primaryProfile = path.resolve(
    process.env.LOCALAPPDATA || "",
    "Google",
    "Chrome",
    "User Data",
  );
  assert(path.resolve(PROFILE) !== primaryProfile, "Primary Chrome profile is forbidden");
  assert(!(await endpointIsLive()), `CDP port ${CDP_PORT} is already in use`);
  const child = spawn(
    CHROME_PATH,
    [
      `--user-data-dir=${PROFILE}`,
      "--remote-debugging-address=127.0.0.1",
      `--remote-debugging-port=${CDP_PORT}`,
      "about:blank",
    ],
    { detached: true, stdio: "ignore", windowsHide: true },
  );
  child.unref();
  await waitFor(endpointIsLive, "Dedicated Chrome CDP endpoint did not start", 30_000);
}

async function authStatus(page) {
  return page.evaluate(async () => {
    const response = await fetch("/api/auth/status", { cache: "no-store" });
    if (!response.ok) throw new Error(`auth status ${response.status}`);
    return response.json();
  });
}

async function cloudSnapshot(page) {
  return page.evaluate(async () => {
    const response = await fetch("/api/sync/v1", { cache: "no-store" });
    if (!response.ok) throw new Error(`cloud snapshot ${response.status}`);
    return response.json();
  });
}

async function idbRows(page, storeName) {
  return page.evaluate(
    (name) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open("aiEngineerOsDb");
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const database = open.result;
          const transaction = database.transaction(name, "readonly");
          const all = transaction.objectStore(name).getAll();
          all.onerror = () => reject(all.error);
          all.onsuccess = () => resolve(all.result);
        };
      }),
    storeName,
  );
}

function sorted(values) {
  return [...values].sort((a, b) => String(a).localeCompare(String(b)));
}

function stableStringify(value) {
  const normalize = (item) => {
    if (Array.isArray(item)) return item.map(normalize);
    if (!item || typeof item !== "object") return item;
    return Object.fromEntries(
      Object.keys(item)
        .sort()
        .map((key) => [key, normalize(item[key])]),
    );
  };
  return JSON.stringify(normalize(value));
}

function localLessonFingerprint(rows) {
  return JSON.stringify(
    rows
      .map((row) => ({
        id: row.id,
        lessonId: row.lessonId,
        lessonHref: row.lessonHref ?? null,
        status: row.status,
        readingComplete: row.readingComplete,
        requiredResourcesComplete: row.requiredResourcesComplete,
        practiceComplete: row.practiceComplete,
        projectComplete: row.projectComplete,
        masteryScore: row.masteryScore ?? null,
        needsReview: row.needsReview,
      }))
      .sort((a, b) => String(a.lessonId).localeCompare(String(b.lessonId))),
  );
}

function localNoteFingerprint(rows) {
  return JSON.stringify(
    rows
      .map((row) => ({
        id: row.id,
        lessonId: row.lessonId ?? null,
        resourceId: row.resourceId ?? null,
        projectId: row.projectId ?? null,
        content: row.content,
        contentRevision: row.contentRevision,
      }))
      .sort((a, b) => String(a.id).localeCompare(String(b.id))),
  );
}

function cloudLessonFingerprint(rows) {
  return JSON.stringify(
    rows
      .map((row) => ({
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
      }))
      .sort((a, b) => String(a.lessonId).localeCompare(String(b.lessonId))),
  );
}

function cloudNoteFingerprint(rows) {
  return JSON.stringify(
    rows
      .map((row) => ({
        id: row.id,
        lessonId: row.lessonId ?? null,
        resourceId: row.resourceId ?? null,
        projectId: row.projectId ?? null,
        content: row.content,
        contentRevision: row.contentRevision,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      }))
      .sort((a, b) => String(a.id).localeCompare(String(b.id))),
  );
}

async function setRadio(page, name, value) {
  await page.locator(`input[name="${name}"][value="${value}"]`).check({ force: true });
}

async function setDay(page, label, checked) {
  const dayLabel = page
    .locator("label")
    .filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) })
    .first();
  const input = dayLabel.locator('input[type="checkbox"]');
  assert((await input.count()) === 1, `Could not resolve ${label} study-day checkbox`);
  if ((await input.isChecked()) !== checked) {
    await input.setChecked(checked, { force: true });
  }
}

async function selectKnownSkill(page, label) {
  const skillLabel = page
    .locator("label")
    .filter({ hasText: new RegExp(`^\\s*${label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*$`) })
    .first();
  const input = skillLabel.locator('input[type="checkbox"]');
  assert((await input.count()) === 1, `Could not resolve known-skill checkbox: ${label}`);
  await input.check({ force: true });
}

async function continueTo(page, stepNumber, title) {
  const target = `Step ${stepNumber} of 7 — ${title}`;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    try {
      await page.getByText(target, { exact: true }).waitFor({ timeout: 10_000 });
      return;
    } catch (error) {
      if (attempt === 1) throw error;
      await page.waitForTimeout(750);
    }
  }
}

async function run() {
  await launchDedicatedChrome();
  const browser = await chromium.connectOverCDP(CDP_ENDPOINT);
  const network = {
    holdRoadmapWrites: true,
    blockedAttempts: [],
    acceptedRequests: [],
    unexpectedMutations: 0,
  };
  const consoleErrors = [];
  const network5xx = [];
  let generationClicks = 0;

  try {
    const context = browser.contexts()[0];
    assert(context, "Dedicated Chrome did not expose its persistent context");

    await context.addInitScript(() => {
      window.__roadmapAcceptance = { roadmapPuts: 0 };
      const originalPut = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function patchedPut(...args) {
        if (this.name === "roadmapState") window.__roadmapAcceptance.roadmapPuts += 1;
        return originalPut.apply(this, args);
      };
      const originalAdd = IDBObjectStore.prototype.add;
      IDBObjectStore.prototype.add = function patchedAdd(...args) {
        if (this.name === "roadmapState") window.__roadmapAcceptance.roadmapPuts += 1;
        return originalAdd.apply(this, args);
      };
    });

    await context.route("**/api/sync/v1", async (route) => {
      const request = route.request();
      if (request.method() !== "POST") return route.continue();
      let body;
      try {
        body = request.postDataJSON();
      } catch {
        network.unexpectedMutations += 1;
        return route.abort("blockedbyclient");
      }
      const mutations = Array.isArray(body?.mutations) ? body.mutations : [];
      const unexpected = mutations.filter((mutation) => mutation.entityType !== "roadmap_state");
      if (unexpected.length > 0) {
        network.unexpectedMutations += unexpected.length;
        return route.abort("blockedbyclient");
      }
      if (network.holdRoadmapWrites) {
        network.blockedAttempts.push(body);
        return route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ error: "roadmap acceptance synchronization hold" }),
        });
      }
      const response = await route.fetch();
      const responseBody = await response.body();
      let json = null;
      try {
        json = JSON.parse(responseBody.toString("utf8"));
      } catch {}
      network.acceptedRequests.push({
        body,
        status: response.status(),
        response: json,
      });
      return route.fulfill({ response, body: responseBody });
    });

    const page = context.pages()[0] ?? (await context.newPage());
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text().slice(0, 500));
    });
    page.on("response", (response) => {
      if (response.status() >= 500 && !response.url().endsWith("/api/sync/v1")) {
        network5xx.push(`${response.status()} ${response.url()}`);
      }
    });

    await page.goto(`${ORIGIN}/settings`, { waitUntil: "domcontentloaded" });
    const auth = await authStatus(page);
    assert(auth.authenticated, "Test account is not authenticated");
    assert(auth.user?.email === EXPECTED_EMAIL, `Unexpected authenticated email: ${auth.user?.email}`);
    assert(auth.user?.id === EXPECTED_USER_ID, `Unexpected authenticated user ID: ${auth.user?.id}`);

    const beforeLocalLessons = await idbRows(page, "lessonProgress");
    const beforeLocalNotes = await idbRows(page, "notes");
    const beforeLocalRoadmap = await idbRows(page, "roadmapState");
    const beforeQueue = await idbRows(page, "syncQueue");
    const beforeCloud = await cloudSnapshot(page);

    assert(beforeLocalLessons.length === 2, `Expected 2 local lesson rows, found ${beforeLocalLessons.length}`);
    assert(beforeLocalNotes.length === 1, `Expected 1 local note, found ${beforeLocalNotes.length}`);
    assert(beforeLocalRoadmap.length === 0, "Unexpected local roadmap exists; refusing to generate");
    assert(beforeQueue.length === 0, "Unexpected pending sync queue exists; refusing to generate");
    assert((beforeCloud.lessons ?? []).length === 2, "Expected 2 cloud lesson rows");
    assert((beforeCloud.notes ?? []).length === 1, "Expected 1 cloud note");
    assert(beforeCloud.roadmapState === null, "Unexpected cloud roadmap exists; refusing to generate");

    const fingerprints = {
      localLessons: localLessonFingerprint(beforeLocalLessons),
      localNotes: localNoteFingerprint(beforeLocalNotes),
      cloudLessons: cloudLessonFingerprint(beforeCloud.lessons ?? []),
      cloudNotes: cloudNoteFingerprint(beforeCloud.notes ?? []),
    };

    await page.goto(`${ORIGIN}/onboarding`, { waitUntil: "domcontentloaded" });
    await page.getByText("Step 1 of 7 — Background", { exact: true }).waitFor();
    // The App Router can paint server HTML before client event handlers attach.
    // Wait once before the first controlled input; later steps are client state transitions.
    await page.waitForTimeout(1_500);

    await setRadio(page, "background", "other");
    await continueTo(page, 2, "Programming");

    for (const skill of ["python", "javascript", "git", "linux", "sql", "docker"]) {
      await setRadio(page, `programming-${skill}`, "none");
    }
    await continueTo(page, 3, "Mathematics");

    for (const skill of ["linear-algebra", "calculus", "probability", "statistics"]) {
      await setRadio(page, `math-${skill}`, "weak");
    }
    await continueTo(page, 4, "AI & Machine Learning");

    for (const skill of [
      "classical-ml",
      "neural-networks",
      "pytorch",
      "transformers",
      "llm-applications",
      "rag",
      "agents",
      "deployment",
    ]) {
      await setRadio(page, `ai-${skill}`, "none");
    }
    await continueTo(page, 5, "Goal");

    await setRadio(page, "track", "general-ai");
    await continueTo(page, 6, "Schedule");

    await page.getByLabel("Hours per week", { exact: true }).fill("10");
    await page.getByLabel("Start date", { exact: true }).fill("2026-11-02");
    await page.getByLabel("Target completion date", { exact: false }).fill("");
    for (const label of ["Sun", "Tue", "Thu", "Sat"]) await setDay(page, label, false);
    for (const label of ["Mon", "Wed", "Fri"]) await setDay(page, label, true);
    await setRadio(page, "buffer-preference", "none");
    const optional = page.locator("label", { hasText: "Include optional topics in my plan" }).locator('input[type="checkbox"]');
    if (await optional.isChecked()) await optional.uncheck({ force: true });
    await continueTo(page, 7, "Experience");

    await selectKnownSkill(page, "Python");
    await selectKnownSkill(page, "Git");
    await selectKnownSkill(page, "Docker & Containers");
    await selectKnownSkill(page, "Transformer Architecture");
    await selectKnownSkill(page, "Attention");
    await page.getByText("5 known topics", { exact: false }).waitFor();

    generationClicks += 1;
    assert(generationClicks === 1, "Roadmap generation would be invoked more than once");
    await page.getByTestId("generate-roadmap").click();
    await page.waitForURL((url) => url.pathname === "/roadmap", { timeout: 120_000 });
    await page.getByText("General AI Engineer", { exact: true }).first().waitFor({ timeout: 120_000 });

    const roadmapRows = await idbRows(page, "roadmapState");
    const queueRows = await idbRows(page, "syncQueue");
    assert(roadmapRows.length === 1, `Expected one local roadmap row, found ${roadmapRows.length}`);
    assert(queueRows.length === 1, `Expected one coalesced queue row, found ${queueRows.length}`);
    assert(queueRows[0].entityType === "roadmap_state", "Coalesced queue row is not roadmap_state");
    const instrumented = await page.evaluate(() => window.__roadmapAcceptance);
    assert(instrumented?.roadmapPuts === 3, `Expected 3 roadmap-state saves, observed ${instrumented?.roadmapPuts}`);

    const state = roadmapRows[0].state;
    assert(state.profile?.goalTrackId === "general-ai", "Persisted profile track mismatch");
    assert(
      JSON.stringify(sorted(state.profile?.knownTopicSkillIds ?? [])) === JSON.stringify(sorted(KNOWN_SKILLS)),
      "Persisted canonical known skills mismatch",
    );
    assert(state.settings?.trackId === "general-ai", "Persisted settings track mismatch");
    assert(state.settings?.availableHoursPerWeek === 10, "Persisted weekly hours mismatch");
    assert(state.settings?.startDate === "2026-11-02", "Persisted start date mismatch");
    assert(state.settings?.targetDate === null, "Persisted target date mismatch");
    assert(JSON.stringify(state.settings?.studyDays) === JSON.stringify([1, 3, 5]), "Persisted study days mismatch");
    assert(state.settings?.bufferPreference === "none", "Persisted buffer preference mismatch");
    assert(state.settings?.includeOptionalTopics === false, "Optional topics unexpectedly enabled");
    assert(state.placement?.recommendedStartPhaseSlug === "01-math-foundations", "Placement phase mismatch");
    assert(state.placement?.estimatedMinutesSaved === 600, "Placement saved-minutes mismatch");
    assert(
      JSON.stringify(sorted(state.placement?.skimOccurrenceIds ?? [])) ===
        JSON.stringify(sorted(EXPECTED_EXCLUSIONS)),
      "Placement exclusion IDs mismatch",
    );

    const items = state.plan.weeks.flatMap((week) => week.items);
    const scheduledIds = new Set(items.map((item) => item.occurrenceId));
    const skipped = new Map(state.plan.skipped.map((entry) => [entry.occurrenceId, entry]));
    for (const occurrenceId of EXPECTED_EXCLUSIONS) {
      assert(!scheduledIds.has(occurrenceId), `Known occurrence was scheduled: ${occurrenceId}`);
      assert(skipped.get(occurrenceId)?.reason === KNOWN_REASON, `Missing known-topic reason: ${occurrenceId}`);
    }
    for (const occurrenceId of EXPECTED_REMAINING) {
      assert(scheduledIds.has(occurrenceId), `Unknown/unrelated occurrence was excluded: ${occurrenceId}`);
    }

    const grouped = new Map();
    for (const item of items) {
      const list = grouped.get(item.occurrenceId) ?? [];
      list.push(item);
      grouped.set(item.occurrenceId, list);
    }
    const malformedMultipart = [];
    for (const [occurrenceId, parts] of grouped) {
      const partNumbers = new Set(parts.map((item) => item.part));
      if (partNumbers.size !== parts.length || parts.some((item) => item.totalParts !== parts.length)) {
        malformedMultipart.push(occurrenceId);
      }
    }
    assert(malformedMultipart.length === 0, `Malformed duplicate schedule items: ${malformedMultipart.join(", ")}`);
    assert(grouped.size === state.plan.summary.totalOccurrences, "Logical occurrence count does not match summary");

    const firstPosition = new Map();
    items.forEach((item, index) => {
      if (!firstPosition.has(item.occurrenceId)) firstPosition.set(item.occurrenceId, index);
    });
    const dependencyViolations = [];
    for (const [occurrenceId, parts] of grouped) {
      for (const prerequisite of parts[0].prerequisites ?? []) {
        if (
          scheduledIds.has(prerequisite) &&
          firstPosition.get(prerequisite) >= firstPosition.get(occurrenceId)
        ) {
          dependencyViolations.push(`${prerequisite} !< ${occurrenceId}`);
        }
      }
    }
    assert(dependencyViolations.length === 0, `Dependency ordering violations: ${dependencyViolations.join(", ")}`);
    assert(items.every((item) => item.importance !== "skip"), "Plan contains track-skipped filler content");
    assert(state.plan.summary.totalMinutes === 63015, `Unexpected workload: ${state.plan.summary.totalMinutes}`);
    assert(state.plan.summary.totalOccurrences === 431, "Unexpected logical occurrence count");
    assert(state.plan.weeks.length === 106, "Unexpected generated week count");
    assert(state.history.at(-1)?.action === "generate", "Generation history entry missing");
    assert(state.history.at(-1)?.summary.includes("10 topics skipped"), "Generation history lacks exclusion count");

    const cloudWhileHeld = await cloudSnapshot(page);
    assert(cloudWhileHeld.roadmapState === null, "Server roadmap changed before synchronization release");

    await page.goto(`${ORIGIN}/settings`, { waitUntil: "domcontentloaded" });
    const syncButton = page.getByTestId("sync-now");
    await syncButton.waitFor({ state: "visible", timeout: 60_000 });
    network.holdRoadmapWrites = false;
    await syncButton.click();

    await waitFor(async () => {
      const pending = await idbRows(page, "syncQueue");
      return network.acceptedRequests.length === 1 && pending.length === 0;
    }, "Roadmap mutation was not accepted and acknowledged", 90_000);

    assert(network.acceptedRequests.length === 1, "Expected exactly one accepted sync request");
    const acceptedRequest = network.acceptedRequests[0];
    const acceptedMutations = acceptedRequest.body.mutations ?? [];
    assert(acceptedRequest.status === 200, `Sync POST returned ${acceptedRequest.status}`);
    assert(acceptedMutations.length === 1, `Expected one mutation, sent ${acceptedMutations.length}`);
    assert(acceptedMutations[0].entityType === "roadmap_state", "Accepted mutation type mismatch");
    assert((acceptedRequest.response?.accepted ?? []).length === 1, "Server did not accept one roadmap mutation");
    assert((acceptedRequest.response?.rejected ?? []).length === 0, "Server rejected roadmap mutation");
    assert((acceptedRequest.response?.conflicts ?? []).length === 0, "Server reported roadmap conflict");
    assert(network.unexpectedMutations === 0, "Unexpected production entity mutations were attempted");

    const afterCloud = await cloudSnapshot(page);
    assert(afterCloud.roadmapState?.state, "Server roadmap state is missing after acknowledgement");
    assert(
      stableStringify(afterCloud.roadmapState.state) === stableStringify(state),
      "Server roadmap state does not match the local persisted state",
    );

    const afterLocalLessons = await idbRows(page, "lessonProgress");
    const afterLocalNotes = await idbRows(page, "notes");
    assert(localLessonFingerprint(afterLocalLessons) === fingerprints.localLessons, "Local lesson progress changed");
    assert(localNoteFingerprint(afterLocalNotes) === fingerprints.localNotes, "Local note changed");
    assert(cloudLessonFingerprint(afterCloud.lessons ?? []) === fingerprints.cloudLessons, "Cloud lesson progress changed");
    assert(cloudNoteFingerprint(afterCloud.notes ?? []) === fingerprints.cloudNotes, "Cloud note changed");

    await page.goto(`${ORIGIN}/roadmap`, { waitUntil: "domcontentloaded" });
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.getByText("General AI Engineer", { exact: true }).first().waitFor({ timeout: 90_000 });
    const refreshedRows = await idbRows(page, "roadmapState");
    assert(refreshedRows.length === 1, "Roadmap did not persist after refresh");
    assert(
      JSON.stringify(sorted(refreshedRows[0].state.profile.knownTopicSkillIds)) ===
        JSON.stringify(sorted(KNOWN_SKILLS)),
      "Known skills did not persist after refresh",
    );
    assert((await idbRows(page, "syncQueue")).length === 0, "Queue was not acknowledged after refresh");

    console.log("PRODUCTION_ROADMAP_GENERATION_RESULT");
    console.log(
      JSON.stringify(
        {
          authenticatedAccount: auth.user.email,
          authenticatedUserId: auth.user.id,
          initialRoadmap: { local: 0, cloud: 0 },
          baselineProgress: { lessons: 2, notes: 1 },
          trackId: state.settings.trackId,
          knownSkills: state.profile.knownTopicSkillIds,
          placement: {
            startPhase: state.placement.recommendedStartPhaseSlug,
            reviewSkillIds: state.placement.reviewSkillIds,
            excludedOccurrences: state.placement.skimOccurrenceIds,
            estimatedMinutesSaved: state.placement.estimatedMinutesSaved,
          },
          plan: {
            totalMinutes: state.plan.summary.totalMinutes,
            totalOccurrences: state.plan.summary.totalOccurrences,
            weeks: state.plan.weeks.length,
            malformedMultipart: malformedMultipart.length,
            dependencyViolations: dependencyViolations.length,
            remainingRequiredChecks: Object.fromEntries(
              EXPECTED_REMAINING.map((id) => [id, scheduledIds.has(id)]),
            ),
          },
          persistence: {
            localRoadmapRows: refreshedRows.length,
            localRoadmapSaves: instrumented.roadmapPuts,
            coalescedQueueRowsBeforeSync: queueRows.length,
            queueRowsAfterSync: 0,
            serverRoadmapPresent: true,
          },
          synchronization: {
            heldAttempts: network.blockedAttempts.length,
            acceptedPostRequests: network.acceptedRequests.length,
            acceptedRoadmapMutations: acceptedRequest.response.accepted.length,
            rejected: acceptedRequest.response.rejected.length,
            conflicts: acceptedRequest.response.conflicts.length,
          },
          preservation: {
            localLessonsUnchanged: true,
            cloudLessonsUnchanged: true,
            localNoteUnchanged: true,
            cloudNoteUnchanged: true,
          },
          generationClicks,
          unexpectedProductionMutations: network.unexpectedMutations,
          consoleErrors: consoleErrors.length,
          network5xx: network5xx.length,
        },
        null,
        2,
      ),
    );
  } finally {
    await browser.close().catch(() => {});
  }
}

if (process.argv.includes("--existing-roadmap")) {
  const { run: runExistingRoadmapRegeneration } = require("./production-roadmap-regeneration-test");
  runExistingRoadmapRegeneration().catch((error) => {
    console.error(`PRODUCTION_ROADMAP_REGENERATION_FAILED: ${error.message}`);
    process.exitCode = 1;
  });
} else {
  run().catch((error) => {
    console.error(`PRODUCTION_ROADMAP_GENERATION_FAILED: ${error.message}`);
    process.exitCode = 1;
  });
}
