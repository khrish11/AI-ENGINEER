/* eslint-disable @typescript-eslint/no-require-imports */
"use strict";

const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const {
  ADD_BACK_ID,
  APPROVAL_PHRASE,
  BASELINE_STATE_HASH,
  EXPECTED_EMAIL,
  EXPECTED_USER_ID,
  FinalMutationGate,
  hash,
  invariant,
  stableStringify,
  validateAccount,
  validateCoreOnlyState,
  validateFinalState,
  validatePreservation,
  validateProductionBaseline,
} = require("./lib/production-roadmap-regeneration-safety");

const ORIGIN = "https://ai-engineer-os-inky.vercel.app";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PROFILE_ROOT = path.join(process.env.LOCALAPPDATA || "", "AIEngineerOS-Production-Test");
const DEVICE_A = { name: "A", profile: path.join(PROFILE_ROOT, "Device-A"), port: 9331 };
const DEVICE_B = { name: "B", profile: path.join(PROFILE_ROOT, "Device-B-Restore"), port: 9332 };
const EXECUTE = process.argv.includes("--execute");
const OBSERVE_PREVIEW = process.argv.includes("--observe-preview");
const CONFIRMED_ACCOUNT = process.argv.find((arg) => arg.startsWith("--confirm-account="))?.split("=")[1];
const CONFIRMED_BASELINE = process.argv.find((arg) => arg.startsWith("--confirm-baseline="))?.split("=")[1];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitFor(predicate, message, timeoutMs = 90_000, intervalMs = 250) {
  const deadline = Date.now() + timeoutMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const result = await predicate();
      if (result) return result;
    } catch (error) {
      lastError = error;
    }
    await sleep(intervalMs);
  }
  throw new Error(`${message}${lastError ? `: ${lastError.message}` : ""}`);
}

async function endpointIsLive(port) {
  try {
    return (await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(700) })).ok;
  } catch {
    return false;
  }
}

