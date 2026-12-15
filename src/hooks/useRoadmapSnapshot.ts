"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useAllLessonProgress } from "@/hooks/useProgressOverview";
import { completionSets } from "@/lib/roadmap/progress";
import { isRoadmapReady, loadRoadmapStore } from "@/lib/roadmap/store-core";
import type { RoadmapStore } from "@/lib/roadmap/types";

export function useRoadmapSnapshot() {
  const [store, setStore] = useState<RoadmapStore | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const {
    progress,
    loading: progressLoading,
    error: progressError,
    refetch,
  } = useAllLessonProgress();

  const completion = useMemo(() => completionSets(progress), [progress]);

  const load = useCallback(async () => {
    try {
      const loaded = await loadRoadmapStore();
      setStore(loaded);
      setError(null);
    } catch {
      setError("Your saved roadmap could not be loaded. Reload to retry; your data has not been reset.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const combinedError = error ?? progressError;
  return {
    store,
    plan: store?.plan ?? null,
    settings: store?.settings ?? null,
    placement: store?.placement ?? null,
    completion,
    progress,
    loading: (loading || progressLoading) && !combinedError,
    error: combinedError,
    ready: store ? isRoadmapReady(store) : false,
    refresh: async () => { await Promise.all([load(), refetch()]); },
  };
}
