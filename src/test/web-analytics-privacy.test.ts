import { afterEach, describe, expect, it } from "vitest";
import type { BeforeSendEvent } from "@vercel/analytics/next";
import {
  ANALYTICS_OPT_OUT_KEY,
  isExcludedAnalyticsPath,
  normalizeAnalyticsPathname,
  readAnalyticsOptOut,
  redactAnalyticsEvent,
  setAnalyticsOptOutMemoryOverride,
} from "@/lib/analytics/web-analytics-privacy";

function pageview(url: string): BeforeSendEvent {
  return { type: "pageview", url };
}

const ORIGIN = "https://ai-engineer-os-inky.vercel.app";

describe("redactAnalyticsEvent — query and fragment stripping", () => {
  it("strips all query parameters from events", () => {
    const event = pageview(`${ORIGIN}/curriculum?callbackUrl=%2Fsecret&token=abc123`);
    const result = redactAnalyticsEvent(event, false);
    expect(result).not.toBeNull();
    expect(result!.url).toBe(`${ORIGIN}/curriculum`);
    expect(result!.url).not.toContain("callbackUrl");
    expect(result!.url).not.toContain("token");
  });

  it("strips hash fragments", () => {
    const result = redactAnalyticsEvent(pageview(`${ORIGIN}/curriculum#notes-private`), false);
    expect(result!.url).toBe(`${ORIGIN}/curriculum`);
    expect(result!.url).not.toContain("notes");
  });

  it("preserves non-identifying static paths", () => {
    const result = redactAnalyticsEvent(
      pageview(`${ORIGIN}/curriculum/01-math-foundations/02-vectors-matrices-operations`),
      false
    );
    expect(result!.url).toBe(`${ORIGIN}/curriculum/01-math-foundations/02-vectors-matrices-operations`);
  });

  it("preserves the event type", () => {
    const result = redactAnalyticsEvent(pageview(`${ORIGIN}/dashboard`), false);
    expect(result!.type).toBe("pageview");
  });
});

describe("redactAnalyticsEvent — private route exclusion", () => {
  it("drops /settings events entirely", () => {
    expect(redactAnalyticsEvent(pageview(`${ORIGIN}/settings`), false)).toBeNull();
    expect(redactAnalyticsEvent(pageview(`${ORIGIN}/settings/api-keys`), false)).toBeNull();
  });

  it("drops /onboarding events entirely", () => {
    expect(redactAnalyticsEvent(pageview(`${ORIGIN}/onboarding`), false)).toBeNull();
    expect(redactAnalyticsEvent(pageview(`${ORIGIN}/onboarding/goals`), false)).toBeNull();
  });

  it("does not exclude similarly-named public routes", () => {
    expect(isExcludedAnalyticsPath("/settingspage")).toBe(false);
    expect(isExcludedAnalyticsPath("/curriculum")).toBe(false);
    expect(isExcludedAnalyticsPath("/dashboard")).toBe(false);
  });
});

describe("redactAnalyticsEvent — identifiable dynamic paths", () => {
  it("normalizes public portfolio usernames", () => {
    const result = redactAnalyticsEvent(pageview(`${ORIGIN}/portfolio/jane.doe`), false);
    expect(result!.url).toBe(`${ORIGIN}/portfolio/~username`);
    expect(result!.url).not.toContain("jane");
  });

  it("normalizes nested portfolio paths", () => {
    const result = redactAnalyticsEvent(pageview(`${ORIGIN}/portfolio/jane.doe/projects`), false);
    expect(result!.url).toBe(`${ORIGIN}/portfolio/~username/projects`);
  });

  it("does not alter the portfolio index route", () => {
    expect(normalizeAnalyticsPathname("/portfolio")).toBe("/portfolio");
  });

  it("keeps curriculum slugs — they are public content structure, not personal data", () => {
    const path = "/curriculum/01-math-foundations/02-vectors-matrices-operations";
    expect(normalizeAnalyticsPathname(path)).toBe(path);
  });
});

describe("redactAnalyticsEvent — opt-out", () => {
  it("drops every event when the user opted out", () => {
    expect(redactAnalyticsEvent(pageview(`${ORIGIN}/curriculum`), true)).toBeNull();
    expect(redactAnalyticsEvent(pageview(`${ORIGIN}/`), true)).toBeNull();
  });
});

describe("redactAnalyticsEvent — fail-closed exception handling", () => {
  it("drops malformed URLs instead of transmitting them", () => {
    expect(redactAnalyticsEvent(pageview("not-a-valid-url"), false)).toBeNull();
    expect(redactAnalyticsEvent(pageview(""), false)).toBeNull();
  });

  it("drops events with missing url", () => {
    const broken = { type: "pageview" } as BeforeSendEvent;
    expect(redactAnalyticsEvent(broken, false)).toBeNull();
  });

  it("never throws on unexpected input shapes", () => {
    expect(() =>
      redactAnalyticsEvent(null as unknown as BeforeSendEvent, false)
    ).not.toThrow();
    expect(redactAnalyticsEvent(null as unknown as BeforeSendEvent, false)).toBeNull();
    expect(
      redactAnalyticsEvent(undefined as unknown as BeforeSendEvent, false)
    ).toBeNull();
  });
});

