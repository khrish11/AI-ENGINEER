"use client";

import * as React from "react";
import { Button } from "@/components/ui/button";
import { ANALYTICS_OPT_OUT_KEY } from "@/lib/analytics/web-analytics-privacy";

type OptOutState = "loading" | "unavailable" | "opted-in" | "opted-out";

/**
 * Learner-facing usage-analytics opt-out toggle for Settings → Privacy.
 *
 * The flag is the documented `va-disable` localStorage key read by the
 * analytics redaction pipeline. When storage is inaccessible the toggle is
 * shown as unavailable — in that state no analytics events are transmitted
 * at all, because the pipeline fails closed.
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
    try {
      if (state === "opted-out") {
        window.localStorage.removeItem(ANALYTICS_OPT_OUT_KEY);
        setState("opted-in");
      } else if (state === "opted-in") {
        window.localStorage.setItem(ANALYTICS_OPT_OUT_KEY, "1");
        setState("opted-out");
      }
    } catch {
      setState("unavailable");
    }
  }, [state]);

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
        </div>
        <Button
          type="button"
          size="sm"
          variant={state === "opted-out" ? "outline" : "default"}
          disabled={state === "loading" || state === "unavailable"}
          onClick={toggle}
          aria-pressed={state === "opted-out"}
          className="shrink-0"
        >
          {state === "opted-out" ? "Opt back in" : "Opt out"}
        </Button>
      </div>
    </div>
  );
}
