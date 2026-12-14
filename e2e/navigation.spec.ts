import { test, expect } from "@playwright/test";

test.describe("Navigation", () => {
  test("home page loads", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/AI Engineer OS/);
    // Home hero heading (site title lives in <title>; the h1 is the marketing headline).
    await expect(page.locator("main h1:visible").first()).toContainText(/AI Engineering/i);
  });

  test("navigate to curriculum via sidebar", async ({ page }) => {
    await page.goto("/curriculum");
    await expect(page).toHaveURL(/.*curriculum/);
    await expect(page.locator("main h1:visible").first()).toContainText("Curriculum");
  });

  test("navigate to resources via sidebar", async ({ page }) => {
    await page.goto("/resources");
    await expect(page).toHaveURL(/.*resources/);
    await expect(page.locator("main h1:visible").first()).toContainText("Resources");
  });

  test("navigate to projects via sidebar", async ({ page }) => {
    await page.goto("/projects");
    await expect(page).toHaveURL(/.*projects/);
    await expect(page.locator("main h1:visible").first()).toContainText("Project Studio");
  });

  test("navigate to dashboard via sidebar", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/.*dashboard/);
    await expect(page.locator("main h1:visible").first()).toContainText("Dashboard");
  });

  test("navigate to settings via sidebar", async ({ page }) => {
    await page.goto("/settings");
    await expect(page).toHaveURL(/.*settings/);
    await expect(page.locator("main h1:visible").first()).toContainText("Settings");
  });

  test("theme toggle works", async ({ page }) => {
    await page.goto("/dashboard");
    const html = page.locator("html");
    const initialTheme = await html.getAttribute("class");

    // WebKit-specific: the button may not be immediately visible due to hydration timing
    await expect(async () => {
      const button = page.locator('button[aria-label*="Switch to"]');
      await expect(button).toBeVisible();
      await button.click();
    }).toPass({ timeout: 30_000 });

    const newTheme = await html.getAttribute("class");

    expect(initialTheme).not.toBe(newTheme);
    await page.reload();
    await expect(html).toHaveClass(newTheme!);
  });

  test("quick search opens a matching lesson using the keyboard", async ({ page }) => {
    await page.goto("/dashboard");
    const trigger = page.getByRole("button", { name: /Quick search|Search workspace/i }).filter({ visible: true }).first();
    await trigger.click();
    const dialog = page.getByRole("dialog", { name: "Search your workspace" });
    await page.keyboard.press("Escape");
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();
    await trigger.click();
    const input = dialog.getByRole("searchbox");
    await input.fill("Dev Environment");
    const result = dialog.getByRole("link", { name: /Dev Environment.*Lesson/ }).first();
    await expect(result).toBeVisible();
    await input.press("ArrowDown");
    await expect(result).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/curriculum\/00-setup-and-tooling\/01-dev-environment$/);
    await expect(page.getByRole("heading", { name: "Dev Environment", level: 1 })).toBeVisible();
  });
});

test.describe("Course entrance", () => {
  test.use({ storageState: { cookies: [], origins: [] } });
  test("guests can explore the course and reach account sign-in", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(/AI engineering/i);
    const saddle = page.getByRole("button", { name: "Saddle", exact: true });
    // The surface switcher is client state. A click issued before hydration is lost,
    // so retry until the press registers; the assertion is unchanged.
    await expect(async () => {
      await saddle.click();
      await expect(saddle).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
    }).toPass({ timeout: 15000 });
    await expect(page.getByText(/surface rises in one direction/)).toBeVisible();
    await page.getByRole("link", { name: "Explore curriculum" }).click();
    await page.getByText("Agent engineering", { exact: true }).click();
    await page.locator("details[open]").getByRole("link", { name: "Open phase" }).click();
    await expect(page.getByRole("heading", { name: "Sign in to continue." })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId("sign-in-google")).toBeEnabled();
  });
});


test.describe("Landscape design", () => {
  test("curriculum depth and flat modes preserve order, filters and expansion", async ({ page }) => {
    await page.goto('/curriculum');
    const list = page.getByRole('list', { name: 'Ordered curriculum phases' });
    await expect(list.locator(':scope > li')).toHaveCount(20);
    await list.locator('summary').first().click();
    await expect(list.getByRole('list', { name: 'Topics' }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Show flat list' }).click();
    await expect(list).toHaveClass(/phase-flat/);
    await page.getByRole('textbox', { name: 'Filter phases' }).fill('Transformers');
    await expect(page.getByRole('status')).toContainText('of 20 phases');
    await expect(list.getByRole('heading', { name: /Transformers/ }).first()).toBeVisible();
  });
  test("settings sections are keyboard operable and keep reset separate", async ({ page }) => {
    await page.goto('/settings');
    await expect(page.getByRole('tab', { name: 'Account', exact: true })).toHaveAttribute('aria-selected', 'true');
    await page.getByRole('tab', { name: 'Account', exact: true }).focus();
    await page.keyboard.press('ArrowRight');
    await expect(page.getByRole('tab', { name: 'Sync', exact: true })).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('sync-status-badge')).toBeVisible();
    await expect(page.getByTestId('reset-local-data')).toHaveCount(0);
    await page.getByRole('tab', { name: 'Data', exact: true }).click();
    await expect(page.getByTestId('reset-local-data')).toBeVisible();
    await page.getByRole('tab', { name: 'Appearance', exact: true }).click();
    await expect(page.getByText('Appearance & Theme', { exact: true })).toBeVisible();
  });
  test("reduced motion uses a static loss surface without a canvas", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await page.getByRole('button', { name: 'Bowl', exact: true }).click();
    await expect(page.getByRole('img', { name: 'bowl loss surface with an amber gradient-descent path.' })).toBeVisible();
    await expect(page.locator('canvas')).toHaveCount(0);
  });
});
