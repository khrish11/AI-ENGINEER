"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { Analytics, type BeforeSendEvent } from "@vercel/analytics/react";
import {
  ANALYTICS_OPT_IN_EVENT,
  normalizeAnalyticsPathname,
  readAnalyticsOptOut,
  redactAnalyticsEvent,
} from "@/lib/analytics/web-analytics-privacy";

/**
 * Privacy-hardened Vercel Web Analytics wrapper.
 *
 * Structural privacy guarantees, enforced before anything leaves the browser:
 *
 * - The tracker script is never even requested for opted-out browsers (or
 *   when storage is inaccessible — the checks fail closed).
 * - The SDK is driven in manual route mode with pre-normalized values, so the
 *   `route` label (`dp` field on the wire) and the event URL both carry only
 *   safe, normalized paths. Dynamic segments that could identify a person
 *   (public portfolio usernames, plain or percent-encoded) are replaced with
 *   placeholders before the SDK ever sees them.
 * - `beforeSend` remains as the final layer: private routes are dropped,
 *   query parameters and hash fragments are stripped, malformed input fails
 *   closed. Verified against the production script's wire format.
 * - No custom events anywhere; learner records, notes, progress and personal
 *   learning data live in IndexedDB and are never attached to events.
 */
function beforeSend(event: BeforeSendEvent): BeforeSendEvent | null {
  try {
    const optedOut = readAnalyticsOptOut(
      typeof localStorage === "undefined" ? undefined : localStorage
    );
    return redactAnalyticsEvent(event, optedOut);
  } catch {
    // Fail closed: if the privacy pipeline itself fails, drop the event.
    return null;
  }
}

export function WebAnalytics() {
  const pathname = usePathname() ?? "/";
  // Default disabled: the tracker only mounts after the opt-out check
  // completes, so opted-out browsers never contact the analytics endpoint.
  const [enabled, setEnabled] = React.useState(false);

  React.useEffect(() => {
    const check = () => {
      try {
        // Accessing window.localStorage itself can throw when the browser
        // blocks storage — fail closed and leave analytics disabled.
        const storage = window.localStorage;
        setEnabled(!readAnalyticsOptOut(storage));
      } catch {
        setEnabled(false);
      }
    };
    check();
    // Settings → Privacy dispatches this after a verified opt-in so the
    // tracker can mount without requiring a full page reload.
    window.addEventListener(ANALYTICS_OPT_IN_EVENT, check);
    return () => window.removeEventListener(ANALYTICS_OPT_IN_EVENT, check);
  }, []);

  if (!enabled) {
    return null;
  }

  // Private routes pass through the same normalization; their events are
  // dropped in beforeSend, so nothing ever leaves the browser for them.
  const normalized = normalizeAnalyticsPathname(pathname);

  return <Analytics route={normalized} path={normalized} beforeSend={beforeSend} />;
}
