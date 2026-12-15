import { db, type Note } from "../db";
import { bumpRevision, createBase } from "../records";
import { syncQueue } from "../sync-queue";

export interface UpsertNoteInput {
  id?: string;
  lessonId: string | null;
  resourceId: string | null;
  projectId: string | null;
  content: string;
  conflictState?: Note["conflictState"];
  conflictBackup?: string | null;
}

export class NotesRepository {
  async getByLesson(lessonId: string): Promise<Note | null> {
    return (await db.notes.where("lessonId").equals(lessonId).first()) ?? null;
  }

  async getByResource(resourceId: string): Promise<Note | null> {
    return (await db.notes.where("resourceId").equals(resourceId).first()) ?? null;
  }

  async getByProject(projectId: string): Promise<Note | null> {
    return (await db.notes.where("projectId").equals(projectId).first()) ?? null;
  }

  async upsert(input: UpsertNoteInput): Promise<Note> {
    const existing =
      input.id
        ? ((await db.notes.get(input.id)) ?? null)
        : input.lessonId
          ? await this.getByLesson(input.lessonId)
          : input.resourceId
            ? await this.getByResource(input.resourceId)
            : input.projectId
              ? await this.getByProject(input.projectId)
              : null;

    const nextConflictState = input.conflictState ?? existing?.conflictState ?? "none";
    const nextConflictBackup = input.conflictBackup ?? existing?.conflictBackup ?? null;
    if (
      existing &&
      existing.lessonId === input.lessonId &&
      existing.resourceId === input.resourceId &&
      existing.projectId === input.projectId &&
      existing.content === input.content &&
      existing.conflictState === "none" &&
      nextConflictState === "none" &&
      existing.conflictBackup === nextConflictBackup
    ) {
      return existing;
    }

    const record: Note = {
      ...(existing ?? {
        ...createBase(),
        lessonId: input.lessonId,
        resourceId: input.resourceId,
        projectId: input.projectId,
        content: "",
        contentRevision: 0,
        conflictState: "none",
        conflictBackup: null,
      }),
      lessonId: input.lessonId,
      resourceId: input.resourceId,
      projectId: input.projectId,
      content: input.content,
      contentRevision: (existing?.contentRevision ?? 0) + 1,
      conflictState: nextConflictState,
      conflictBackup: nextConflictBackup,
      ...(existing ? bumpRevision(existing.localRevision) : {}),
    };

    await db.transaction("rw", [db.notes, db.syncQueue], async () => {
      await db.notes.put(record);
      await syncQueue.enqueueInTransaction({
        entityType: "note",
        entityId: record.id,
        operation: existing ? "update" : "create",
        payload: record,
        baseRevision: existing?.localRevision ?? 0,
      });
    });
    return record;
  }

  async setConflictState(noteId: string, state: Note["conflictState"], backup?: string) {
    const note = await db.notes.get(noteId);
    if (!note) return;
    await db.notes.update(noteId, {
      conflictState: state,
      conflictBackup: backup ?? note.conflictBackup,
      ...bumpRevision(note.localRevision),
    });
  }

  async getAll(): Promise<Note[]> {
    return db.notes.toArray();
  }

  async delete(noteId: string): Promise<void> {
    const note = await db.notes.get(noteId);
    if (!note) return;
    await db.transaction("rw", [db.notes, db.tombstones, db.syncQueue], async () => {
      await db.tombstones.put({
        ...createBase(),
        entityId: noteId,
        entityType: "note",
        deletedAt: new Date().toISOString(),
        revision: note.localRevision + 1,
      });
      await db.notes.delete(noteId);
      await syncQueue.enqueueInTransaction({
        entityType: "tombstone",
        entityId: noteId,
        operation: "delete",
        payload: { entityType: "note", entityId: noteId, deletedAt: new Date().toISOString(), revision: note.localRevision + 1 },
        baseRevision: note.localRevision,
      });
    });
  }
}

export const notesRepo = new NotesRepository();
