import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/progress/db";
import { lessonProgressRepo } from "@/lib/progress/repositories/lesson-progress";
import { notesRepo } from "@/lib/progress/repositories/notes";
import { syncQueue } from "@/lib/progress/sync-queue";
import { resetProgressDb } from "@/test/progress-test-utils";

const input = { entityType: "note", entityId: "note-concurrent", operation: "update" as const, payload: { content: "original" }, baseRevision: 1 };
beforeEach(resetProgressDb);
describe("transactional mutation queue", () => {
  it("recovers exhausted transient failures once while retaining payload and identity", async () => {
    const original = await syncQueue.enqueue(input);
    for (let count = 0; count < 6; count++) await syncQueue.incrementRetry(original.id);
    const failed = await db.syncQueue.get(original.id);
    const recovered = await Promise.all([syncQueue.retryExhausted(), syncQueue.retryExhausted()]);
    expect(recovered.reduce((sum, count) => sum + count, 0)).toBe(1);
    expect(await db.syncQueue.get(original.id)).toEqual({ ...failed, retryCount: 0, syncStatus: "pending" });
  });
  it("does not revive terminal server rejections", async () => {
    const original = await syncQueue.enqueue(input);
    await syncQueue.markFailed(original.id);
    expect(await syncQueue.retryExhausted()).toBe(0);
    expect((await db.syncQueue.get(original.id))?.syncStatus).toBe("failed");
  });
  it("coalesces concurrent updates into one durable mutation", async () => {
    await Promise.all(Array.from({ length: 12 }, (_, index) => syncQueue.enqueue({ ...input, payload: { content: `edit ${index}` } })));
    const rows = await db.syncQueue.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0].payload).toEqual({ content: "edit 11" });
  });
  it("preserves durable mutation order across distinct entities", async () => {
    for (let index = 0; index < 12; index++) {
      await syncQueue.enqueue({ ...input, entityId: `ordered-note-${index}` });
    }
    const pending = await syncQueue.getPending();
    expect(pending.map((row) => row.entityId)).toEqual(Array.from({ length: 12 }, (_, index) => `ordered-note-${index}`));
    expect(pending.map((row) => row.sequence)).toEqual(Array.from({ length: 12 }, (_, index) => index + 1));
  });
  it("retains a replacement mutation when acknowledgement races an edit", async () => {
    const sent = await syncQueue.enqueue(input);
    await Promise.all([
      syncQueue.acknowledgeCommitted([{ id: sent.id, mutationId: sent.mutationId }]),
      syncQueue.enqueue({ ...input, payload: { content: "newer edit" } }),
    ]);
    const rows = await db.syncQueue.toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0].payload).toEqual({ content: "newer edit" });
    expect(rows[0].mutationId).not.toBe(sent.mutationId);
  });

  it("rolls back a local lesson mutation when its durable queue entry fails", async () => {
    const spy = vi.spyOn(syncQueue, "enqueueInTransaction").mockRejectedValueOnce(new Error("queue storage full"));
    try {
      await expect(lessonProgressRepo.markReadingComplete("lesson-atomic")).rejects.toThrow("queue storage full");
    } finally {
      spy.mockRestore();
    }
    expect(await db.lessonProgress.where("lessonId").equals("lesson-atomic").first()).toBeUndefined();
    expect(await db.syncQueue.count()).toBe(0);
  });

  it("rolls back note deletion and tombstone when their durable queue entry fails", async () => {
    const note = await notesRepo.upsert({
      lessonId: "lesson-note-atomic",
      resourceId: null,
      projectId: null,
      content: "retain me",
    });
    await db.syncQueue.clear();
    const spy = vi.spyOn(syncQueue, "enqueueInTransaction").mockRejectedValueOnce(new Error("queue storage full"));
    try {
      await expect(notesRepo.delete(note.id)).rejects.toThrow("queue storage full");
    } finally {
      spy.mockRestore();
    }
    expect((await db.notes.get(note.id))?.content).toBe("retain me");
    expect(await db.tombstones.where("entityId").equals(note.id).count()).toBe(0);
    expect(await db.syncQueue.count()).toBe(0);
  });
});
