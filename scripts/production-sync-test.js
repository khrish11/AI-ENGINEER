/* eslint-disable no-console */
"use strict";

const { chromium } = require("playwright");
const readline = require("node:readline/promises");
const { stdin, stdout } = require("node:process");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const ORIGIN = "https://ai-engineer-os-inky.vercel.app";
const EXPECTED_EMAIL = "mindgamerthelegend@gmail.com";
const LESSON_A = "/curriculum/00-setup-and-tooling/01-dev-environment";
const LESSON_B = "/curriculum/00-setup-and-tooling/02-git-and-collaboration";
const NOTE_TEXT = "PRODUCTION TEST NOTE - Manual sync verification";
const CONFIRMATION = "EXECUTE AUTHORIZED MUTATIONS";
const CHROME_PATH = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PROFILE_ROOT = path.join(
  process.env.LOCALAPPDATA || "",
  "AIEngineerOS-Production-Test",
);
const PROFILE_A = path.join(PROFILE_ROOT, "Device-A");
// Device-B-Restore is intentionally authenticated only after Device A's
// production writes exist. Its first legitimate sign-in merge is therefore a
// true fresh-device restoration without clearing or copying browser storage.
const PROFILE_B = path.join(PROFILE_ROOT, "Device-B-Restore");
const CDP_A = "http://127.0.0.1:9331";
const CDP_B = "http://127.0.0.1:9332";

const result = {
  automaticSync: "BLOCKED",
  manualSync: "INCONCLUSIVE",
  offlineRecovery: "FAIL",
  crossDeviceRestoration: "FAIL",
  serverPersistence: "FAIL",
  accountIsolation: "PARTIAL",
  serviceWorker: "FAIL",
  existingDataPreservation: "FAIL",
  authorizedMutations: 0,
  unexpectedMutations: 0,
  acceptedEntityIds: new Set(),
  authenticatedRoutes: "FAIL",
  roadmapStateRows: 0,
  knownSelectionCount: null,
  consoleErrors: [],
  network5xx: [],
};

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitFor(predicate, message, timeoutMs = 45_000, intervalMs = 400) {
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

async function authStatus(page) {
  return page.evaluate(async () => {
    const response = await fetch("/api/auth/status", { cache: "no-store" });
    return response.json();
  });
}

async function cloudSnapshot(page) {
  return page.evaluate(async () => {
    const response = await fetch("/api/sync/v1", { cache: "no-store" });
    if (!response.ok) throw new Error(`snapshot failed: ${response.status}`);
    return response.json();
  });
}

async function idbRows(page, storeName) {
  return page.evaluate(
    (name) =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open("aiEngineerOsDb");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const database = request.result;
          const transaction = database.transaction(name, "readonly");
          const all = transaction.objectStore(name).getAll();
          all.onerror = () => reject(all.error);
          all.onsuccess = () => resolve(all.result);
        };
      }),
    storeName,
  );
}

async function localLessonByHref(page, href) {
  const rows = await idbRows(page, "lessonProgress");
  return rows.find((row) => row.lessonHref === href) ?? null;
}

async function localLessonById(page, lessonId) {
  const rows = await idbRows(page, "lessonProgress");
  return rows.find((row) => row.lessonId === lessonId) ?? null;
}

async function localNoteForLesson(page, lessonId) {
  const rows = await idbRows(page, "notes");
  return rows.find((row) => row.lessonId === lessonId) ?? null;
}

async function pendingCount(page) {
  return (await idbRows(page, "syncQueue")).length;
}

async function openHydratedLesson(page, href) {
  await page.goto(`${ORIGIN}${href}`, { waitUntil: "domcontentloaded" });
  await page.locator("main [data-progress-hydrated]").first().waitFor({
    state: "visible",
    timeout: 90_000,
  });
  await page.getByTestId("mark-reading-complete").first().waitFor({ state: "visible" });
}

