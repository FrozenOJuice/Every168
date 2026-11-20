import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { foodView } from "./helpers/food-navigation";
test("Food exposes its five destinations with one shared dated Calendar panel", async ({
  page,
}, info) => {
  await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Food organisation",
      email: `food-org-${randomUUID()}@example.com`,
      password: "Synthetic-food-org-password-123",
    },
  });
  await page.goto("/food?date=2026-10-23");
  const nav = page.getByRole("navigation", {
    name: "Food navigation",
    exact: true,
  });
  await expect(nav.getByRole("link")).toHaveText([
    "Today",
    "Meals",
    "Foods",
    "Groceries",
    "History",
  ]);
  await expect(
    page.getByRole("link", { name: "Planner", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Daily nutrition", exact: true }),
  ).toContainText("0 kcal");
  await foodView(page, "Meals");
  await expect(
    page.getByRole("heading", { name: "Meals", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Create recipe", exact: true }),
  ).toHaveCount(0);
  for (const section of ["Recipes", "Saved Meals"]) {
    await foodView(page, section);
    await expect(page).toHaveURL(/date=2026-10-23/);
  }
  await foodView(page, "History");
  await expect(
    page.getByRole("heading", { name: "History", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "View day", exact: true }).click();
  if (info.project.name !== "desktop")
    await page.getByRole("button", { name: "Day", exact: true }).click();
  const panel =
    info.project.name === "desktop"
      ? page.getByRole("complementary", { name: "Food day panel", exact: true })
      : page.getByRole("dialog", { name: "Your day", exact: true });
  await panel.getByRole("button", { name: "Next day", exact: true }).click();
  await expect(page).toHaveURL(/date=2026-10-24/);
});

test("Meals combines meals with optional recipes and keeps custom foods in search", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  const headers = () => ({
    Origin: "http://localhost:3100",
    "Idempotency-Key": randomUUID(),
  });
  const write = async (path: string, data: object) => {
    const response = await page.request.post(`/api/${path}`, {
      headers: headers(),
      data,
    });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  await write("__test/register", {
    name: "Meals collection",
    email: `meals-${randomUUID()}@example.com`,
    password: "Synthetic-meals-password-123",
  });
  const ingredient = await write("v1/foods", {
    name: "Collection rice",
    servingAmount: 100,
    servingUnit: "g",
    calories: 100,
  });
  const recipe = await write("v1/food-preparations", {
    name: "Weeknight curry",
    kind: "meal",
    ingredients: [{ foodId: ingredient.id, quantity: 2 }],
    recipe: {
      yieldServings: 2,
      instructions: "Cook and divide into two portions.",
    },
  });
  await write("v1/food-preparations", {
    name: "Simple rice meal",
    kind: "meal",
    ingredients: [{ foodId: ingredient.id, quantity: 1 }],
  });
  await write("v1/food-preparations", {
    name: "Curry rice bowl",
    kind: "meal",
    ingredients: [
      { foodId: recipe.id, quantity: 1 },
      { foodId: ingredient.id, quantity: 0.5 },
    ],
  });
  await page.goto("/food?view=meals&date=2026-10-23");
  const cards = page.locator(".food-library-grid > article");
  await expect(cards).toHaveCount(3);
  await expect(
    cards.getByRole("heading", { name: "Weeknight curry", exact: true }),
  ).toBeVisible();
  await expect(
    cards.getByRole("heading", { name: "Collection rice", exact: true }),
  ).toHaveCount(0);
  const search = page.getByLabel("Search meals", { exact: true });
  await search.fill("curry");
  await expect(cards).toHaveCount(2);
  await search.fill("");
  await expect(cards).toHaveCount(3);
  await page
    .getByRole("button", { name: "Favourite Curry rice bowl", exact: true })
    .click();
  await page.getByRole("button", { name: "Favourites", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await page.getByRole("button", { name: "Favourites", exact: true }).click();
  await expect(cards).toHaveCount(3);
  const meal = cards.filter({ hasText: "Simple rice meal" });
  await meal.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(cards).toHaveCount(2);
  await page.getByRole("button", { name: "Archived", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await meal.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(cards).toHaveCount(0);
  await page.getByRole("button", { name: "Archived", exact: true }).click();
  await expect(cards).toHaveCount(3);
  await expect(page).toHaveTitle("Every168");
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.evaluate(() => {
    (document.activeElement as HTMLElement)?.blur();
    window.scrollTo(0, 0);
  });
  await page.screenshot({
    path: info.outputPath("meals-and-recipes.png"),
    fullPage: info.project.name === "desktop",
  });
  await page.getByRole("button", { name: "Has recipe", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await expect(
    cards.getByRole("heading", { name: "Weeknight curry", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Has recipe", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Meal options", exact: true }),
  ).toHaveCount(0);
  await cards
    .filter({ hasText: "Curry rice bowl" })
    .getByRole("button", { name: "Log meal", exact: true })
    .click();
  const log = page.getByRole("dialog", { name: "Log food", exact: true });
  await log.getByLabel("Eaten at", { exact: true }).fill("2026-10-23T12:00");
  await log.getByRole("button", { name: "Log food", exact: true }).click();
  await expect(log).toHaveCount(0);
  await expect(page).toHaveURL(/view=day&date=2026-10-23/);
  await expect(
    page
      .getByRole("region", { name: "Daily nutrition", exact: true })
      .getByRole("article", { name: "Calories", exact: true }),
  ).toContainText("150 kcal");
});

test("a saved meal can gain a recipe later, reuse meals and preserve historical nutrition", async ({
  page,
}, info) => {
  const headers = () => ({
    Origin: "http://localhost:3100",
    "Idempotency-Key": randomUUID(),
  });
  const reg = await page.request.post("/api/__test/register", {
    headers: headers(),
    data: {
      name: "Meal recipe",
      email: `meal-recipe-${randomUUID()}@example.com`,
      password: "Synthetic-meal-recipe-password-123",
    },
  });
  expect(reg.ok()).toBe(true);
  const source = await page.request.post("/api/v1/foods", {
    headers: headers(),
    data: {
      name: "Recipe grain",
      servingAmount: 100,
      servingUnit: "g",
      calories: 100,
    },
  });
  expect(source.ok()).toBe(true);
  await page.goto("/food?view=meals&date=2026-10-23");
  await page.getByRole("link", { name: "Create meal", exact: true }).click();
  const editor = page.getByRole("region", { name: "Create meal", exact: true });
  await editor.getByLabel("Meal name", { exact: true }).fill("Grain pot");
  await editor
    .getByRole("button", { name: "Add ingredient", exact: true })
    .click();
  await editor.getByRole("button", { name: /^Recipe grain.*100 g/ }).click();
  await editor
    .getByLabel("Servings of Recipe grain · 100 g", { exact: true })
    .fill("2");
  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
  const card = page.locator(".food-library-grid article").filter({
    has: page.getByRole("heading", { name: "Grain pot", exact: true }),
  });
  await expect(card).toContainText("200 kcal");
  const first = (
    await (await page.request.get("/api/v1/foods?kind=meal")).json()
  ).items[0];
  expect(first.recipe).toBeNull();
  await card.getByRole("button", { name: "Edit", exact: true }).click();
  const edit = page.getByRole("region", { name: "Edit meal", exact: true });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await edit.getByLabel("Makes (portions)", { exact: true }).fill("2");
  await edit
    .getByLabel("Step 1", { exact: true })
    .fill("Cook and divide into two portions.");
  await edit.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(card).toContainText("100 kcal");
  const attached = await (
    await page.request.get(`/api/v1/foods/${first.id}`)
  ).json();
  expect(attached.id).toBe(first.id);
  expect(attached.recipe.yieldServings).toBe(2);
  await card.getByRole("button", { name: "Log meal", exact: true }).click();
  const log = page.getByRole("dialog", { name: "Log food", exact: true });
  await log.getByLabel("Eaten at", { exact: true }).fill("2026-10-23T12:00");
  await log.getByRole("button", { name: "Log food", exact: true }).click();
  await expect(log).toHaveCount(0);
  await foodView(page, "Meals");
  await card.getByRole("button", { name: "Edit", exact: true }).click();
  await edit.getByLabel("Makes (portions)", { exact: true }).fill("4");
  await edit.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(card).toContainText("50 kcal");
  await page.getByRole("link", { name: "Create meal", exact: true }).click();
  await editor.getByLabel("Meal name", { exact: true }).fill("Grain dinner");
  await editor
    .getByRole("button", { name: "Add ingredient", exact: true })
    .click();
  await editor.getByRole("button", { name: /^Grain pot.*1 serving/ }).click();
  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(
    page
      .locator(".food-library-grid article")
      .filter({ hasText: "Grain dinner" }),
  ).toContainText("50 kcal");
  await card.getByRole("button", { name: "Edit", exact: true }).click();
  await edit.getByLabel("Step 1", { exact: true }).fill("");
  await edit.getByLabel("Makes (portions)", { exact: true }).fill("1");
  await edit.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(card).toContainText("200 kcal");
  await foodView(page, "Today");
  await expect(
    page.getByRole("region", { name: "Daily nutrition", exact: true }),
  ).toContainText("100 kcal");
  await page.screenshot({
    path: info.outputPath("meal-recipe-history.png"),
    fullPage: info.project.name === "desktop",
  });
});

test("meal pages match Fitness spacing, protect drafts and retry uncertain writes once", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  const registered = await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Meal page",
      email: `meal-page-${randomUUID()}@example.com`,
      password: "Synthetic-meal-page-password-123",
    },
  });
  expect(registered.ok()).toBe(true);
  const food = await page.request.post("/api/v1/foods", {
    headers: {
      Origin: "http://localhost:3100",
      "Idempotency-Key": randomUUID(),
    },
    data: {
      name: "Page rice",
      servingAmount: 100,
      servingUnit: "g",
      calories: 100,
    },
  });
  expect(food.ok()).toBe(true);
  await page.goto("/fitness?date=2026-10-23");
  await expect(
    page.getByRole("heading", { name: "My workouts", exact: true }),
  ).toBeVisible();
  const fitnessSpacing = await page
    .locator("#my-workouts .fitness-section-heading")
    .evaluate((element) => ({
      gap: getComputedStyle(element).gap,
      font: getComputedStyle(element.querySelector("h2")!).fontSize,
      gutter: getComputedStyle(element.closest(".fitness-library-host")!)
        .paddingLeft,
    }));
  await page.goto("/food?view=meals&date=2026-10-23");
  const heading = page.locator(".food-library-heading");
  await expect(
    page.getByRole("heading", { name: "Meals", exact: true }),
  ).toBeVisible();
  expect(
    await heading.evaluate((element) => ({
      gap: getComputedStyle(element).gap,
      font: getComputedStyle(element.querySelector("h2")!).fontSize,
      gutter: getComputedStyle(element.closest(".food-content")!).paddingLeft,
    })),
  ).toEqual(fitnessSpacing);
  await expect(page.getByRole("link", { name: /^Manage/ })).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Meal options", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Has recipe", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("meals-spacing.png"),
    fullPage: info.project.name === "desktop",
  });
  await page.getByRole("link", { name: "Create meal", exact: true }).click();
  await expect(page).toHaveURL(/\/food\/meals\/new\?date=2026-10-23$/);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const editor = page.getByRole("region", { name: "Create meal", exact: true });
  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(editor.getByRole("alert").first()).toBeVisible();
  await editor.getByLabel("Meal name", { exact: true }).fill("Page lunch");
  await expect(editor.getByRole("checkbox")).toHaveCount(0);
  await expect(editor.locator("details:not(.notes-editor)")).toHaveCount(0);
  const star = editor.getByRole("button", { name: "Favourite", exact: true });
  await expect(star).toHaveAttribute("aria-pressed", "false");
  await star.focus();
  await page.keyboard.press("Space");
  await expect(star).toHaveAttribute("aria-pressed", "true");
  const notes = editor.getByRole("button", {
    name: "Toggle meal notes",
    exact: true,
  });
  await expect(notes).toHaveAttribute("aria-expanded", "false");
  await notes.click();
  await editor.getByLabel("Meal notes", { exact: true }).fill("Serve warm.");
  await notes.click();
  await notes.click();
  await expect(editor.getByLabel("Meal notes", { exact: true })).toHaveValue(
    "Serve warm.",
  );
  await notes.click();
  await editor
    .getByRole("button", { name: "Add ingredient", exact: true })
    .click();
  await editor.getByRole("button", { name: /Page rice.*100 g/ }).click();
  await editor.getByRole("button", { name: "Cancel", exact: true }).click();
  const discard = page.getByRole("dialog", {
    name: "Discard changes?",
    exact: true,
  });
  await discard
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  await expect(editor.getByLabel("Meal name", { exact: true })).toHaveValue(
    "Page lunch",
  );
  // Date navigation keeps the same page draft rather than returning to Meals.
  if (info.project.name !== "desktop")
    await page.getByRole("button", { name: "Day", exact: true }).click();
  const day =
    info.project.name === "desktop"
      ? page.getByRole("complementary", { name: "Food day panel", exact: true })
      : page.getByRole("dialog", { name: "Your day", exact: true });
  await day.getByRole("button", { name: "Next day", exact: true }).click();
  if (info.project.name !== "desktop")
    await day
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
  await expect(page).toHaveURL(/\/food\/meals\/new\?date=2026-10-24$/);
  await expect(editor.getByLabel("Meal name", { exact: true })).toHaveValue(
    "Page lunch",
  );
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  if (info.project.name === "phone") {
    const footer = await editor.locator(".form-footer").boundingBox();
    const navigation = await page
      .getByRole("navigation", { name: "Main navigation", exact: true })
      .boundingBox();
    expect(footer!.y).toBeGreaterThanOrEqual(0);
    expect(footer!.y + footer!.height).toBeLessThanOrEqual(navigation!.y);
  }
  await page.screenshot({
    path: info.outputPath("meal-page.png"),
    fullPage: info.project.name === "desktop",
  });
  const attempts: { key: string | undefined; body: string | null }[] = [];
  await page.route("**/api/v1/food-preparations", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    attempts.push({
      key: route.request().headers()["idempotency-key"],
      body: route.request().postData(),
    });
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    if (attempts.length === 1)
      await route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: { code: "UNAVAILABLE", message: "Committed response lost" },
        }),
      });
    else await route.fulfill({ response });
  });
  const beforeOverflow = await editor.evaluate((e) => e.scrollWidth);
  const beforeRecovery = await editor.boundingBox();
  const beforeFooter = await editor.locator(".form-footer").boundingBox();
  await editor.getByRole("button", { name: "Save meal", exact: true }).click();
  const retry = editor.getByRole("button", { name: "Retry save", exact: true });
  await expect(retry).toBeVisible();
  await expect(retry).toBeEnabled();
  await expect(
    page.getByRole("alert", { name: "Food save recovery" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Retry saved change" }),
  ).toHaveCount(0);
  await expect(editor.getByLabel("Meal name", { exact: true })).toBeDisabled();
  const afterRecovery = await editor.boundingBox();
  const afterFooter = await editor.locator(".form-footer").boundingBox();
  expect(afterRecovery!.y).toBeCloseTo(beforeRecovery!.y, 0);
  expect(afterRecovery!.height).toBeCloseTo(beforeRecovery!.height, 0);
  expect(afterFooter!.y + afterFooter!.height).toBeCloseTo(
    beforeFooter!.y + beforeFooter!.height,
    0,
  );
  expect(await editor.evaluate((e) => e.scrollWidth)).toBe(beforeOverflow);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(editor.getByRole("alert")).toHaveCount(1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: info.outputPath("meal-save-recovery.png") });
  await page
    .getByRole("navigation", { name: "Food navigation", exact: true })
    .getByRole("link", { name: "Today", exact: true })
    .click();
  await expect(page).toHaveURL(/\/food\/meals\/new/);
  await editor.getByRole("button", { name: "Retry save", exact: true }).click();
  await expect(page).toHaveURL(/view=meals&date=2026-10-24/);
  expect(attempts).toHaveLength(2);
  expect(attempts[0]).toEqual(attempts[1]);
  const records = await (
    await page.request.get("/api/v1/foods?kind=meal")
  ).json();
  expect(records.items).toHaveLength(1);
  expect(records.items[0].favourite).toBe(true);
  expect(records.items[0].notes).toBe("Serve warm.");
  const card = page
    .locator(".food-library-grid article")
    .filter({ hasText: "Page lunch" });
  await card.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp(`/food/meals/${records.items[0].id}/edit\\?date=2026-10-24$`),
  );
  const edit = page.getByRole("region", { name: "Edit meal", exact: true });
  await expect(edit.getByLabel("Meal name", { exact: true })).toHaveValue(
    "Page lunch",
  );
  await page.reload();
  await expect(edit.getByLabel("Meal name", { exact: true })).toHaveValue(
    "Page lunch",
  );
  await expect(
    edit.getByRole("button", { name: "Favourite", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(edit.getByLabel("Meal notes", { exact: true })).toHaveValue(
    "Serve warm.",
  );
  await edit.getByLabel("Meal name", { exact: true }).fill("Unsaved edit");
  await edit.getByRole("link", { name: "Back to Meals", exact: true }).click();
  await discard
    .getByRole("button", { name: "Discard changes", exact: true })
    .click();
  await expect(page).toHaveURL(/view=meals&date=2026-10-24/);
  await expect(card).toBeVisible();
});

test("custom-food creation and editing in ingredient search retains the meal draft and never nests forms", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  const registration = await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Inline food",
      email: `inline-food-${randomUUID()}@example.com`,
      password: "Synthetic-inline-food-password-123",
    },
  });
  expect(registration.ok()).toBe(true);
  await page.goto("/food/meals/new?date=2026-10-23");
  const meal = page.getByRole("region", { name: "Create meal", exact: true });
  await meal.getByLabel("Meal name", { exact: true }).fill("Custom lunch");
  await meal
    .getByRole("button", { name: "Add ingredient", exact: true })
    .click();
  await meal.getByRole("button", { name: "Create food", exact: true }).click();
  const create = page.getByRole("region", { name: "Create food", exact: true });
  await create
    .getByLabel("Food name", { exact: true })
    .fill("Unsaved ingredient");
  expect(await page.locator("form form").count()).toBe(0);
  await create
    .getByRole("button", { name: "Back to meal", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Discard unsaved food changes?", exact: true })
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  await expect(create.getByLabel("Food name", { exact: true })).toHaveValue(
    "Unsaved ingredient",
  );
  await create
    .getByRole("button", { name: "Back to meal", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Discard", exact: true })
    .click();
  await meal
    .getByRole("button", { name: "Close ingredient search", exact: true })
    .click();
  await expect(meal.getByLabel("Meal name", { exact: true })).toHaveValue(
    "Custom lunch",
  );
  await meal
    .getByRole("button", { name: "Add ingredient", exact: true })
    .click();
  await meal.getByRole("button", { name: "Create food", exact: true }).click();
  await create
    .getByLabel("Food name", { exact: true })
    .fill("Custom ingredient");
  await create.getByLabel("Calories (kcal)", { exact: true }).fill("100");
  await create
    .getByRole("button", { name: "Create food", exact: true })
    .click();
  await expect(create).toHaveCount(0);
  await expect(
    meal.getByRole("region", { name: /^Ingredient \d+$/ }),
  ).toHaveCount(1);
  await meal
    .getByLabel("Servings of Custom ingredient · 100 g", { exact: true })
    .fill("2");
  await meal
    .getByRole("button", { name: "Add ingredient", exact: true })
    .click();
  await meal
    .getByRole("button", { name: "Edit food Custom ingredient", exact: true })
    .click();
  const edit = page.getByRole("region", { name: "Edit food", exact: true });
  await edit.getByLabel("Calories (kcal)", { exact: true }).fill("200");
  await edit.getByRole("button", { name: "Save food", exact: true }).click();
  await expect(
    meal.getByLabel("Servings of Custom ingredient · 100 g", { exact: true }),
  ).toHaveValue("2");
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await page.locator("form form").count()).toBe(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await meal.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(
    page
      .locator(".food-library-grid article")
      .filter({ hasText: "Custom lunch" }),
  ).toContainText("400 kcal");
});
