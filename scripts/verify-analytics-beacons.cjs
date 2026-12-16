// Analytics beacon verification harness — reproducible network evidence for
// the Vercel Web Analytics privacy pipeline.
//
// Why this exists: the production tracker script refuses to initialize in
// automation-detected browsers (`navigator.webdriver` / headless UA), so
// ordinary Playwright runs silently produce zero beacons. This harness
// launches Chromium without automation flags, injects the REAL production
// tracker script (fetched from the live deployment) via route interception,
// and captures actual POST bodies to the same-origin `/_vercel/insights/view`
// endpoint — the exact wire format real visitors produce.
//
// Usage:
//   node scripts/verify-analytics-beacons.cjs [baseUrl]
// Default baseUrl: http://localhost:3311 (serve the production build there
// with the disposable E2E secret). Requires playwright/.auth/state.json for
// the authenticated-navigation scenario.
//
// Exit code 0 = all assertions pass; 1 = at least one failure.

const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const BASE = process.argv[2] || "http://localhost:3311";
const SCRIPT_CACHE = path.join(__dirname, ".insights-script-cache.js");
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

let failures = 0;
function check(label, cond, detail) {
  const mark = cond ? "PASS" : "FAIL";
  if (!cond) failures += 1;
  console.log(`  [${mark}] ${label}${detail ? " — " + detail : ""}`);
}

async function trackerScript() {
  if (fs.existsSync(SCRIPT_CACHE)) return fs.readFileSync(SCRIPT_CACHE, "utf8");
  const res = await fetch("https://ai-engineer-os-inky.vercel.app/_vercel/insights/script.js");
  if (!res.ok) throw new Error("could not fetch production tracker script");
  const body = await res.text();
  fs.writeFileSync(SCRIPT_CACHE, body);
  return body;
}

async function newWatchPage(browser, opts = {}) {
  const ctx = await browser.newContext({ userAgent: UA, storageState: opts.storageState });
  const page = await ctx.newPage();
  const beacons = [];
  const scriptRequests = [];
  const script = await trackerScript();
  await page.route("**/_vercel/insights/script.js", (route) => {
    scriptRequests.push(route.request().url());
    route.fulfill({ status: 200, contentType: "application/javascript", body: script });
  });
  await page.route("**/_vercel/insights/view", (route) => {
    beacons.push(JSON.parse(route.request().postData() || "{}"));
    route.fulfill({ status: 204, body: "" });
  });
  if (opts.optedOut) {
    await page.addInitScript(() => {
      try {
        localStorage.setItem("va-disable", "1");
      } catch {}
    });
  }
  return { ctx, page, beacons, scriptRequests };
}

function urls(beacons) {
  return beacons.map((b) => ({ o: b.o, dp: b.dp }));
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    args: ["--disable-blink-features=AutomationControlled"],
  });
  console.log(`verifying analytics beacons against ${BASE}\n`);

  // ---------- Scenario A: anonymous landing, exactly one clean beacon
  {
    const { ctx, page, beacons, scriptRequests } = await newWatchPage(browser);
    await page.goto(`${BASE}/?callbackUrl=%2Fsecret&token=abc123#frag`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(5000);
    console.log("A. anonymous landing with sensitive query/fragment");
    check("tracker script requested", scriptRequests.length === 1);
    check("exactly one beacon", beacons.length === 1, `${beacons.length} fired`);
    if (beacons[0]) {
      const u = new URL(beacons[0].o);
      check("beacon url has no query", u.search === "", beacons[0].o);
      check("beacon url has no hash", u.hash === "");
      check("no sensitive values anywhere in body", !JSON.stringify(beacons[0]).match(/abc123|callbackUrl|secret/));
      check("route label present and clean", beacons[0].dp === "/", `dp=${beacons[0].dp}`);
    }
    await ctx.close();
  }

  // ---------- Scenario B: encoded portfolio username normalized in both channels
  {
    const { ctx, page, beacons } = await newWatchPage(browser);
    await page.goto(`${BASE}/portfolio/jane%2Edoe`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(4500);
    console.log("B. percent-encoded portfolio username");
    check("one beacon for the visit", beacons.length === 1, `${beacons.length}`);
    if (beacons[0]) {
      check("url normalized", beacons[0].o.endsWith("/portfolio/~username"), beacons[0].o);
      check("route label normalized", beacons[0].dp === "/portfolio/~username", `dp=${beacons[0].dp}`);
      check("no encoded residue", !JSON.stringify(beacons[0]).match(/jane|%2E/i));
    }
    await ctx.close();
  }

  // ---------- Scenario C: private routes never measured
  {
    const { ctx, page, beacons } = await newWatchPage(browser);
    await page.goto(`${BASE}/settings`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(4000);
    await page.goto(`${BASE}/onboarding`, { waitUntil: "domcontentloaded" }).catch(() => {});
    await page.waitForTimeout(3500);
    console.log("C. private routes (/settings, /onboarding)");
    check("zero beacons for private routes", beacons.length === 0, `${beacons.length} fired`);
    await ctx.close();
  }

  // ---------- Scenario D: opted-out browser — no script, no events
  {
    const { ctx, page, beacons, scriptRequests } = await newWatchPage(browser, { optedOut: true });
    await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(4500);
    console.log("D. opted-out browser");
    check("tracker script never requested", scriptRequests.length === 0, `${scriptRequests.length} requests`);
    check("zero beacons", beacons.length === 0);
    await ctx.close();
  }

  // ---------- Scenario E: authenticated client-side navigation, no duplicates
  {
    const statePath = "playwright/.auth/state.json";
    if (!fs.existsSync(statePath)) {
      console.log("E. skipped — no stored e2e auth state");
    } else {
      const { ctx, page, beacons } = await newWatchPage(browser, { storageState: statePath });
      await page.goto(`${BASE}/curriculum`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(5000);
      console.log("E. authenticated client-side navigation");
      const initial = beacons.length;
      check("initial curriculum pageview counted", initial === 1, `${initial}`);
      const link = page.locator('a[href^="/curriculum/"]').first();
      if ((await link.count()) > 0) {
        const href = await link.getAttribute("href");
        await link.click();
        await page.waitForTimeout(5000);
        const afterNav = beacons.length;
        check("client-side navigation counted", afterNav === initial + 1, `${afterNav - initial} new beacon(s)`);
        check("no duplicate pageviews", afterNav <= initial + 1, `${afterNav - initial}`);
        if (beacons[afterNav - 1] && afterNav > initial) {
          const last = beacons[afterNav - 1];
          console.log(`  nav target ${href} -> dp=${last.dp} o=${last.o}`);
          check("navigation beacon matches target", last.o.includes((href || "/").split("?")[0]));
        }
        const link2 = page.locator('a[href^="/curriculum"]').first();
        if ((await link2.count()) > 0) {
          await link2.click();
          await page.waitForTimeout(5000);
          check("second navigation counted once", beacons.length === afterNav + 1, `${beacons.length - afterNav} new`);
        }
      } else {
        check("curriculum link found for navigation test", false, "no a[href^=/curriculum/] on page");
      }
      console.log("  all beacons:", JSON.stringify(urls(beacons)));
      await ctx.close();
    }
  }

  await browser.close();
  console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
  process.exit(failures === 0 ? 0 : 1);
})();
