import { test, expect } from "@playwright/test";

test.describe("Curriculum Explorer & Lesson Workspace", () => {
  test("lesson search preserves filtering, limits and literal punctuation", async ({ request }) => {
    const search = await request.get("/api/v1/lessons", { params: { query: "dev environment", phase: "0", limit: "1" } });
    expect(search.ok()).toBeTruthy();
    const body = await search.json();
    expect(body.total).toBe(1);
    expect(body.data[0]).toMatchObject({
      phaseSlug: "00-setup-and-tooling", phaseNumber: 0,
      slug: "01-dev-environment", title: "Dev Environment",
    });
    const punctuation = await request.get("/api/v1/lessons", { params: { query: "%_'", limit: "7" } });
    expect(punctuation.ok()).toBeTruthy();
    expect((await punctuation.json()).data).toEqual([]);
    expect((await request.get("/api/v1/lessons?limit=invalid")).status()).toBe(400);
  });

  test("curriculum browser displays phases and stats", async ({ page }) => {
    await page.goto("/curriculum");
    await expect(page).toHaveTitle(/Curriculum/);
    await expect(page.getByRole("heading", { name: "Curriculum Explorer" })).toBeVisible();

    // Check stats badges scoped to the hero section. On phone viewports the hero
    // stat chips are intentionally hidden (responsive `hidden sm:flex`), so assert
    // attachment rather than visibility there.
    const mobile = (page.viewportSize()?.width ?? 1280) < 640;
    const phases = page.getByText(/^\d+ Phases$/).first();
    const lessons = page.getByText(/^\d+ Lessons$/).first();
    if (mobile) {
      await expect(phases).toBeAttached();
      await expect(lessons).toBeAttached();
    } else {
      await expect(phases).toBeVisible();
      await expect(lessons).toBeVisible();
    }

    // Check phase card
    const phase0 = page.getByText("Phase 00", { exact: false }).first();
    await expect(phase0).toBeVisible();
  });

  test("search filtering filters phases on curriculum page", async ({ page }) => {
    await page.goto("/curriculum");
    const searchInput = page.locator('input[placeholder*="Filter by title, topic"]:visible');
    await expect(searchInput).toBeVisible();

    // Type "Computer" to match Phase 4: Computer Vision
    await searchInput.fill("Computer");
    await expect(page.getByText("Phase 4: Computer Vision", { exact: true })).toBeVisible();
  });

  test("phase detail page loads and shows lessons", async ({ page }) => {
    await page.goto("/curriculum/00-setup-and-tooling");
    await expect(page.locator("h1:visible").first()).toBeVisible();
    await expect(page.getByText(/Phase 00/i).first()).toBeVisible();

    // Independent curriculum attribution notice must be present
    await expect(page.getByText(/Attribution and license details are maintained in the project notices/i)).toBeVisible();

    // Lesson list must be displayed
    await expect(page.getByText(/Lessons/i).first()).toBeVisible();
  });

  test("lesson workspace loads with all 7 tabs and MIT attribution", async ({ page }) => {
    await page.goto("/curriculum/00-setup-and-tooling/01-dev-environment");

    // Header and title
    await expect(
      page.getByRole("heading", { name: "Dev Environment", level: 1 }).first()
    ).toBeVisible();

    // Upstream attribution & license notice
    await expect(page.getByText(/MIT License/i).first()).toBeVisible();

    // Check workspace tabs exist
    await expect(page.getByRole("tab", { name: /Read/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Videos/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: /GitHub/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Practice/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Projects/i })).toBeVisible();
    await expect(page.getByRole("tab", { name: /Notes/i })).toBeVisible();

    // Switch to Notes tab
    await page.getByRole("tab", { name: /Notes/i }).click();
    await expect(page.getByPlaceholder(/Capture your key takeaways/i)).toBeVisible();

    // Switch to Practice tab
    await page.getByRole("tab", { name: /Practice/i }).click();
    await expect(page.getByRole("heading", { name: "Knowledge Check" })).toBeVisible();
  });
});