async function lessonIdFromProductionPage(page) {
  await page.getByRole("tab", { name: /Overview/i }).click();
  const identity = page.locator("p").filter({ hasText: "UUID:" }).first();
  await identity.waitFor({ state: "visible", timeout: 30_000 });
  const text = await identity.textContent();
  const match = text?.match(/[0-9a-f]{8}-[0-9a-f-]{27,36}/i);
  assert(match, "production lesson page did not expose its canonical UUID");
  return match[0];
}

function targetState(snapshot, lessonAId, lessonBId) {
  return {
    lessonA: (snapshot.lessons ?? []).some(
      (row) => row.lessonId === lessonAId && row.readingComplete === true,
    ),
    note: (snapshot.notes ?? []).some(
      (row) => row.lessonId === lessonAId && row.content === NOTE_TEXT,
    ),
    lessonB: (snapshot.lessons ?? []).some(
      (row) => row.lessonId === lessonBId && row.readingComplete === true,
    ),
  };
}

function nonTargetFingerprint(snapshot, lessonIds) {
  const firstLessonId = [...lessonIds][0];
  const omitVolatile = (value) => {
    if (Array.isArray(value)) return value.map(omitVolatile);
    if (!value || typeof value !== "object") return value;
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !["cursor", "updatedAt", "lastSyncedAt"].includes(key))
        .map(([key, item]) => [key, omitVolatile(item)]),
    );
  };
  const normalized = {};
  for (const [key, value] of Object.entries(snapshot)) {
    if (!Array.isArray(value)) continue;
    let rows = value;
    if (key === "lessons") rows = rows.filter((row) => !lessonIds.has(row.lessonId));
    if (key === "notes") rows = rows.filter((row) => row.lessonId !== firstLessonId);
    normalized[key] = rows.map(omitVolatile).sort((a, b) =>
      JSON.stringify(a).localeCompare(JSON.stringify(b)),
    );
  }
  return JSON.stringify(normalized);
}

function validateAuthorizedBatch(body, ids) {
  const mutations = Array.isArray(body?.mutations) ? body.mutations : [];
  for (const mutation of mutations) {
    const payload = mutation?.payload ?? {};
    const allowedLesson =
      mutation.entityType === "lesson_progress" &&
      (payload.lessonId === ids.lessonA || payload.lessonId === ids.lessonB) &&
      payload.readingComplete === true;
    const allowedNote =
      mutation.entityType === "note" &&
      payload.lessonId === ids.lessonA &&
      payload.content === NOTE_TEXT;
    if (!allowedLesson && !allowedNote) return false;
  }
  return mutations.length > 0;
}

async function installWriteGuard(scope, state) {
  await scope.route("**/api/sync/v1", async (route) => {
    const request = route.request();
    if (request.method() !== "POST") return route.continue();
    let body;
    try {
      body = request.postDataJSON();
    } catch {
      result.unexpectedMutations += 1;
      return route.abort("blockedbyclient");
    }
    if (!state.ids || !validateAuthorizedBatch(body, state.ids)) {
      result.unexpectedMutations += (body?.mutations ?? []).length || 1;
      return route.abort("blockedbyclient");
    }
    state.attemptedBatches.push(body);
    if (state.holdManual) {
      return route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ error: "acceptance harness manual-sync hold" }),
      });
    }
    return route.continue();
  });
}

async function performAndWaitForAcknowledgedDrain(page, action, label) {
  await action();
  await waitFor(
    () => pendingCount(page).then((count) => count === 0),
    `${label} queue item was not acknowledged and drained`,
    60_000,
  );
}

function assertDedicatedProfile(profilePath) {
  const resolvedRoot = path.resolve(PROFILE_ROOT);
  const resolvedProfile = path.resolve(profilePath);
  const primaryChromeProfile = path.resolve(
    process.env.LOCALAPPDATA || "",
    "Google",
    "Chrome",
    "User Data",
  );
  assert(
    resolvedProfile.startsWith(`${resolvedRoot}${path.sep}`),
    "profile escaped the dedicated test root",
  );
  assert(resolvedProfile !== primaryChromeProfile, "primary Chrome profile is forbidden");
}

