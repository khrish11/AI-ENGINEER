import { describe, it, expect, beforeEach } from "vitest";
import {
  exportProgress,
  previewImport,
  previewImportFromObject,
  importProgressFromObject,
  ExportDataSchema,
  SCHEMA_VERSION,
  resetLocalLearningData,
} from "@/lib/progress/export-import";
import { lessonProgressRepo } from "@/lib/progress/repositories/lesson-progress";
import { notesRepo } from "@/lib/progress/repositories/notes";
import { bookmarksRepo } from "@/lib/progress/repositories/bookmarks";
import { db } from "@/lib/progress/db";
import { syncQueue } from "@/lib/progress/sync-queue";
import { makeNote, makeLesson, resetProgressDb } from "./progress-test-utils";
import { markAuthenticated } from "@/lib/progress/device";

describe("export/import", () => {
  beforeEach(async () => {
    await resetProgressDb();
  });

  describe("ExportDataSchema", () => {
    it("validates a well-formed empty export", () => {
      const result = ExportDataSchema.safeParse({
        schemaVersion: 1,
        app: "ai-engineer-os",
        exportedAt: "2026-01-01T00:00:00.000Z",
        data: {},
      });
      expect(result.success).toBe(true);
    });

    it("rejects missing schemaVersion", () => {
      const result = ExportDataSchema.safeParse({
        app: "ai-engineer-os",
        exportedAt: "2026-01-01T00:00:00.000Z",
        data: {},
      });
      expect(result.success).toBe(false);
    });

    it("rejects malformed lesson records", () => {
      const result = ExportDataSchema.safeParse({
        schemaVersion: 1,
        app: "ai-engineer-os",
        exportedAt: "2026-01-01T00:00:00.000Z",
        data: { lessonProgress: [{ id: "1", lessonId: "lesson-1" }] },
      });
      expect(result.success).toBe(false);
    });
  });

  describe("previewImportFromObject", () => {
    it("rejects unsupported schema versions", () => {
      const preview = previewImportFromObject({
        schemaVersion: 99,
        app: "ai-engineer-os",
        exportedAt: "2026-01-01T00:00:00.000Z",
        data: {},
      });
      expect(preview.valid).toBe(false);
      expect(preview.errors[0]).toMatch(/Unsupported schema version/);
    });

    it("counts records per entity", () => {
      const preview = previewImportFromObject({
        schemaVersion: 1,
        app: "ai-engineer-os",
        exportedAt: "2026-01-01T00:00:00.000Z",
        data: { lessonProgress: [makeLesson()], notes: [makeNote()] },
      });
      expect(preview.valid).toBe(true);
      expect(preview.counts.lessonProgress).toBe(1);
      expect(preview.counts.notes).toBe(1);
    });
  });

  describe("previewImport", () => {
    it("returns invalid preview for malformed JSON", async () => {
      const file = new File(["not json"], "bad.json", { type: "application/json" });
      const preview = await previewImport(file);
      expect(preview.valid).toBe(false);
      expect(preview.errors.length).toBeGreaterThan(0);
    });
  });

  describe("SCHEMA_VERSION", () => {
    it("is 1", () => {
      expect(SCHEMA_VERSION).toBe(1);
    });
  });

  describe("export -> reset -> import roundtrip", () => {
    it("restores pending synchronization identities and payloads for the verified owner", async () => {
      await markAuthenticated("backup-owner@example.invalid", "Backup Owner");
      const original = await syncQueue.enqueue({
        entityType: "note",
        entityId: "pending-note",
        operation: "update",
        payload: { content: "queued safely" },
        baseRevision: 3,
      });
      const exported = await exportProgress();
      expect(exported.data.syncQueue).toHaveLength(1);
      await resetLocalLearningData();
      expect(await db.syncQueue.count()).toBe(0);
      expect((await db.localProfile.toArray())[0]?.email).toBeNull();
      expect((await db.localProfile.toArray())[0]?.isAuthenticated).toBe(false);
      // Reset intentionally clears the account association. Signing back into
      // the backup owner re-establishes ownership before executable identities
      // are trusted.
      await markAuthenticated("backup-owner@example.invalid", "Backup Owner");
      const result = await importProgressFromObject(JSON.parse(JSON.stringify(exported)), "replace");
      expect(result.success).toBe(true);
      const restored = await db.syncQueue.get(original.id);
      expect(restored).toMatchObject({ id: original.id, mutationId: original.mutationId, entityId: "pending-note", payload: { content: "queued safely" }, baseRevision: 3 });
    });

    it("replace-restoring a fully synced backup preserves generated uploads instead of restoring the empty exported queue", async () => {
      const restoredLesson = makeLesson({
        id: "restored-lesson-row",
        lessonId: "lesson-fully-synced-backup",
        status: "completed",
        readingComplete: true,
      });
      const result = await importProgressFromObject(
        {
          schemaVersion: 1,
          app: "ai-engineer-os",
          exportedAt: "2026-10-17T10:00:00.000Z",
          data: { lessonProgress: [restoredLesson], syncQueue: [] },
        },
        "replace"
      );
      expect(result.success).toBe(true);
      const queue = await db.syncQueue.toArray();
      expect(queue).toHaveLength(1);
      expect(queue[0].entityType).toBe("lesson_progress");
      expect((queue[0].payload as { lessonId?: string }).lessonId).toBe("lesson-fully-synced-backup");
    });


    it("restores deleted bookmarks as delete mutations instead of resurrecting them", async () => {
      const deleted = { id: "bookmark-deleted", resourceId: "r1", lessonId: null, projectId: null, targetType: "lesson", title: "Deleted", href: null, note: null, deletedAt: "2026-10-18T00:00:00.000Z", createdAt: "2026-10-17T00:00:00.000Z", updatedAt: "2026-10-18T00:00:00.000Z", localRevision: 2, syncStatus: "pending" };
      const result = await importProgressFromObject({ schemaVersion: 1, app: "ai-engineer-os", exportedAt: "2026-10-18T00:00:00.000Z", data: { bookmarks: [deleted], syncQueue: [] } }, "replace");
      expect(result.success).toBe(true);
      const row = (await db.syncQueue.toArray()).find((q) => q.entityId === deleted.id);
      expect(row?.operation).toBe("delete");
    });

    it("never executes foreign unowned queue-only mutations while still regenerating uploads for restored records", async () => {
      const hiddenMutation = {
        id: "hidden-queue-row",
        mutationId: "22222222-2222-4222-8222-222222222222",
        entityType: "note",
        entityId: "ghost-note",
        operation: "update",
        payload: { id: "ghost-note", content: "must not execute" },
        baseRevision: 9,
        retryCount: 0,
        localRevision: 1,
        syncStatus: "pending",
        sequence: 7,
        createdAt: "2026-10-17T10:00:00.000Z",
        updatedAt: "2026-10-17T10:00:00.000Z",
      };
      const result = await importProgressFromObject(
        {
          schemaVersion: 1,
          app: "ai-engineer-os",
          exportedAt: "2026-10-17T10:00:00.000Z",
          data: {
            notes: [makeNote({ id: "real-note", lessonId: "real-lesson", content: "restored note" })],
            syncQueue: [hiddenMutation],
          },
        },
        "replace"
      );
      expect(result.success).toBe(true);
      const queue = await db.syncQueue.toArray();
      expect(queue.some((row) => row.entityId === "ghost-note")).toBe(false);
      expect(queue.some((row) => row.entityType === "note" && row.entityId === "real-note")).toBe(true);
    });


    it("filters malformed owner-verified queue rows so they cannot block valid synchronization work", async () => {
      await markAuthenticated("backup-owner@example.invalid", "Backup Owner");
      const malformed = {
        id: "malformed-queue-row",
        mutationId: "not-a-uuid",
        entityType: "unsupported_entity",
        entityId: "bad-row",
        operation: "update",
        payload: "not-an-object",
        baseRevision: 0,
        retryCount: 0,
        localRevision: 1,
        syncStatus: "pending",
        createdAt: "2026-10-17T10:00:00.000Z",
        updatedAt: "2026-10-17T10:00:00.000Z",
      };
      const result = await importProgressFromObject(
        {
          schemaVersion: 1,
          app: "ai-engineer-os",
          exportedAt: "2026-10-17T10:00:00.000Z",
          data: {
            localProfile: {
              id: "profile", deviceId: "11111111-1111-4111-8111-111111111111", guestId: "22222222-2222-4222-8222-222222222222", email: "backup-owner@example.invalid", displayName: "Backup Owner",
              isAuthenticated: true, lastSyncAt: null, lastMergedEmail: "backup-owner@example.invalid",
              syncStatus: "synced", createdAt: "2026-10-17T10:00:00.000Z", updatedAt: "2026-10-17T10:00:00.000Z", localRevision: 1,
            },
            notes: [makeNote({ id: "valid-note", lessonId: "valid-lesson", content: "valid restored note" })],
            syncQueue: [malformed],
          },
        },
        "replace"
      );
      expect(result.success).toBe(true);
      const queue = await db.syncQueue.toArray();
      expect(queue.some((row) => row.entityId === "bad-row")).toBe(false);
      expect(queue.some((row) => row.entityType === "note" && row.entityId === "valid-note")).toBe(true);
    });

    it("restores lessons, notes and bookmarks", async () => {
      await lessonProgressRepo.upsert({
        lessonId: "lesson-rt",
        lessonTitle: "Roundtrip lesson",
        phaseSlug: "00-setup-and-tooling",
        phaseNumber: 0,
        readingComplete: true,
        availability: {
          hasVideo: false,
          hasQuiz: false,
          hasProject: false,
          hasResources: false,
        },
      });
      await notesRepo.upsert({
        lessonId: "lesson-rt",
        resourceId: null,
        projectId: null,
        content: "roundtrip note",
      });
      await bookmarksRepo.upsert({
        lessonId: "lesson-rt",
        resourceId: null,
        projectId: null,
        targetType: "lesson",
        title: "Roundtrip lesson",
        href: "/curriculum/00-setup-and-tooling/01-dev-environment",
      });

      const exported = await exportProgress();
      expect(exported.data.lessonProgress?.length).toBe(1);
      expect(exported.data.notes?.length).toBe(1);
      expect(exported.data.bookmarks?.length).toBe(1);

      await resetLocalLearningData();
      expect(await db.lessonProgress.count()).toBe(0);
      expect(await db.notes.count()).toBe(0);

      const result = await importProgressFromObject(
        JSON.parse(JSON.stringify(exported)),
        "replace"
      );
      expect(result.success).toBe(true);

      const lessons = await db.lessonProgress.toArray();
      expect(lessons).toHaveLength(1);
      expect(lessons[0].status).toBe("completed");
      expect((await db.notes.toArray())[0].content).toBe("roundtrip note");
      expect((await db.bookmarks.toArray())[0].title).toBe("Roundtrip lesson");
    });

    it("merge mode never downgrades an existing completion", async () => {
      await lessonProgressRepo.upsert({
        lessonId: "lesson-merge",
        readingComplete: true,
        availability: {
          hasVideo: false,
          hasQuiz: false,
          hasProject: false,
          hasResources: false,
        },
      });
      const stale = makeLesson({
        id: "stale-lesson-row",
        lessonId: "lesson-merge",
        status: "not_started",
        readingComplete: false,
      });
      const result = await importProgressFromObject(
        {
          schemaVersion: 1,
          app: "ai-engineer-os",
          exportedAt: "2026-10-17T10:00:00.000Z",
          data: { lessonProgress: [stale] },
        },
        "merge"
      );
      expect(result.success).toBe(true);
      const stored = await lessonProgressRepo.getByLesson("lesson-merge");
      expect(stored?.status).toBe("completed");
      expect(stored?.readingComplete).toBe(true);
    });

    it("rejects malformed backup without touching local data", async () => {
      await lessonProgressRepo.upsert({ lessonId: "keep-me", readingComplete: true });
      const result = await importProgressFromObject(
        { schemaVersion: 1, app: "ai-engineer-os", exportedAt: "x", data: { notes: [{}] } },
        "replace"
      );
      expect(result.success).toBe(false);
      expect(await lessonProgressRepo.getByLesson("keep-me")).not.toBeNull();
    });
  });
});
