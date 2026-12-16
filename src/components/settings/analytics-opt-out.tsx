"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import {
  ANALYTICS_OPT_IN_EVENT,
  ANALYTICS_OPT_OUT_KEY,
  setAnalyticsOptOutMemoryOverride,
} from "@/lib/analytics/web-analytics-privacy";

type OptOutState =
  | "loading"
  | "unavailable"
  | "opted-in"
  | "opted-out"
  | "opted-out-session-only";

/**
 * Learner-facing usage-analytics opt-out toggle for Settings → Privacy.
 *
 * The flag is the documented `va-disable` localStorage key read by the
 * analytics redaction pipeline. Opting out takes effect in memory immediately
 * — events are dropped at once, even if the storage write fails. The
 * persisted state is verified by re-reading after the write, so the UI never
 * claims analytics is disabled when tracking actually remains enabled:
 * a failed write surfaces an honest "session only" state instead.
 */
export function AnalyticsOptOut() {
  const [state, setState] = React.useState<OptOutState>("loading");

  React.useEffect(() => {
    try {
      const value = window.localStorage.getItem(ANALYTICS_OPT_OUT_KEY);
      setState(value !== null ? "opted-out" : "opted-in");
    } catch {
      setState("unavailable");
    }
  }, []);

  const toggle = React.useCallback(() => {
    if (state === "opted-out" || state === "opted-out-session-only") {
      // Opt back in: clear the in-memory enforcement first, then storage.
      setAnalyticsOptOutMemoryOverride(false);
      try {
        window.localStorage.removeItem(ANALYTICS_OPT_OUT_KEY);
        const confirmed = window.localStorage.getItem(ANALYTICS_OPT_OUT_KEY) === null;
        setState(confirmed ? "opted-in" : "opted-out-session-only");
        if (confirmed) {
          // Tell the analytics wrapper it can mount the tracker now —
          // without this, opted-in learners would record nothing until a
          // full page reload.
          window.dispatchEvent(new Event(ANALYTICS_OPT_IN_EVENT));
        }
        if (!confirmed) {
          // The removal did not persist: keep protecting in memory and say so.
          setAnalyticsOptOutMemoryOverride(true);
        }
      } catch {
        // Storage is inaccessible — keep the in-memory protection active.
        setAnalyticsOptOutMemoryOverride(true);
        setState("unavailable");
      }
      return;
    }

    if (state !== "opted-in") {
      return;
    }

    // Opt out: memory enforcement first — events are dropped immediately,
    // before any storage interaction and regardless of whether it succeeds.
    setAnalyticsOptOutMemoryOverride(true);
    try {
      window.localStorage.setItem(ANALYTICS_OPT_OUT_KEY, "1");
      const persisted = window.localStorage.getItem(ANALYTICS_OPT_OUT_KEY) === "1";
      setState(persisted ? "opted-out" : "opted-out-session-only");
    } catch {
      // Write failed — analytics is still disabled for this session via the
      // memory override, but never claim durable persistence.
      setState("opted-out-session-only");
    }
  }, [state]);

  const isOptedOut = state === "opted-out" || state === "opted-out-session-only";

  return (
    <div className="p-3 rounded-lg bg-surface border border-border">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-foreground">Usage Analytics</h4>
          <p className="text-xs text-muted-foreground">
            Cookieless page-view measurement helps improve the platform. Only page paths are
            measured — query parameters are stripped before anything leaves your browser, and
            your learning records, notes and progress are never included.
          </p>
          {state === "unavailable" && (
            <p className="text-xs text-muted-foreground mt-1">
              Browser storage is inaccessible, so analytics is fully disabled in this browser.
            </p>
          )}
          {state === "opted-out-session-only" && (
            <p className="text-xs text-muted-foreground mt-1">
              Analytics is disabled for this session, but the preference could not be saved —
              browser storage is unavailable. It may resume after you restart the browser.
            </p>
          )}
        </div>
        <Button
          type="button"
          size="sm"
          variant={isOptedOut ? "outline" : "default"}
          disabled={state === "loading" || state === "unavailable"}
          onClick={toggle}
          aria-pressed={isOptedOut}
          className="shrink-0"
        >
          {isOptedOut ? "Opt back in" : "Opt out"}
        </Button>
      </div>
    </div>
  );
}
