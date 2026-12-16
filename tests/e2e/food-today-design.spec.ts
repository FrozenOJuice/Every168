import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
async function setup(page: Page) {
  const result = await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Food design",
      email: `food-design-${randomUUID()}@example.com`,
      password: "Synthetic-food-design-password-123",
    },
  });
  expect(result.ok()).toBe(true);
  await page.goto("/food?date=2026-10-23");
}
test("Today gives fibre equal metric emphasis and opens a full workspace target editor", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  await setup(page);
  const summary = page.getByRole("region", {
    name: "Daily nutrition",
    exact: true,
  });
  await expect(summary.getByRole("article")).toHaveCount(5);
  const fibre = summary.getByRole("article", { name: "Fibre", exact: true }),
    protein = summary.getByRole("article", { name: "Protein", exact: true });
  await expect(fibre).toContainText("0 g");
  const appearance = async (selector: typeof fibre) =>
    selector.locator(".food-consumed strong").evaluate((e) => {
      const s = getComputedStyle(e);
      return { font: s.fontSize, weight: s.fontWeight, color: s.color };
    });
  expect(await appearance(fibre)).toEqual(await appearance(protein));
  const p = await protein.boundingBox(),
    f = await fibre.boundingBox();
  expect(p).not.toBeNull();
  expect(f).not.toBeNull();
  if (info.project.name === "desktop") expect(f!.y).toBe(p!.y);
  else expect(f!.y).toBeGreaterThan(p!.y);
  await page
    .getByRole("link", { name: "Edit nutrition targets", exact: true })
    .click();
  await expect(page).toHaveURL(/view=targets&date=2026-10-23/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const editor = page.getByRole("region", {
    name: "Nutrition targets",
    exact: true,
  });
  await expect(editor.getByRole("article")).toHaveCount(5);
  expect(
    await editor.getByRole("article").locator("h3").allTextContents(),
  ).toEqual(["Calories", "Protein", "Carbohydrates", "Fat", "Fibre"]);
  await expect(
    editor.getByText(
      "Choose your daily targets. Leave a field blank to track without a target.",
    ),
  ).toHaveCount(0);
  await expect(editor.getByLabel("Fibre (g)", { exact: true })).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Food navigation", exact: true })
      .getByRole("link", { name: "Diary", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(page).toHaveTitle("Every168");
  const actions = editor.locator(".form-footer");
  const cancel = await actions
    .getByRole("button", { name: "Cancel", exact: true })
    .boundingBox();
  const save = await actions
    .getByRole("button", { name: "Save nutrition targets", exact: true })
    .boundingBox();
  const formWidth = (await editor.locator("form").boundingBox())!.width;
  expect(cancel!.x).toBeLessThan(save!.x);
  expect(cancel!.width).toBeCloseTo(save!.width, 0);
  expect(cancel!.width + save!.width + 8).toBeCloseTo(formWidth, 0);
  expect(formWidth).toBeCloseTo((await editor.boundingBox())!.width, 0);
  expect(await editor.evaluate((e) => getComputedStyle(e).gap)).toBe("16px");

  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("food-targets-workspace.png"),
    fullPage: info.project.name !== "phone",
  });
  await editor.getByLabel("Protein (g)", { exact: true }).fill("120");
  await page
    .getByRole("navigation", { name: "Food navigation", exact: true })
    .getByRole("link", { name: "Meals", exact: true })
    .click();
  let confirm = page.getByRole("dialog", {
    name: "Discard changes?",
    exact: true,
  });
  await confirm
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  await expect(editor.getByLabel("Protein (g)", { exact: true })).toHaveValue(
    "120",
  );
  await editor.getByRole("button", { name: "Cancel", exact: true }).click();
  confirm = page.getByRole("dialog", { name: "Discard changes?", exact: true });
  await confirm
    .getByRole("button", { name: "Discard changes", exact: true })
    .click();
  await expect(page).toHaveURL(/view=day&date=2026-10-23/);
  expect(
    (await (await page.request.get("/api/v1/nutrition-goals")).json()).proteinG,
  ).toBeNull();
  await page
    .getByRole("link", { name: "Edit nutrition targets", exact: true })
    .click();
  await editor.getByLabel("Calories (kcal)", { exact: true }).fill("2100");
  await editor.getByLabel("Fibre (g)", { exact: true }).fill("25");
  await editor
    .getByRole("button", { name: "Save nutrition targets", exact: true })
    .click();
  await expect(summary).toContainText("Target 2,100 kcal");
  await expect(fibre).toContainText("Target 25 g");
  await expect(fibre.getByRole("progressbar")).toHaveAttribute("max", "25");
  expect(
    (await (await page.request.get("/api/v1/nutrition-goals")).json()).fiberG,
  ).toBe(25);
  await expect(page).toHaveURL(/view=day&date=2026-10-23/);
  await page.evaluate(() => {
    (document.activeElement as HTMLElement)?.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({
    path: info.outputPath("food-today-metrics.png"),
    fullPage: info.project.name !== "phone",
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page
    .getByRole("link", { name: "Edit nutrition targets", exact: true })
    .click();
  await expect(editor.getByLabel("Fibre (g)", { exact: true })).toHaveValue(
    "25",
  );
  await editor.getByLabel("Fibre (g)", { exact: true }).fill("");
  await editor
    .getByRole("button", { name: "Save nutrition targets", exact: true })
    .click();
  await expect(fibre).not.toContainText("Target");
  await expect(fibre.getByRole("progressbar")).toHaveCount(0);
});
test("partial fibre stays visible and background target refresh cannot replace the editor revision", async ({
  page,
}) => {
  await setup(page);
  for (const food of [
    {
      name: "Known nutrition",
      servingAmount: 1,
      servingUnit: "serving",
      calories: 100,
      fiberG: 3,
      fatG: 0,
    },
    { name: "Unknown nutrition", servingAmount: 1, servingUnit: "serving" },
  ]) {
    const result = await page.request.post("/api/v1/food-entries/quick", {
      headers: {
        Origin: "http://localhost:3100",
        "Idempotency-Key": randomUUID(),
      },
      data: { food, quantity: 1, consumedAt: "2026-10-23T12:00:00Z" },
    });
    expect(result.status()).toBe(201);
  }
  await page.reload();
  const fibre = page.getByRole("article", { name: "Fibre", exact: true });
  await expect(fibre.locator("strong")).toHaveText("3+");
  await expect(fibre).toContainText("Partial known total");
  await page
    .getByRole("link", { name: "Edit nutrition targets", exact: true })
    .click();
  const editor = page.getByRole("region", {
    name: "Nutrition targets",
    exact: true,
  });
  await editor.getByLabel("Protein (g)", { exact: true }).fill("120");
  await editor.getByLabel("Fibre (g)", { exact: true }).fill("25");
  const preview = editor.getByRole("article", { name: "Fibre", exact: true });
  await expect(preview.locator("strong")).toHaveText("3+");
  await expect(preview.getByRole("progressbar")).toHaveAttribute("max", "25");
  await expect(preview).not.toContainText("remaining");
  const outside = await page.request.put("/api/v1/nutrition-goals", {
    headers: {
      Origin: "http://localhost:3100",
      "Idempotency-Key": randomUUID(),
      "If-Match": '"1"',
    },
    data: { calories: 2300 },
  });
  expect(outside.status()).toBe(200);
  await page.clock.install();
  await page.clock.fastForward(31000);
  const refresh = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/v1/nutrition-goals") &&
      r.request().method() === "GET",
  );
  await page.evaluate(() =>
    window.dispatchEvent(new Event("visibilitychange")),
  );
  expect((await (await refresh).json()).version).toBe(2);
  await expect(editor.getByLabel("Protein (g)", { exact: true })).toHaveValue(
    "120",
  );
  const rejected = page.waitForResponse(
    (r) =>
      r.url().endsWith("/api/v1/nutrition-goals") &&
      r.request().method() === "PUT",
  );
  await editor
    .getByRole("button", { name: "Save nutrition targets", exact: true })
    .click();
  const response = await rejected;
  expect(response.status()).toBe(409);
  expect(response.request().headers()["if-match"]).toBe('"1"');
  await expect(
    editor.getByRole("button", {
      name: "Reload latest (discard edits)",
      exact: true,
    }),
  ).toBeVisible();
  expect(
    (await (await page.request.get("/api/v1/nutrition-goals")).json()).calories,
  ).toBe(2300);
});

test("logs a quick entry and repeats its snapshot on the selected diary date", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  await setup(page);
  const diary = page.getByRole("navigation", { name: "Food navigation" });
  const tabs = await diary
    .getByRole("link")
    .evaluateAll((links) => links.map((l) => l.getBoundingClientRect().top));
  expect(new Set(tabs).size).toBe(1);
  await page.getByRole("button", { name: "Log food", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Log food", exact: true });
  await dialog
    .getByRole("button", { name: "Quick entry", exact: true })
    .click();
  await dialog.getByLabel("Food name", { exact: true }).fill("Toast");
  await dialog.getByLabel("Calories eaten (kcal, optional)").fill("90");
  await dialog.getByRole("button", { name: "Log and add another" }).click();
  await expect(dialog.getByRole("status")).toContainText("Toast logged");
  await dialog.getByRole("button", { name: "Use Toast", exact: true }).click();
  await expect(dialog.getByLabel("Eaten at")).toHaveValue(/^2026-10-23T/);
  await dialog.getByRole("button", { name: "Log food", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("article", { name: "Calories", exact: true }),
  ).toContainText("180");
  await expect(
    page.getByRole("heading", { name: "Toast", exact: true }),
  ).toHaveCount(2);
});
