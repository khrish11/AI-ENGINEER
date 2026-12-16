"use client";

import { Analytics, type BeforeSendEvent } from "@vercel/analytics/next";

/**
 * Privacy-hardened Vercel Web Analytics wrapper.
 *
 * Vercel Web Analytics is cookieless and collects only page-view events
 * (path, referrer, device/browser/geo coarse data). This wrapper additionally
 * guarantees that no learner information can ever leave the device:
 *
 * - All query parameters and hash fragments are stripped from every event,
 *   so callback URLs, OAuth parameters, or any future sensitive parameter
 *   can never be captured. Only the path of public curriculum structure
 *   and application surfaces remains.
 * - A user opt-out is honored through the documented `va-disable`
 *   localStorage flag.
 * - No custom events are tracked anywhere in the application: learner
 *   records, notes, progress and personal learning data live in IndexedDB
 *   and are never attached to analytics events.
 */
function redactEvent(event: BeforeSendEvent): BeforeSendEvent | null {
  if (typeof localStorage !== "undefined" && localStorage.getItem("va-disable")) {
    return null;
  }

  const url = new URL(event.url);
  url.search = "";
  url.hash = "";

  return { ...event, url: url.toString() };
}

export function WebAnalytics() {
  return <Analytics beforeSend={redactEvent} />;
}
