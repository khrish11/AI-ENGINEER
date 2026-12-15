import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const routes = [
  "/",
  "/curriculum",
  "/curriculum/00-setup-and-tooling/01-dev-environment",
  "/roadmap",
  "/projects/gradient-descent-visualizer",
  "/practice",
  "/analytics",
  "/settings",
  "/settings/portfolio",
];

async function waitForCoreContent(page: import("@playwright/test").Page, route: string) {
  await expect(page.getByRole("main")).toBeVisible();
  if (route === "/curriculum") {
    await expect(page.getByRole("heading", { name: "Curriculum Explorer" })).toBeVisible();
    await expect(page.getByText("Phase 00", { exact: false }).first()).toBeVisible();
  } else if (route === "/roadmap") {
    await expect(page.getByRole("heading", { name: "Your Roadmap" })).toBeVisible();
    await expect(page.getByText("Loading your roadmap…")).toHaveCount(0);
  } else if (route === "/analytics") {
    await expect(page.getByRole("heading", { name: "Analytics", exact: true })).toBeVisible();
    await expect(page.locator("main [aria-busy='true']")).toHaveCount(0);
  } else if (route === "/settings") {
    await expect(page.getByRole("heading", { name: "Settings", exact: true })).toBeVisible();
  } else {
    await expect(page.getByRole("main").getByRole("heading", { level: 1 }).first()).toBeVisible();
  }
}

test.describe("Accessibility", () => {
  test.describe.configure({ timeout: 180_000 });
  test("critical and serious violations are absent on core routes", async ({ page }) => {
    for (const route of routes) {
      await page.goto(route);
      await waitForCoreContent(page, route);
      const results = await new AxeBuilder({ page }).analyze();
      const blocking = results.violations.filter((violation) =>
        violation.impact === "critical" || violation.impact === "serious"
      );
      expect(blocking, `${route} has blocking accessibility violations`).toEqual([]);
    }
  });

  // The default theme is dark. Routes rendered inside PageLayout expose the
  // theme toggle, so verify the light theme too where it is applicable.
  test("critical and serious violations are absent in the light theme", async ({ page }) => {
    // Persist the preference before each document hydrates. Clicking the toggle
    // during the first hydration can race Zustand's asynchronous rehydration.
    await page.addInitScript(() => {
      window.localStorage.setItem(
        "ai-engineer-os:appearance",
        JSON.stringify({ state: { theme: "light" }, version: 0 }),
      );
    });
    const pageLayoutRoutes = routes.filter(
      (route) => route !== "/" && route !== "/settings/portfolio"
    );
    for (const route of pageLayoutRoutes) {
      await page.goto(route);
      await waitForCoreContent(page, route);
      await expect(page.locator("html.light")).toBeAttached();
      const results = await new AxeBuilder({ page }).analyze();
      const blocking = results.violations.filter((violation) =>
        violation.impact === "critical" || violation.impact === "serious"
      );
      expect(blocking, `${route} (light theme) has blocking accessibility violations`).toEqual([]);
    }
  });

  test("keyboard focus and form labels remain usable", async ({ page }) => {
    await page.goto("/settings/portfolio");
    await page.keyboard.press("Tab");
    // WebKit does not support the :focus CSS pseudo-class through Playwright's
    // locator engine; read document.activeElement directly so the check is
    // engine-agnostic (the first Tab lands on the skip-to-content link).
    const focusedText = await page.evaluate(() => document.activeElement?.textContent ?? "");
    expect(focusedText.trim()).not.toBe("");
    await expect(page.getByRole("main")).toBeVisible();
    await expect(page.getByRole("textbox", { name: /display name/i })).toBeVisible();
  });
});