async function launchDevice(device) {
  invariant(fs.existsSync(CHROME), `Chrome not found: ${CHROME}`);
  invariant(fs.existsSync(device.profile), `Device ${device.name} profile not found`);
  const primary = path.resolve(process.env.LOCALAPPDATA || "", "Google", "Chrome", "User Data");
  invariant(path.resolve(device.profile) !== primary, "Primary Chrome profile is forbidden");
  invariant(!(await endpointIsLive(device.port)), `Device ${device.name} CDP port is already in use`);
  const child = spawn(CHROME, [
    `--user-data-dir=${device.profile}`,
    "--remote-debugging-address=127.0.0.1",
    `--remote-debugging-port=${device.port}`,
    "about:blank",
  ], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
  await waitFor(() => endpointIsLive(device.port), `Device ${device.name} Chrome did not start`, 30_000);
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${device.port}`);
  return { browser, child };
}

async function closeDevice(handle) {
  if (handle?.browser) await handle.browser.close().catch(() => {});
  if (handle?.child) {
    try { process.kill(handle.child.pid); } catch {}
  }
}

async function readDeviceData(page) {
  return page.evaluate(async () => {
    const getAll = (storeName) => new Promise((resolve, reject) => {
      const open = indexedDB.open("aiEngineerOsDb");
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const database = open.result;
        if (!database.objectStoreNames.contains(storeName)) {
          resolve([]);
          return;
        }
        const request = database.transaction(storeName, "readonly").objectStore(storeName).getAll();
        request.onerror = () => reject(request.error);
        request.onsuccess = () => resolve(request.result);
      };
    });
    const [auth, cloudResponse, queue, roadmap, lessons, notes] = await Promise.all([
      fetch("/api/auth/status", { cache: "no-store" }).then((response) => response.json()),
      fetch("/api/sync/v1", { cache: "no-store" }),
      getAll("syncQueue"),
      getAll("roadmapState"),
      getAll("lessonProgress"),
      getAll("notes"),
    ]);
    return {
      auth,
      cloudStatus: cloudResponse.status,
      cloud: cloudResponse.ok ? await cloudResponse.json() : null,
      queue,
      roadmap,
      lessons,
      notes,
    };
  });
}

async function inspectDeviceStatic(device) {
  const handle = await launchDevice(device);
  const blocked = [];
  try {
    const context = handle.browser.contexts()[0];
    await context.route(`${ORIGIN}/**`, async (route) => {
      if (!["GET", "HEAD"].includes(route.request().method())) {
        blocked.push(`${route.request().method()} ${route.request().url()}`);
        return route.abort("blockedbyclient");
      }
      return route.continue();
    });
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(`${ORIGIN}/sw.js`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    const data = await readDeviceData(page);
    invariant(blocked.length === 0, `Device ${device.name} attempted a write during static preflight`);
    invariant(data.cloudStatus === 200, `Device ${device.name} cloud snapshot returned ${data.cloudStatus}`);
    return { name: device.name, ...data };
  } finally {
    await closeDevice(handle);
  }
}

async function setRadio(page, name, value) {
  await page.locator(`input[name="${name}"][value="${value}"]`).check({ force: true });
}

async function setDay(page, label, checked) {
  const input = page.locator("label").filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) }).first().locator('input[type="checkbox"]');
  invariant((await input.count()) === 1, `Could not resolve ${label} study day`);
  if ((await input.isChecked()) !== checked) await input.setChecked(checked, { force: true });
}

async function selectKnownSkill(page, label) {
  const escaped = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const input = page.locator("label").filter({ hasText: new RegExp(`^\\s*${escaped}\\s*$`) }).first().locator('input[type="checkbox"]');
  invariant((await input.count()) === 1, `Could not resolve known skill: ${label}`);
  await input.check({ force: true });
}

async function clickContinue(page) {
  const button = page.getByRole("button", { name: "Continue", exact: true });
  await button.waitFor({ state: "visible", timeout: 15_000 });
  await button.click();
}

async function readStore(page, storeName) {
  return page.evaluate((name) => new Promise((resolve, reject) => {
    const open = indexedDB.open("aiEngineerOsDb");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const request = open.result.transaction(name, "readonly").objectStore(name).getAll();
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    };
  }), storeName);
}

async function configureOnboarding(page) {
  await page.goto(`${ORIGIN}/onboarding`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  await page.getByText(/Step 1 .* Background/).waitFor({ timeout: 30_000 });
  await sleep(1_500);
  await setRadio(page, "background", "other");
  await clickContinue(page);
  for (const skill of ["python", "javascript", "git", "linux", "sql", "docker"]) await setRadio(page, `programming-${skill}`, "none");
  await clickContinue(page);
  for (const skill of ["linear-algebra", "calculus", "probability", "statistics"]) await setRadio(page, `math-${skill}`, "weak");
  await clickContinue(page);
  for (const skill of ["classical-ml", "neural-networks", "pytorch", "transformers", "llm-applications", "rag", "agents", "deployment"]) await setRadio(page, `ai-${skill}`, "none");
  await clickContinue(page);
  await setRadio(page, "track", "general-ai");
  await clickContinue(page);
  await page.getByLabel("Hours per week", { exact: true }).fill("10");
  await page.getByLabel("Start date", { exact: true }).fill("2026-11-02");
  await page.getByLabel("Target completion date", { exact: false }).fill("");
  for (const label of ["Sun", "Tue", "Thu", "Sat"]) await setDay(page, label, false);
  for (const label of ["Mon", "Wed", "Fri"]) await setDay(page, label, true);
  await setRadio(page, "buffer-preference", "none");
  const optional = page.locator("label", { hasText: "Include optional topics in my plan" }).locator('input[type="checkbox"]');
  if (await optional.isChecked()) await optional.uncheck({ force: true });
  await clickContinue(page);
  for (const label of ["Python", "Git", "Docker & Containers", "Transformer Architecture", "Attention"]) await selectKnownSkill(page, label);
  await page.getByText("5 known topics", { exact: false }).waitFor();
  await clickContinue(page);
  await page.getByTestId("capstone-selection-step").waitFor({ state: "visible", timeout: 30_000 });
  const text = async (testId) => (await page.getByTestId(testId).textContent())?.trim() ?? "";
  return {
    coreCount: await text("preview-core-count"),
    optionalCount: await text("preview-optional-count"),
    selectionCounts: await text("preview-selection-counts"),
    scheduledCapstones: await text("preview-scheduled-capstones"),
    prerequisiteDelta: await text("preview-prerequisite-delta"),
    totalWorkload: await text("preview-total-workload"),
    weeks: await text("preview-weeks"),
  };
}

function validateExpectedPreview(preview) {
  invariant(preview.coreCount === "4", `Core capstone preview mismatch: ${preview.coreCount}`);
  invariant(preview.optionalCount === "0 of 81", `Optional capstone preview mismatch: ${preview.optionalCount}`);
  invariant(preview.selectionCounts === "0 standalone · 0 tracks", `Core-only selection preview mismatch: ${preview.selectionCounts}`);
  invariant(preview.scheduledCapstones === "4 · 120h", `Scheduled core capstone preview mismatch: ${preview.scheduledCapstones}`);
  invariant(preview.prerequisiteDelta === "0 · 0h", `Prerequisite preview mismatch: ${preview.prerequisiteDelta}`);
  invariant(preview.totalWorkload === "350 lessons · 543h 15m", `Core-only workload preview mismatch: ${preview.totalWorkload}`);
  invariant(preview.weeks === "55 weeks at 10h/week", `Core-only duration preview mismatch: ${preview.weeks}`);
}

async function observePreview(preflight, baseline) {
  const handle = await launchDevice(DEVICE_A);
  const blockedRequests = [];
  try {
    const context = handle.browser.contexts()[0];
    await context.addInitScript(() => {
      window.__previewObservationAudit = { blockedLocalWrites: [] };
      for (const method of ["put", "add", "delete", "clear"]) {
        const original = IDBObjectStore.prototype[method];
        IDBObjectStore.prototype[method] = function guardedMutation(...args) {
          if (this.name === "roadmapState" || this.name === "syncQueue") {
            window.__previewObservationAudit.blockedLocalWrites.push(`${this.name}.${method}`);
            throw new DOMException("Read-only preview observation blocked a local write", "ReadOnlyError");
          }
          return original.apply(this, args);
        };
      }
    });
    await context.route(`${ORIGIN}/**`, async (route) => {
      if (!["GET", "HEAD"].includes(route.request().method())) {
        blockedRequests.push(`${route.request().method()} ${route.request().url()}`);
        return route.abort("blockedbyclient");
      }
      return route.continue();
    });

    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(`${ORIGIN}/sw.js`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    const before = await readDeviceData(page);
    validateAccount(before.auth, "Device A preview observation");
    invariant(before.queue.length === 0, "Device A queue changed before preview observation");
    invariant(hash(before.roadmap[0]?.state) === BASELINE_STATE_HASH, "Device A baseline changed before preview observation");

    const preview = await configureOnboarding(page);
    const after = await readDeviceData(page);
    const audit = await page.evaluate(() => window.__previewObservationAudit);
    validateAccount(after.auth, "Device A post-preview observation");
    invariant(hash(after.roadmap[0]?.state) === BASELINE_STATE_HASH, "Preview observation changed the V1 roadmap");
    invariant(stableStringify(after.roadmap) === stableStringify(before.roadmap), "Preview observation changed the local roadmap row");
    invariant(after.queue.length === 0, "Preview observation created a sync mutation");
    validatePreservation(baseline, {
      localLessons: after.lessons,
      localNotes: after.notes,
      cloudLessons: after.cloud.lessons,
      cloudNotes: after.cloud.notes,
    });
    invariant(stableStringify(after.cloud.roadmapState.state) === stableStringify(preflight.deviceA.cloud.roadmapState.state), "Preview observation changed the server roadmap");
    invariant(audit.blockedLocalWrites.length === 0, `Preview attempted local writes: ${audit.blockedLocalWrites.join(", ")}`);
    invariant(blockedRequests.length === 0, `Preview attempted write requests: ${blockedRequests.join(", ")}`);
    return { preview, audit, blockedRequests, after };
  } finally {
    await closeDevice(handle);
  }
}

async function executeRegeneration(preflight, baseline) {
  invariant(process.env.AI_ENGINEER_OS_REGENERATION_APPROVAL === APPROVAL_PHRASE, "Execution approval environment value is missing or incorrect");
  invariant(CONFIRMED_ACCOUNT === EXPECTED_EMAIL, "Confirmed account argument mismatch");
  invariant(CONFIRMED_BASELINE === BASELINE_STATE_HASH, "Confirmed baseline argument mismatch");

  const handle = await launchDevice(DEVICE_A);
  const gate = new FinalMutationGate();
  const network = { fatal: null, held: 0, forwarded: 0, response: null };
  let localChanged = false;
  let serverAccepted = false;
  try {
    const context = handle.browser.contexts()[0];
    await context.addInitScript(() => {
      window.__regenerationAudit = { roadmapPuts: 0, mutationsByStore: {} };
      for (const method of ["put", "add", "delete"]) {
        const original = IDBObjectStore.prototype[method];
        IDBObjectStore.prototype[method] = function auditedMutation(...args) {
          const audit = window.__regenerationAudit;
          audit.mutationsByStore[this.name] = (audit.mutationsByStore[this.name] ?? 0) + 1;
          if (this.name === "roadmapState" && (method === "put" || method === "add")) audit.roadmapPuts += 1;
          return original.apply(this, args);
        };
      }
    });
    await context.route(`${ORIGIN}/**`, async (route) => {
      const request = route.request();
      if (request.method() !== "POST") return route.continue();
      if (!request.url().endsWith("/api/sync/v1")) {
        network.fatal = `Unexpected production POST: ${request.url()}`;
        return route.abort("blockedbyclient");
      }
      let body;
      try { body = request.postDataJSON(); } catch (error) {
        network.fatal = `Unparseable sync POST: ${error.message}`;
        return route.abort("blockedbyclient");
      }
      let decision;
      try { decision = gate.inspect(body); } catch (error) {
        network.fatal = error.message;
        return route.abort("blockedbyclient");
      }
      if (decision.action === "hold") {
        network.held += 1;
        return route.fulfill({ status: 503, contentType: "application/json", body: JSON.stringify({ error: "final roadmap synchronization hold" }) });
      }
      network.forwarded += 1;
      const response = await route.fetch();
      const buffer = await response.body();
      let json = null;
      try { json = JSON.parse(buffer.toString("utf8")); } catch {}
      try {
        gate.verifyResponse(response.status(), json, preflight.deviceA.roadmap[0].id);
        serverAccepted = true;
        network.response = json;
        return route.fulfill({ response, body: buffer });
      } catch (error) {
        network.fatal = error.message;
        return route.abort("blockedbyclient");
      }
    });

    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(`${ORIGIN}/sw.js`, { waitUntil: "domcontentloaded" });
    const current = await readDeviceData(page);
    validateAccount(current.auth, "Device A execution");
    invariant(current.queue.length === 0, "Device A queue changed after preflight");
    invariant(hash(current.roadmap[0]?.state) === BASELINE_STATE_HASH, "Device A baseline changed after preflight");
    const preview = await configureOnboarding(page);
    validateExpectedPreview(preview);
    invariant(!network.fatal, network.fatal || "Network guard failed");

    await page.getByTestId("generate-roadmap").click();
    localChanged = true;
    await page.waitForURL((url) => url.pathname === "/roadmap", { timeout: 120_000 });
    const coreRows = await readStore(page, "roadmapState");
    const coreQueue = await readStore(page, "syncQueue");
    invariant(coreRows.length === 1, "Core-only generation did not preserve one roadmap row");
    validateCoreOnlyState(coreRows[0].state);
    invariant(coreQueue.length === 1 && coreQueue[0].entityType === "roadmap_state", "Core-only writes did not coalesce");
    invariant(hash((await readDeviceData(page)).cloud.roadmapState.state) === BASELINE_STATE_HASH, "An intermediate roadmap reached the server");
    validatePreservation(baseline, { localLessons: await readStore(page, "lessonProgress"), localNotes: await readStore(page, "notes") });

    const panel = page.getByTestId("known-topics-panel");
    await panel.locator("summary").click();
    const addBack = page.getByRole("button", { name: "Add back Why Transformers — The Problems with RNNs", exact: true });
    await addBack.waitFor({ state: "visible", timeout: 30_000 });
    await addBack.click();

    const finalRows = await waitFor(async () => {
      const rows = await readStore(page, "roadmapState");
      try { validateFinalState(rows[0]?.state); return rows; } catch { return null; }
    }, "Final 351-occurrence roadmap was not produced", 120_000);
    const finalState = finalRows[0].state;
    const finalQueue = await readStore(page, "syncQueue");
    const audit = await page.evaluate(() => window.__regenerationAudit);
    invariant(!network.fatal, network.fatal || "Network guard failed");
    validatePreservation(baseline, { localLessons: await readStore(page, "lessonProgress"), localNotes: await readStore(page, "notes") });
    gate.arm({ finalState, queueRows: finalQueue, expectedEntityId: preflight.deviceA.roadmap[0].id, localRoadmapPuts: audit.roadmapPuts });

    await page.goto(`${ORIGIN}/settings`, { waitUntil: "domcontentloaded" });
    const syncButton = page.getByTestId("sync-now");
    await syncButton.waitFor({ state: "visible", timeout: 60_000 });
    // Keep scheduled background retries held until the explicit Sync now
    // control is ready. This minimizes the release window to one click.
    gate.release(process.env.AI_ENGINEER_OS_REGENERATION_APPROVAL);
    await syncButton.click();
    await waitFor(async () => serverAccepted && (await readStore(page, "syncQueue")).length === 0, "Final roadmap was not acknowledged", 90_000);
    invariant(!network.fatal, network.fatal || "Network guard failed");
    const after = await readDeviceData(page);
    invariant(stableStringify(after.cloud.roadmapState.state) === stableStringify(finalState), "Server readback differs from final roadmap");
    validatePreservation(baseline, { localLessons: after.lessons, localNotes: after.notes, cloudLessons: after.cloud.lessons, cloudNotes: after.cloud.notes });
    invariant(network.forwarded === 1, "Exactly one sync POST must be forwarded");

    return { finalState, finalStateHash: hash(finalState), finalPlanHash: hash(finalState.plan), localAudit: audit, network };
  } catch (error) {
    error.message = `${error.message}\nRECOVERY: ${localChanged && !serverAccepted ? "Local state may be changed; synchronization remains blocked. Preserve the queue and do not retry or reset." : "No unverified server roadmap was accepted."}`;
    throw error;
  } finally {
    await closeDevice(handle);
  }
}

async function verifyDeviceBRestore(expected, baseline) {
  const handle = await launchDevice(DEVICE_B);
  const blocked = [];
  try {
    const context = handle.browser.contexts()[0];
    await context.route(`${ORIGIN}/**`, async (route) => {
      if (!["GET", "HEAD"].includes(route.request().method())) {
        blocked.push(`${route.request().method()} ${route.request().url()}`);
        return route.abort("blockedbyclient");
      }
      return route.continue();
    });
    const page = context.pages()[0] ?? (await context.newPage());
    await page.goto(`${ORIGIN}/roadmap`, { waitUntil: "domcontentloaded", timeout: 60_000 });
    await waitFor(async () => (await readStore(page, "roadmapState")).length === 1, "Device B did not restore the cloud roadmap", 90_000);
    const data = await readDeviceData(page);
    validateAccount(data.auth, "Device B restore");
    invariant(blocked.length === 0, "Device B attempted a production write during restore");
    invariant(data.queue.length === 0, "Device B restore produced a pending mutation");
    validateFinalState(data.roadmap[0].state);
    invariant(stableStringify(data.roadmap[0].state) === stableStringify(expected.finalState), "Device B roadmap differs from Device A");
    validatePreservation(baseline, { localLessons: data.lessons, localNotes: data.notes, cloudLessons: data.cloud.lessons, cloudNotes: data.cloud.notes });
    return { stateHash: hash(data.roadmap[0].state), planHash: hash(data.roadmap[0].state.plan), queueRows: data.queue.length };
  } finally {
    await closeDevice(handle);
  }
}

async function run() {
  invariant(!(EXECUTE && OBSERVE_PREVIEW), "Choose either --execute or --observe-preview, not both");
  const deviceA = await inspectDeviceStatic(DEVICE_A);
  const deviceB = await inspectDeviceStatic(DEVICE_B);
  validateAccount(deviceA.auth, "Device A preflight");
  validateAccount(deviceB.auth, "Device B preflight");
  invariant(deviceA.cloud && deviceB.cloud, "Cloud snapshot unavailable");
  invariant(stableStringify(deviceA.cloud) === stableStringify(deviceB.cloud), "Devices observed different cloud snapshots");
  const baseline = validateProductionBaseline({ deviceA, deviceB, cloud: deviceA.cloud });
  const preflight = { deviceA, deviceB };

  if (OBSERVE_PREVIEW) {
    const observation = await observePreview(preflight, baseline);
    console.log("PRODUCTION_ROADMAP_REGENERATION_PREVIEW_OBSERVATION");
    console.log(JSON.stringify({
      mode: "read-only-preview",
      account: EXPECTED_EMAIL,
      userId: EXPECTED_USER_ID,
      preview: observation.preview,
      safeguards: {
        blockedLocalWrites: observation.audit.blockedLocalWrites,
        blockedWriteRequests: observation.blockedRequests,
        roadmapStateHashBefore: baseline.stateHash,
        roadmapStateHashAfter: hash(observation.after.roadmap[0].state),
        queueRowsAfter: observation.after.queue.length,
        lessonsAfter: observation.after.lessons.length,
        notesAfter: observation.after.notes.length,
      },
    }, null, 2));
    return;
  }

  if (!EXECUTE) {
    console.log("PRODUCTION_ROADMAP_REGENERATION_PREFLIGHT");
    console.log(JSON.stringify({
      mode: "read-only",
      executionAuthorized: false,
      account: EXPECTED_EMAIL,
      userId: EXPECTED_USER_ID,
      baseline: { stateHash: baseline.stateHash, planHash: baseline.planHash, occurrences: 431, minutes: 63_015, weeks: 106 },
      deviceA: { queueRows: deviceA.queue.length, roadmapRows: deviceA.roadmap.length, lessons: deviceA.lessons.length, notes: deviceA.notes.length },
      deviceB: { queueRows: deviceB.queue.length, roadmapRows: deviceB.roadmap.length, lessons: deviceB.lessons.length, notes: deviceB.notes.length },
      expectedFinal: { occurrences: 351, minutes: 32_640, weeks: 55, coreCapstones: 4, manualAddBack: ADD_BACK_ID },
      nextStep: "Requires --execute, exact account/baseline arguments, and the explicit approval environment phrase.",
    }, null, 2));
    return;
  }

  const final = await executeRegeneration(preflight, baseline);
  const deviceBResult = await verifyDeviceBRestore(final, baseline);
  console.log("PRODUCTION_ROADMAP_REGENERATION_RESULT");
  console.log(JSON.stringify({
    account: EXPECTED_EMAIL,
    final: { stateHash: final.finalStateHash, planHash: final.finalPlanHash, occurrences: 351, minutes: 32_640, weeks: 55 },
    synchronization: { forwardedPosts: final.network.forwarded, accepted: final.network.response.accepted.length, rejected: 0, conflicts: 0 },
    localRoadmapPuts: final.localAudit.roadmapPuts,
    deviceB: deviceBResult,
    productionMutations: 1,
  }, null, 2));
}

module.exports = { run };

if (require.main === module) {
  run().catch((error) => {
    console.error(`PRODUCTION_ROADMAP_REGENERATION_FAILED: ${error.message}`);
    process.exitCode = 1;
  });
}