function openNormalChromeForAuthentication(device) {
  const profile = device === "A" ? PROFILE_A : PROFILE_B;
  assert(fs.existsSync(CHROME_PATH), `Chrome executable not found at ${CHROME_PATH}`);
  assertDedicatedProfile(profile);
  fs.mkdirSync(profile, { recursive: true });
  const child = spawn(
    CHROME_PATH,
    [`--user-data-dir=${profile}`, `${ORIGIN}/settings`],
    { detached: true, stdio: "ignore", windowsHide: false },
  );
  child.unref();
  console.log(`Opened Device ${device} in normal Chrome without CDP or Playwright.`);
  console.log(`Profile: ${profile}`);
  console.log(`Sign in only as ${EXPECTED_EMAIL}, then close that dedicated Chrome window.`);
}

async function endpointIsLive(endpoint) {
  try {
    const response = await fetch(`${endpoint}/json/version`, { signal: AbortSignal.timeout(800) });
    return response.ok;
  } catch {
    return false;
  }
}

async function launchChromeForCdp(profile, port, initialUrl = `${ORIGIN}/settings`) {
  assertDedicatedProfile(profile);
  assert(fs.existsSync(profile), `dedicated profile does not exist: ${profile}`);
  const endpoint = `http://127.0.0.1:${port}`;
  assert(!(await endpointIsLive(endpoint)), `CDP port ${port} is already in use`);
  const child = spawn(
    CHROME_PATH,
    [
      `--user-data-dir=${profile}`,
      `--remote-debugging-address=127.0.0.1`,
      `--remote-debugging-port=${port}`,
      initialUrl,
    ],
    { detached: true, stdio: "ignore", windowsHide: false },
  );
  child.unref();
  await waitFor(
    () => endpointIsLive(endpoint),
    `Chrome did not expose the supported loopback CDP endpoint for ${profile}. Close all windows using this dedicated profile and retry`,
    30_000,
    300,
  );
  return endpoint;
}

async function inspectReadOnly() {
  const endpoint = await launchChromeForCdp(PROFILE_A, 9331, "about:blank");
  const browser = await chromium.connectOverCDP(endpoint);
  try {
    const context = browser.contexts()[0];
    assert(context, "Chrome CDP did not expose the Device A persistent context");
    let blockedWrites = 0;
    await context.route("**/api/sync/v1", async (route) => {
      if (route.request().method() === "POST") {
        blockedWrites += 1;
        return route.abort("blockedbyclient");
      }
      return route.continue();
    });
    const page = await pageForOrigin(context);
    await page.goto(`${ORIGIN}/settings`, { waitUntil: "domcontentloaded" });
    const auth = await authStatus(page);
    assert(
      auth.authenticated && auth.user?.email === EXPECTED_EMAIL,
      "Device A exact authenticated email mismatch",
    );
    const cloud = await cloudSnapshot(page);
    const lessonRows = await idbRows(page, "lessonProgress");
    const noteRows = await idbRows(page, "notes");
    const roadmapRows = await idbRows(page, "roadmapState");
    const queueRows = await idbRows(page, "syncQueue");
    console.log("PRODUCTION_READ_ONLY_STATE");
    console.log(
      JSON.stringify(
        {
          authenticated: true,
          user: { id: auth.user.id, email: auth.user.email },
          local: {
            lessonProgress: lessonRows.length,
            notes: noteRows.length,
            roadmapState: roadmapRows.length,
            syncQueue: queueRows.length,
          },
          cloud: {
            lessons: (cloud.lessons ?? []).length,
            notes: (cloud.notes ?? []).length,
            roadmaps: (cloud.roadmaps ?? []).length,
          },
          blockedWrites,
        },
        null,
        2,
      ),
    );
  } finally {
    await browser.close().catch(() => {});
  }
}

