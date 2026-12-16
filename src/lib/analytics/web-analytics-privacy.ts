import type { BeforeSendEvent } from "@vercel/analytics/next";

/**
 * Privacy policy for Vercel Web Analytics events.
 *
 * Pure, framework-independent and exhaustively unit-tested. The policy:
 *
 * 1. Private routes are never measured at all.
 * 2. Dynamic path segments that could identify a person (public portfolio
 *    usernames) are normalized to a stable placeholder.
 * 3. Every query parameter and hash fragment is stripped, so callback URLs,
 *    OAuth parameters and any future sensitive parameter can never leave the
 *    device.
 * 4. Malformed URLs, unexpected input shapes and any internal error fail
 *    closed: the event is dropped rather than risk transmitting
 *    unredacted data.
 * 5. An explicit user opt-out drops every event.
 */

export const ANALYTICS_OPT_OUT_KEY = "va-disable";

/**
 * Window event dispatched by the Settings → Privacy toggle after a verified
 * opt-in, so the analytics wrapper can mount the tracker without requiring
 * a full page reload.
 */
export const ANALYTICS_OPT_IN_EVENT = "ai-engineer:analytics-opted-in";

/**
 * Route prefixes that are private by nature and never produce analytics
 * events. `/settings` includes account, API-key and data-management surfaces;
 * `/onboarding` captures personal goals and availability intent.
 */
export const ANALYTICS_EXCLUDED_PREFIXES = ["/settings", "/onboarding"] as const;

/** Segments that are replaced because they can identify a natural person. */
const NORMALIZED_SEGMENTS: Array<{ pattern: RegExp; replacement: string }> = [
  { pattern: /^\/portfolio\/[^/]+/, replacement: "/portfolio/~username" },
];

export function isExcludedAnalyticsPath(pathname: string): boolean {
  return ANALYTICS_EXCLUDED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

export function normalizeAnalyticsPathname(pathname: string): string {
  let result = pathname;
  for (const { pattern, replacement } of NORMALIZED_SEGMENTS) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

/**
 * Redact one analytics event. Returns the event to send, or `null` to drop it.
 * This function never throws: any failure returns `null` (fail closed).
 */
export function redactAnalyticsEvent(
  event: BeforeSendEvent,
  optedOut: boolean
): BeforeSendEvent | null {
  try {
    if (optedOut) {
      return null;
    }
    if (!event || typeof event.url !== "string" || event.url.length === 0) {
      return null;
    }

    const url = new URL(event.url);

    if (isExcludedAnalyticsPath(url.pathname)) {
      return null;
    }

    const normalizedPath = normalizeAnalyticsPathname(url.pathname);

    // Rebuild the URL from trusted components only: origin + normalized path.
    // Query strings and fragments are never carried over.
    const redacted = `${url.origin}${normalizedPath}`;

    return { ...event, url: redacted };
  } catch {
    // Malformed URL or unexpected input shape — fail closed.
    return null;
  }
}

/**
 * Session-scoped in-memory opt-out override.
 *
 * Set by the Settings → Privacy toggle the moment the learner opts out, so
 * analytics is disabled immediately even if the storage write fails. The
 * override only ever adds protection: `true` forces opt-out; `false` and
 * `null` fall through to the stored preference.
 */
let memoryOptOutOverride = false;

export function setAnalyticsOptOutMemoryOverride(optedOut: boolean): void {
  memoryOptOutOverride = optedOut;
}

/**
 * Read the user opt-out flag, considering the in-memory override first and
 * then local storage.
 *
 * Returns `true` (treated as opted out) when storage is inaccessible or the
 * read fails — privacy checks that cannot complete fail closed, so no events
 * are transmitted in hardened or locked-down browsing environments.
 */
export function readAnalyticsOptOut(
  storage: Pick<Storage, "getItem"> | undefined
): boolean {
  if (memoryOptOutOverride) {
    return true;
  }
  try {
    if (!storage) {
      return true;
    }
    return storage.getItem(ANALYTICS_OPT_OUT_KEY) !== null;
  } catch {
    return true;
  }
}
