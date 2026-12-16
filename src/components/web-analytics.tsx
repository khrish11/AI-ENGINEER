"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";
import { redactAnalyticsEvent, readAnalyticsOptOut } from "@/lib/analytics/web-analytics-privacy";

/**
 * Privacy-hardened Vercel Web Analytics wrapper.
 *
 * The redaction policy lives in `@/lib/analytics/web-analytics-privacy` and is
 * exhaustively unit-tested. Summary of the guarantees applied before any
 * event leaves the browser:
 *
 * - Private routes (`/settings`, `/onboarding`) are never measured.
 * - Identifiable dynamic segments (public portfolio usernames) are
 *   normalized to placeholders.
 * - All query parameters and hash fragments are stripped.
 * - Malformed input and inaccessible storage fail closed — no event is sent.
 * - The learner-facing opt-out in Settings → Privacy (documented `va-disable`
 *   flag) drops every event.
 * - No custom events are tracked anywhere in the application: learner
 *   records, notes, progress and personal learning data live in IndexedDB
 *   and are never attached to analytics events.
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
  return <Analytics beforeSend={beforeSend} />;
}