async function pageForOrigin(context) {
  const existing = context.pages().find((page) => page.url().startsWith(ORIGIN));
  return existing ?? context.newPage();
}

async function main() {
  const endpointA = await launchChromeForCdp(PROFILE_A, 9331);
  const endpointB = await launchChromeForCdp(PROFILE_B, 9332);
  const browserA = await chromium.connectOverCDP(endpointA);
  const browserB = await chromium.connectOverCDP(endpointB);
  const contextA = browserA.contexts()[0];
  const contextB = browserB.contexts()[0];
  assert(contextA && contextB, "Chrome CDP did not expose both persistent contexts");
  const pageA = await pageForOrigin(contextA);
  const pageB = await pageForOrigin(contextB);
  pageA.on("console", (message) => {
    if (message.type() === "error") result.consoleErrors.push(message.text().slice(0, 300));
  });
  pageA.on("response", (response) => {
    if (response.status() >= 500) result.network5xx.push(`${response.status()} ${response.url()}`);
  });
  const guardA = { ids: null, holdManual: false, attemptedBatches: [] };
  const guardB = { ids: null, holdManual: false, attemptedBatches: [] };
  await installWriteGuard(contextA, guardA);
  await installWriteGuard(contextB, guardB);
  const rl = readline.createInterface({ input: stdin, output: stdout });

  try {
    console.log("Attached to two authenticated, dedicated Chrome profiles over loopback CDP.");
    console.log("Playwright did not control either Google authentication flow.");
    await pageA.goto(`${ORIGIN}/settings`, { waitUntil: "domcontentloaded" });
    await pageB.goto(`${ORIGIN}/settings`, { waitUntil: "domcontentloaded" });
    const authA = await authStatus(pageA);
    const authB = await authStatus(pageB);
    assert(authA.authenticated && authA.user?.email === EXPECTED_EMAIL, "Device A exact authenticated email mismatch");
    assert(authB.authenticated && authB.user?.email === EXPECTED_EMAIL, "Device B exact authenticated email mismatch");
    result.accountIsolation = "PASS";
    console.log("Authenticated account: exact authorized test account matched on both devices.");

    for (const route of ["/dashboard", "/curriculum", "/roadmap"]) {
      await pageA.goto(`${ORIGIN}${route}`, { waitUntil: "domcontentloaded" });
      assert(new URL(pageA.url()).pathname === route, `${route} redirected unexpectedly`);
      await pageA.locator("main").first().waitFor({ state: "visible", timeout: 60_000 });
    }
    result.authenticatedRoutes = "PASS";
    const roadmapRows = await idbRows(pageA, "roadmapState");
    result.roadmapStateRows = roadmapRows.length;
    const activeRoadmap = roadmapRows[0]?.state ?? roadmapRows[0] ?? null;
    result.knownSelectionCount = Array.isArray(activeRoadmap?.settings?.knownOccurrenceIds)
      ? activeRoadmap.settings.knownOccurrenceIds.length
      : null;

    await openHydratedLesson(pageA, LESSON_A);
    const lessonARow = await localLessonByHref(pageA, LESSON_A);
    const lessonAId = lessonARow?.lessonId ?? (await lessonIdFromProductionPage(pageA));
    await openHydratedLesson(pageA, LESSON_B);
    const lessonBRow = await localLessonByHref(pageA, LESSON_B);
    const lessonBId = lessonBRow?.lessonId ?? (await lessonIdFromProductionPage(pageA));
    assert(lessonAId && lessonBId, "could not resolve target lesson identities");
    guardA.ids = { lessonA: lessonAId, lessonB: lessonBId };
    guardB.ids = guardA.ids;

    const before = await cloudSnapshot(pageA);
    const beforeTargets = targetState(before, guardA.ids.lessonA, guardA.ids.lessonB);
    const beforeNonTarget = nonTargetFingerprint(
      before,
      new Set([guardA.ids.lessonA, guardA.ids.lessonB]),
    );
    const planned = [
      !beforeTargets.lessonA && "Lesson A reading completion",
      !beforeTargets.note && "one manual-sync test note",
      !beforeTargets.lessonB && "Lesson B reading completion while offline",
    ].filter(Boolean);

    if (planned.length > 0) {
      console.log("\nFail-closed write plan:");
      planned.forEach((item) => console.log(`- ${item}`));
      console.log("No other entity type, lesson, note text, or account can pass the request guard.");
      const answer = await rl.question(`Type ${CONFIRMATION} to continue: `);
      assert(answer.trim() === CONFIRMATION, "write confirmation was not exact; no writes executed");
    } else {
      console.log("All three authorized target states already exist; rerun is verification-only.");
    }

    if (!beforeTargets.lessonA) {
      console.log("Running authorized operation 1: automatic Lesson A sync.");
      await openHydratedLesson(pageA, LESSON_A);
      await performAndWaitForAcknowledgedDrain(
        pageA,
        () => pageA.getByTestId("mark-reading-complete").first().click(),
        "automatic Lesson A sync",
      );
    }
    const afterAuto = await cloudSnapshot(pageA);
    result.automaticSync = targetState(afterAuto, guardA.ids.lessonA, guardA.ids.lessonB).lessonA
      ? "PASS"
      : "FAIL";

    if (!beforeTargets.note) {
      console.log("Running authorized operation 2: held note then manual Sync now.");
      await openHydratedLesson(pageA, LESSON_A);
      guardA.holdManual = true;
      await pageA.getByRole("tab", { name: /Notes/i }).click();
      await pageA.getByTestId("notes-editor").waitFor({ state: "visible", timeout: 30_000 });
      await pageA.getByTestId("notes-editor").fill(NOTE_TEXT);
      await waitFor(async () => {
        const note = await localNoteForLesson(pageA, guardA.ids.lessonA);
        return note?.content === NOTE_TEXT && (await pendingCount(pageA)) > 0;
      }, "manual-sync note did not enter the durable local queue");
      await pageA.goto(`${ORIGIN}/settings`, { waitUntil: "domcontentloaded" });
      await pageA.getByTestId("sync-now").waitFor({ state: "visible", timeout: 60_000 });
      guardA.holdManual = false;
      await performAndWaitForAcknowledgedDrain(
        pageA,
        () => pageA.getByTestId("sync-now").click(),
        "manual note sync",
      );
    }
    const afterManual = await cloudSnapshot(pageA);
    result.manualSync = targetState(afterManual, guardA.ids.lessonA, guardA.ids.lessonB).note
      ? "PASS"
      : "FAIL";

    if (!beforeTargets.lessonB) {
      console.log("Running authorized operation 3: offline Lesson B sync.");
      await openHydratedLesson(pageA, LESSON_B);
      const swReady = await pageA.evaluate(async () => {
        if (!("serviceWorker" in navigator)) return false;
        await navigator.serviceWorker.ready;
        return Boolean(navigator.serviceWorker.controller);
      });
      assert(swReady, "production service worker did not control the lesson page");
      await contextA.setOffline(true);
      await pageA.getByTestId("mark-reading-complete").first().click();
      await waitFor(async () => {
        const row = await localLessonById(pageA, guardA.ids.lessonB);
        return row?.readingComplete === true && (await pendingCount(pageA)) > 0;
      }, "offline mutation was not durable in IndexedDB");
      await pageA.reload({ waitUntil: "domcontentloaded", timeout: 60_000 });
      await pageA.getByRole("button", { name: "Reading complete", exact: true }).first().waitFor({
        state: "visible",
        timeout: 60_000,
      });
      result.serviceWorker = "PASS";
      await contextA.setOffline(false);
      await waitFor(
        () => pendingCount(pageA).then((count) => count === 0),
        "offline mutation was not acknowledged and drained after reconnection",
        60_000,
      );
    } else {
      result.serviceWorker = await pageA.evaluate(async () => {
        if (!("serviceWorker" in navigator)) return "FAIL";
        await navigator.serviceWorker.ready;
        return navigator.serviceWorker.controller ? "PASS" : "FAIL";
      });
    }

    const after = await cloudSnapshot(pageA);
    const afterTargets = targetState(after, guardA.ids.lessonA, guardA.ids.lessonB);
    result.offlineRecovery = afterTargets.lessonB ? "PASS" : "FAIL";
    result.serverPersistence = afterTargets.lessonA && afterTargets.note && afterTargets.lessonB
      ? "PASS"
      : "FAIL";
    result.existingDataPreservation =
      beforeNonTarget ===
      nonTargetFingerprint(after, new Set([guardA.ids.lessonA, guardA.ids.lessonB]))
        ? "PASS"
        : "FAIL";

    console.log("Verifying supported cloud-merge restoration on Device B.");
    await pageB.goto(`${ORIGIN}/settings`, { waitUntil: "domcontentloaded" });
    assert((await pendingCount(pageB)) === 0, "Device B was not clean before restoration");
    await pageB.getByTestId("sync-now").waitFor({ state: "visible", timeout: 60_000 });
    await pageB.getByTestId("sync-now").click();
    await waitFor(async () => {
      const a = await localLessonById(pageB, guardA.ids.lessonA);
      const b = await localLessonById(pageB, guardA.ids.lessonB);
      const note = await localNoteForLesson(pageB, guardA.ids.lessonA);
      return a?.readingComplete && b?.readingComplete && note?.content === NOTE_TEXT;
    }, "Device B did not restore all three authorized records through Sync now", 60_000);
    assert(guardB.attemptedBatches.length === 0, "fresh-device restore attempted an unexpected upload");
    result.crossDeviceRestoration = "PASS";

    result.authorizedMutations = planned.length;
    console.log("\nPRODUCTION_ACCEPTANCE_RESULT");
    console.log(
      JSON.stringify(
        {
          automaticSync: result.automaticSync,
          manualSync: result.manualSync,
          offlineRecovery: result.offlineRecovery,
          crossDeviceRestoration: result.crossDeviceRestoration,
          serverPersistence: result.serverPersistence,
          accountIsolation: result.accountIsolation,
          serviceWorker: result.serviceWorker,
          existingDataPreservation: result.existingDataPreservation,
          authenticatedRoutes: result.authenticatedRoutes,
          roadmapStateRows: result.roadmapStateRows,
          knownSelectionCount: result.knownSelectionCount,
          consoleErrors: result.consoleErrors.length,
          network5xx: result.network5xx.length,
          authorizedMutations: result.authorizedMutations,
          unexpectedMutations: result.unexpectedMutations,
        },
        null,
        2,
      ),
    );
  } finally {
    rl.close();
    await browserA.close().catch(() => {});
    await browserB.close().catch(() => {});
  }
}

const mode = process.argv[2];
if (mode === "--authenticate-device-a") {
  openNormalChromeForAuthentication("A");
} else if (mode === "--authenticate-device-b") {
  openNormalChromeForAuthentication("B");
} else if (mode === "--run") {
  main().catch((error) => {
    console.error(`PRODUCTION_ACCEPTANCE_FAILED: ${error.message}`);
    process.exitCode = 1;
  });
} else if (mode === "--inspect-read-only") {
  inspectReadOnly().catch((error) => {
    console.error(`PRODUCTION_READ_ONLY_INSPECTION_FAILED: ${error.message}`);
    process.exitCode = 1;
  });
} else {
  console.error(
    "Usage: node scripts/production-sync-test.js --authenticate-device-a | --authenticate-device-b | --inspect-read-only | --run",
  );
  process.exitCode = 2;
}
