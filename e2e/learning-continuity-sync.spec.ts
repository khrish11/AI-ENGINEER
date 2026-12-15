import { expect, test, type Page } from "@playwright/test";
import { generateRoadmapViaOnboarding } from "./roadmap-helpers";

test.describe.configure({ timeout: 240_000 });
test.use({ serviceWorkers: "block" });

type LocalSnapshot = {
  roadmap: { state?: { plan?: { weeks?: unknown[] } } } | null;
  notes: Array<{ content?: string }>;
  pending: number;
  lastSuccessfulSync: string | null;
};

async function readLocalSnapshot(page: Page): Promise<LocalSnapshot> {
  return page.evaluate(async () => {
    const database = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open("aiEngineerOsDb");
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const tx = database.transaction(["roadmapState", "notes", "syncQueue", "syncMetadata"], "readonly");
      const get = <T>(name: string, key?: string) => new Promise<T>((resolve, reject) => {
        const request = key ? tx.objectStore(name).get(key) : tx.objectStore(name).getAll();
        request.onsuccess = () => resolve(request.result as T);
        request.onerror = () => reject(request.error);
      });
      const [roadmaps, notes, queue, meta] = await Promise.all([
        get<Array<{ state?: { plan?: { weeks?: unknown[] } } }>>("roadmapState"),
        get<Array<{ content?: string }>>("notes"),
        get<Array<{ syncStatus?: string }>>("syncQueue"),
        get<{ lastSuccessfulSync?: string | null } | undefined>("syncMetadata", "sync_meta"),
      ]);
      return {
        roadmap: roadmaps[0] ?? null,
        notes,
        pending: queue.filter(row => row.syncStatus === "pending").length,
        lastSuccessfulSync: meta?.lastSuccessfulSync ?? null,
      };
    } finally {
      database.close();
    }
  });
}

test("acknowledged roadmap and note restore to an independent browser context", async ({ browser, browserName }) => {
  test.skip(browserName !== "chromium", "One isolated Chromium pair is sufficient for this data contract");
  const contextA = await browser.newContext({ storageState: "playwright/.auth/state.json", serviceWorkers: "block" });
  const pageA = await contextA.newPage();
  await generateRoadmapViaOnboarding(pageA);
  await expect(pageA.getByTestId("sync-status").first()).toHaveText("Synced", { timeout: 30_000 });
  const firstItem = pageA.getByTestId("start-item").first();
  await expect(firstItem).toBeVisible();
  await firstItem.click();
  await pageA.getByRole("tab", { name: /Notes/i }).click();
  const note = "Isolated cross-device note for release verification";
  const noteUpload = pageA.waitForResponse(response => {
    if (!response.url().includes("/api/sync/v1") || response.request().method() !== "POST" || response.status() !== 200) return false;
    const body = response.request().postDataJSON() as { mutations?: Array<{ entityType?: string; payload?: { content?: string } }> };
    return body.mutations?.some(row => row.entityType === "note" && row.payload?.content === note) ?? false;
  }, { timeout: 30_000 });
  await pageA.getByTestId("notes-editor").fill(note);
  await pageA.getByRole("button", { name: "Save Note" }).click();
  await expect(pageA.getByRole("button", { name: "Saved", exact: true })).toBeVisible();
  const upload = await noteUpload;
  const ack = await upload.json() as { accepted: string[] };
  expect(ack.accepted.length).toBeGreaterThan(0);
  console.log(`NOTE_SYNC_RESPONSE_MS=${Math.round(upload.request().timing().responseEnd)}`);
  await expect(pageA.getByTestId("sync-status").first()).toHaveText("Synced", { timeout: 30_000 });

  const server = await pageA.evaluate(async () => {
    const response = await fetch("/api/sync/v1");
    if (!response.ok) throw new Error(`Snapshot request failed: ${response.status}`);
    return response.json() as Promise<{ roadmapState: { state: { plan?: { weeks?: unknown[] } } } | null; notes: Array<{ content?: string }> }>;
  });
  expect(server.roadmapState?.state.plan?.weeks?.length).toBeGreaterThan(0);
  expect(server.notes.some(row => row.content === note)).toBe(true);
  const localA = await readLocalSnapshot(pageA);
  expect(localA.pending).toBe(0);
  expect(localA.lastSuccessfulSync).toBeTruthy();
  expect(localA.roadmap?.state?.plan?.weeks?.length).toBe(server.roadmapState?.state.plan?.weeks?.length);
  await contextA.close();

  const contextB = await browser.newContext({ storageState: "playwright/.auth/state.json", serviceWorkers: "block" });
  const pageB = await contextB.newPage();
  const pulled = pageB.waitForResponse(response => response.url().includes("/api/sync/v1") && response.request().method() === "GET" && response.ok());
  await pageB.goto("/settings?tab=sync");
  await pulled;
  await expect.poll(async () => (await readLocalSnapshot(pageB)).roadmap?.state?.plan?.weeks?.length).toBe(server.roadmapState?.state.plan?.weeks?.length);
  const localB = await readLocalSnapshot(pageB);
  expect(localB.notes.some(row => row.content === note)).toBe(true);
  expect(localB.pending).toBe(0);
  expect(localB.lastSuccessfulSync).toBeTruthy();
  await pageB.goto("/dashboard");
  await expect(pageB.getByTestId("dashboard-continue-lesson")).toBeVisible();
  await contextB.close();
});
