/* eslint-disable no-console */
"use strict";

const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const ORIGIN = "https://ai-engineer-os-inky.vercel.app";
const EXPECTED_EMAIL = "mindgamerthelegend@gmail.com";
const EXPECTED_USER_ID = "459e20f0-04c6-4a87-94c3-c5dad46a99a7";
const CHROME = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const PROFILE = path.join(process.env.LOCALAPPDATA || "", "AIEngineerOS-Production-Test", "Device-A");
const PORT = 9331;
const CDP = `http://127.0.0.1:${PORT}`;
const OUTPUT = path.join(process.cwd(), "reports", "audit-artifacts", "production-roadmap-sanitized.json");

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
}

function hash(value) {
  return crypto.createHash("sha256").update(JSON.stringify(stable(value))).digest("hex");
}

async function live() {
  try {
    return (await fetch(`${CDP}/json/version`, { signal: AbortSignal.timeout(750) })).ok;
  } catch {
    return false;
  }
}

async function waitForLive() {
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (await live()) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Dedicated Chrome CDP endpoint did not start");
}

async function idbRows(page, storeName) {
  return page.evaluate((name) => new Promise((resolve, reject) => {
    const open = indexedDB.open("aiEngineerOsDb");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction(name, "readonly");
      const request = tx.objectStore(name).getAll();
      request.onerror = () => reject(request.error);
      request.onsuccess = () => resolve(request.result);
    };
  }), storeName);
}

async function main() {
  if (!fs.existsSync(CHROME) || !fs.existsSync(PROFILE)) throw new Error("Dedicated test Chrome/profile missing");
  if (await live()) throw new Error(`CDP port ${PORT} is already in use`);

  const child = spawn(CHROME, [
    `--user-data-dir=${PROFILE}`,
    "--remote-debugging-address=127.0.0.1",
    `--remote-debugging-port=${PORT}`,
    "about:blank",
  ], { detached: true, stdio: "ignore", windowsHide: true });
  child.unref();
  await waitForLive();

  let browser;
  let blockedWrites = 0;
  try {
    browser = await chromium.connectOverCDP(CDP);
    const context = browser.contexts()[0];
    await context.route(`${ORIGIN}/**`, async (route) => {
      if (route.request().method() !== "GET" && route.request().method() !== "HEAD") {
        blockedWrites += 1;
        await route.abort("blockedbyclient");
        return;
      }
      await route.continue();
    });
    const page = await context.newPage();
    await page.goto(`${ORIGIN}/roadmap`, { waitUntil: "domcontentloaded", timeout: 60000 });

    const auth = await page.evaluate(async () => {
      const response = await fetch("/api/auth/status", { cache: "no-store" });
      if (!response.ok) throw new Error(`auth status ${response.status}`);
      return response.json();
    });
    if (auth?.user?.email !== EXPECTED_EMAIL || auth?.user?.id !== EXPECTED_USER_ID) {
      throw new Error(`Wrong authenticated identity: ${auth?.user?.email || "none"}`);
    }

    const [localRows, queueRows, lessonRows, noteRows, cloud] = await Promise.all([
      idbRows(page, "roadmapState"),
      idbRows(page, "syncQueue"),
      idbRows(page, "lessonProgress"),
      idbRows(page, "notes"),
      page.evaluate(async () => {
        const response = await fetch("/api/sync/v1", { cache: "no-store" });
        if (!response.ok) throw new Error(`sync snapshot ${response.status}`);
        return response.json();
      }),
    ]);

    const localState = localRows[0]?.state;
    const cloudState = cloud?.roadmapState?.state;
    if (!localState?.plan || !cloudState?.plan) throw new Error("Roadmap missing locally or in cloud snapshot");
    if (hash(localState) !== hash(cloudState)) throw new Error("Local/cloud roadmap state mismatch");

    const sanitized = {
      capturedAt: new Date().toISOString(),
      account: { email: EXPECTED_EMAIL, userId: EXPECTED_USER_ID },
      stateHash: hash(localState),
      planHash: hash(localState.plan),
      settings: localState.settings,
      placement: localState.placement,
      plan: localState.plan,
      preservation: {
        lessonProgressRows: lessonRows.length,
        noteRows: noteRows.length,
        pendingQueueRows: queueRows.length,
      },
      blockedWrites,
    };
    fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
    fs.writeFileSync(OUTPUT, `${JSON.stringify(sanitized, null, 2)}\n`, "utf8");
    console.log(JSON.stringify({
      output: OUTPUT,
      stateHash: sanitized.stateHash,
      planHash: sanitized.planHash,
      totalOccurrences: localState.plan.summary.totalOccurrences,
      totalMinutes: localState.plan.summary.totalMinutes,
      weeks: localState.plan.weeks.length,
      knownOccurrenceIds: localState.settings.knownOccurrenceIds.length,
      lessonProgressRows: lessonRows.length,
      noteRows: noteRows.length,
      pendingQueueRows: queueRows.length,
      blockedWrites,
    }, null, 2));
    await page.close();
  } finally {
    if (browser) await browser.close().catch(() => {});
    try { process.kill(child.pid); } catch {}
  }
}

main().catch((error) => {
  console.error(error.stack || error.message);
  process.exitCode = 1;
});
