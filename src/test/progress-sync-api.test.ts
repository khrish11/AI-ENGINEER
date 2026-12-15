import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import { randomUUID } from "crypto";
import { and, eq } from "drizzle-orm";

const TEST_USER_ID = "00000000-0000-4000-8000-0000000000aa";

const authState = vi.hoisted(() => ({ userId: null as string | null, email: "phase4-sync-test@example.invalid" as string | null }));

vi.mock("@/lib/auth/session", () => ({
  getAuthenticatedUserId: async () => authState.userId,
  getAuthenticatedUser: async () => authState.userId ? { id: authState.userId, email: authState.email } : null,
}));

function isLocalTestDatabaseUrl(value: string | undefined): boolean {
  if (!value) return false;
  try {
    const url = new URL(value.trim().replace(/^['"]|['"]$/g, ""));
    return url.pathname.replace(/^\//, "") === "ai_engineer_os_test" && ["localhost", "127.0.0.1"].includes(url.hostname);
  } catch {
    return false;
  }
}

function hasTestDatabaseUrl(): boolean {
  // The database client reads process.env.DATABASE_URL. A fallback .env.local
  // value must never make tests run when the active environment points at a
  // non-test database.
  return isLocalTestDatabaseUrl(process.env.DATABASE_URL);
}

// Use test database for integration tests
const describeWithDb = hasTestDatabaseUrl() ? describe : describe.skip;

describeWithDb("sync API (PostgreSQL)", () => {
  let POST: (request: unknown) => Promise<Response>;
  let GET: () => Promise<Response>;
  let dbModule: typeof import("@/db");
  let schema: typeof import("@/db/schema");

  beforeAll(async () => {
    authState.userId = TEST_USER_ID;
    dbModule = await import("@/db");
    schema = await import("@/db/schema");
    const route = await import("@/app/api/sync/v1/route");
    POST = route.POST as unknown as (request: unknown) => Promise<Response>;
    GET = route.GET as unknown as () => Promise<Response>;

    await dbModule.db
      .insert(schema.users)
      .values({ id: TEST_USER_ID, email: "phase4-sync-test@example.invalid", role: "user" })
      .onConflictDoNothing();
  });

  afterAll(async () => {
    if (!dbModule) return;
    await dbModule.db.delete(schema.users).where(eq(schema.users.id, TEST_USER_ID));
    dbModule.getDbClient().end();
  });

  const lessonId = "11111111-1111-4111-8111-1111111111aa";

  it("returns the identical response for a repeated client batch", async () => {
    const clientBatchId = randomUUID();
    const request = {
      clientBatchId,
      deviceId: randomUUID(),
      lastSyncCursor: null,
      mutations: [
        {
          mutationId: randomUUID(),
          entityType: "lesson_progress",
          entityId: lessonId,
          operation: "update",
          payload: {
            lessonId,
            status: "completed",
            readingComplete: true,
            completedAt: "2026-10-17T09:00:00.000Z",
            lessonTitle: "Dev Environment",
            lessonHref: "/curriculum/00-setup-and-tooling/01-dev-environment",
            phaseSlug: "00-setup-and-tooling",
            phaseNumber: 0,
          },
          baseRevision: 0,
        },
      ],
    };

    const makeRequest = () => ({ json: async () => request });

    const first = await POST(makeRequest());
    expect(first.status).toBe(200);
    const firstBody = await first.json();

    const second = await POST(makeRequest());
    expect(second.status).toBe(200);
    const secondBody = await second.json();

    expect(secondBody).toEqual(firstBody);
    expect(firstBody.accepted).toEqual([lessonId]);

    const batches = await dbModule.db
      .select()
      .from(schema.syncBatches)
      .where(
        and(
          eq(schema.syncBatches.userId, TEST_USER_ID),
          eq(schema.syncBatches.clientBatchId, clientBatchId)
        )
      );
    expect(batches).toHaveLength(1);

    const lessons = await dbModule.db
      .select()
      .from(schema.userLessonProgress)
      .where(
        and(
          eq(schema.userLessonProgress.userId, TEST_USER_ID),
          eq(schema.userLessonProgress.lessonKey, lessonId)
        )
      );
    expect(lessons).toHaveLength(1);
    expect(lessons[0].status).toBe("completed");
    expect(lessons[0].metadata).toMatchObject({
      lessonTitle: "Dev Environment",
      lessonHref: "/curriculum/00-setup-and-tooling/01-dev-environment",
      phaseSlug: "00-setup-and-tooling",
      phaseNumber: 0,
    });
  });

  it("never downgrades lesson status from a stale client", async () => {
    const request = {
      clientBatchId: randomUUID(),
      deviceId: randomUUID(),
      lastSyncCursor: null,
      mutations: [
        {
          mutationId: randomUUID(),
          entityType: "lesson_progress",
          entityId: lessonId,
          operation: "update",
          payload: {
            lessonId,
            status: "in_progress",
            readingComplete: false,
            completedAt: "2026-10-18T09:00:00.000Z",
          },
          baseRevision: 1,
        },
      ],
    };

    const response = await POST({ json: async () => request });
    expect(response.status).toBe(200);

    const lessons = await dbModule.db
      .select()
      .from(schema.userLessonProgress)
      .where(
        and(
          eq(schema.userLessonProgress.userId, TEST_USER_ID),
          eq(schema.userLessonProgress.lessonKey, lessonId)
        )
      );
    expect(lessons[0].status).toBe("completed");
    expect(lessons[0].readingComplete).toBe(true);
    expect(lessons[0].completedAt?.toISOString()).toBe("2026-10-17T09:00:00.000Z");
  });

  it("returns a private cloud snapshot for the authenticated user", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    const snapshot = await response.json();
    expect(Array.isArray(snapshot.lessons)).toBe(true);
    expect(snapshot.lessons.some((row: { lessonId: string }) => row.lessonId === lessonId)).toBe(
      true
    );
    const lesson = snapshot.lessons.find((row: { lessonId: string }) => row.lessonId === lessonId);
    expect(lesson).toMatchObject({
      title: "Dev Environment",
      href: "/curriculum/00-setup-and-tooling/01-dev-environment",
      phaseSlug: "00-setup-and-tooling",
      phaseNumber: 0,
    });
  });


  it("serializes overlapping lesson updates without losing committed link metadata", async () => {
    const concurrentLessonId = "33333333-3333-4333-8333-333333333333";
    const withMetadata = {
      clientBatchId: randomUUID(),
      deviceId: randomUUID(),
      lastSyncCursor: null,
      mutations: [{
        mutationId: randomUUID(),
        entityType: "lesson_progress",
        entityId: concurrentLessonId,
        operation: "update",
        payload: {
          lessonId: concurrentLessonId,
          status: "in_progress",
          readingComplete: true,
          lessonTitle: "Concurrent Lesson",
          lessonHref: "/curriculum/00-setup-and-tooling/concurrent-lesson",
          phaseSlug: "00-setup-and-tooling",
          phaseNumber: 0,
        },
        baseRevision: 0,
      }],
    };
    const withoutMetadata = {
      clientBatchId: randomUUID(),
      deviceId: randomUUID(),
      lastSyncCursor: null,
      mutations: [{
        mutationId: randomUUID(),
        entityType: "lesson_progress",
        entityId: concurrentLessonId,
        operation: "update",
        payload: {
          lessonId: concurrentLessonId,
          status: "completed",
          practiceComplete: true,
          completedAt: "2026-10-18T09:00:00.000Z",
        },
        baseRevision: 1,
      }],
    };

    const [a, b] = await Promise.all([
      POST({ json: async () => withMetadata }),
      POST({ json: async () => withoutMetadata }),
    ]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);

    const rows = await dbModule.db.select().from(schema.userLessonProgress).where(and(
      eq(schema.userLessonProgress.userId, TEST_USER_ID),
      eq(schema.userLessonProgress.lessonKey, concurrentLessonId)
    ));
    expect(rows).toHaveLength(1);
    expect(rows[0].status).toBe("completed");
    expect(rows[0].readingComplete).toBe(true);
    expect(rows[0].practiceComplete).toBe(true);
    expect(rows[0].metadata).toMatchObject({
      lessonTitle: "Concurrent Lesson",
      lessonHref: "/curriculum/00-setup-and-tooling/concurrent-lesson",
      phaseSlug: "00-setup-and-tooling",
      phaseNumber: 0,
    });
  });

  it("does not let a delayed duplicate roadmap upload overwrite a newer revision", async () => {
    const postRoadmap = (revision: number, marker: string, updatedAt: string) => POST({ json: async () => ({
      clientBatchId: randomUUID(),
      deviceId: randomUUID(),
      lastSyncCursor: null,
      mutations: [{
        mutationId: randomUUID(),
        entityType: "roadmap_state",
        entityId: "local-roadmap",
        operation: "update",
        payload: {
          id: "local-roadmap",
          state: { marker },
          localRevision: revision,
          updatedAt,
        },
        baseRevision: revision - 1,
      }],
    }) });

    const newer = await postRoadmap(2, "newer", "2026-10-18T10:00:00.000Z");
    expect(newer.status).toBe(200);
    const staleDelayedDuplicate = await postRoadmap(1, "stale", "2026-10-18T09:00:00.000Z");
    expect(staleDelayedDuplicate.status).toBe(200);

    const rows = await dbModule.db.select().from(schema.roadmapState).where(eq(schema.roadmapState.userId, TEST_USER_ID));
    expect(rows).toHaveLength(1);
    expect(rows[0].state).toMatchObject({ marker: "newer" });
    expect(rows[0].localRevision).toBe(2);
  });


  it("rejects a batch prepared for a different account even if the session changes after the client check", async () => {
    const response = await POST({ json: async () => ({
      clientBatchId: randomUUID(),
      deviceId: randomUUID(),
      accountUserId: "00000000-0000-4000-8000-0000000000ff",
      accountEmail: "other@example.invalid",
      mutations: [],
    }) });
    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ accountMismatch: true });
  });

  it("rejects requests without a session instead of trusting a client userId", async () => {
    authState.userId = null;
    const response = await POST({ json: async () => ({}) });
    expect(response.status).toBe(401);
    authState.userId = TEST_USER_ID;
    authState.email = "phase4-sync-test@example.invalid";
  });
});
