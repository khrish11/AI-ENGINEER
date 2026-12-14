"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { lessonProgressRepo } from "@/lib/progress/repositories/lesson-progress";
import type { LessonProgress } from "@/lib/progress/db";
import { liveQuery } from "dexie";

export function useAllLessonProgress() {
  const [progress, setProgress] = useState<LessonProgress[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setProgress(await lessonProgressRepo.getAll());
      setError(null);
    } catch {
      setError("Saved progress could not be read. Reload this page to retry; do not reset your local data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Read once before subscribing. This preserves a non-liveQuery fallback while
    // avoiding two competing IndexedDB reads during initial route hydration.
    let subscription: { unsubscribe: () => void } | null = null;
    let cancelled = false;
    void (async () => {
      await load();
      if (cancelled) return;
      subscription = liveQuery(() => lessonProgressRepo.getAll()).subscribe({
        next: rows => { setProgress(rows); setError(null); setLoading(false); },
        error: () => { setError("Saved progress could not be read. Reload this page to retry; do not reset your local data."); setLoading(false); },
      });
    })();
    return () => {
      cancelled = true;
      subscription?.unsubscribe();
    };
  }, [load]);

  const byLessonId = useMemo(
    () => new Map(progress.map((row) => [row.lessonId, row])),
    [progress]
  );

  return { progress, byLessonId, loading, error, refetch: load };
}
