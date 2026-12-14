"use client";

import Link from "next/link";
import { useSyncStatus } from "@/hooks/useSyncStatus";

const LABELS: Record<string, string> = {
  offline: "Offline",
  local_only: "Saved locally",
  syncing: "Syncing",
  pending: "Waiting to sync",
  synced: "Synced",
  never_synced: "Never synced",
  conflict: "Conflict",
  sync_error: "Sync error",
};

const STATE_STYLES: Record<string, { pill: string; dot: string }> = {
  synced: {
    pill: "border-status-success/40 bg-status-success/10 text-status-success",
    dot: "bg-status-success",
  },
  syncing: {
    pill: "border-action/40 bg-action/10 text-action",
    dot: "bg-action",
  },
  pending: {
    pill: "border-status-warning/40 bg-status-warning/10 text-status-warning",
    dot: "bg-status-warning",
  },
  conflict: {
    pill: "border-status-warning/40 bg-status-warning/10 text-status-warning",
    dot: "bg-status-warning",
  },
  offline: {
    pill: "border-status-error/40 bg-status-error/10 text-status-error",
    dot: "bg-status-error",
  },
  sync_error: {
    pill: "border-status-error/40 bg-status-error/10 text-status-error",
    dot: "bg-status-error",
  },
  local_only: {
    pill: "border-depth/40 bg-depth/10 text-depth",
    dot: "bg-depth",
  },
  never_synced: {
    pill: "border-depth/40 bg-depth/10 text-depth",
    dot: "bg-depth",
  },
};

export function SyncStatusBadge() {
  const { status } = useSyncStatus();
  const style = STATE_STYLES[status] ?? STATE_STYLES.local_only;
  return (
    <Link
      href="/settings?tab=sync"
      aria-label={`${LABELS[status]}. Open synchronization settings`}
      data-testid="sync-status"
      className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold ${style.pill}`}
    >
      <span className={`h-2 w-2 rounded-full ${style.dot}`} aria-hidden="true" />
      <span>{LABELS[status]}</span>
    </Link>
  );
}