describe("readAnalyticsOptOut", () => {
  function storageWith(value: string | null): Pick<Storage, "getItem"> {
    return { getItem: () => value };
  }

  it("returns true when the opt-out flag is set", () => {
    expect(readAnalyticsOptOut(storageWith("1"))).toBe(true);
    expect(readAnalyticsOptOut(storageWith("true"))).toBe(true);
  });

  it("returns false when no flag is stored", () => {
    expect(readAnalyticsOptOut(storageWith(null))).toBe(false);
  });

  it("fails closed when storage is inaccessible", () => {
    const throwing: Pick<Storage, "getItem"> = {
      getItem: () => {
        throw new Error("SecurityError: access denied");
      },
    };
    expect(readAnalyticsOptOut(throwing)).toBe(true);
  });

  it("fails closed when no storage object exists", () => {
    expect(readAnalyticsOptOut(undefined)).toBe(true);
  });

  it("uses the documented va-disable key", () => {
    let askedKey = "";
    const probe: Pick<Storage, "getItem"> = {
      getItem: (key: string) => {
        askedKey = key;
        return null;
      },
    };
    readAnalyticsOptOut(probe);
    expect(askedKey).toBe(ANALYTICS_OPT_OUT_KEY);
    expect(ANALYTICS_OPT_OUT_KEY).toBe("va-disable");
  });
});

describe("percent-encoded identifiers in dynamic paths", () => {
  const encode = (path: string) => pageview(`https://example.com${path}`);

  it("redacts percent-encoded portfolio usernames", () => {
    const event = redactAnalyticsEvent(encode("/portfolio/jane%2Edoe"), false);
    expect(event?.url).toBe("https://example.com/portfolio/~username");
    expect(event?.url).not.toContain("jane");
    expect(event?.url).not.toContain("%2E");
  });

  it("redacts usernames containing encoded slashes", () => {
    // %2F stays percent-encoded in URL pathname parsing, so the segment is
    // still one path segment and must be fully replaced.
    const event = redactAnalyticsEvent(encode("/portfolio/a%2Fb"), false);
    expect(event?.url).toBe("https://example.com/portfolio/~username");
    expect(event?.url).not.toContain("%2F");
  });

  it("redacts mixed-case and doubly-encoded portfolio segments", () => {
    const event = redactAnalyticsEvent(encode("/portfolio/%2541dmin"), false);
    expect(event?.url).toBe("https://example.com/portfolio/~username");
    expect(event?.url).not.toContain("dmin");
  });

  it("does not over-redact paths merely containing the prefix as a substring", () => {
    const event = redactAnalyticsEvent(encode("/portfolios/jane"), false);
    expect(event?.url).toBe("https://example.com/portfolios/jane");
  });

  it("normalization is identical for route labels and url paths", () => {
    // The route label (dp field) and url path both pass through the same
    // normalizeAnalyticsPathname before reaching the SDK — regression guard
    // ensuring encoded input can never diverge between the two channels.
    expect(normalizeAnalyticsPathname("/portfolio/jane%2Edoe")).toBe("/portfolio/~username");
    expect(normalizeAnalyticsPathname("/portfolio/a%2Fb")).toBe("/portfolio/~username");
  });
});

describe("in-memory opt-out override", () => {
  afterEach(() => {
    setAnalyticsOptOutMemoryOverride(false);
  });

  it("memory override forces opt-out even when storage has no flag", () => {
    const store = new Map<string, string>();
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
    };
    expect(readAnalyticsOptOut(storage)).toBe(false);
    setAnalyticsOptOutMemoryOverride(true);
    expect(readAnalyticsOptOut(storage)).toBe(true);
  });

  it("memory override takes effect even when storage writes fail", () => {
    // Simulates the write-failure path: setItem throws, nothing persisted,
    // but analytics must still be disabled in memory immediately.
    const storage = {
      getItem: () => null,
    };
    setAnalyticsOptOutMemoryOverride(true);
    expect(readAnalyticsOptOut(storage)).toBe(true);
    const event = redactAnalyticsEvent(
      pageview("https://example.com/dashboard"),
      readAnalyticsOptOut(storage)
    );
    expect(event).toBeNull();
  });

  it("clearing the override falls back to the stored preference", () => {
    const store = new Map<string, string>([[ANALYTICS_OPT_OUT_KEY, "1"]]);
    const storage = {
      getItem: (key: string) => store.get(key) ?? null,
    };
    setAnalyticsOptOutMemoryOverride(true);
    expect(readAnalyticsOptOut(storage)).toBe(true);
    setAnalyticsOptOutMemoryOverride(false);
    expect(readAnalyticsOptOut(storage)).toBe(true); // stored flag still applies
    store.clear();
    expect(readAnalyticsOptOut(storage)).toBe(false);
  });
});
