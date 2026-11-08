import { drag } from "./helpers/reorder";
import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const headers = () => ({
  Origin: "http://localhost:3100",
  "Idempotency-Key": randomUUID(),
});
async function setup(page: Page) {
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Meal flow",
          email: `meal-flow-${randomUUID()}@example.com`,
          password: "Synthetic-meal-flow-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  const food = await (
    await page.request.post("/api/v1/foods", {
      headers: headers(),
      data: {
        name: "Flow rice",
        servingAmount: 100,
        servingUnit: "g",
        calories: 100,
      },
    })
  ).json();
  const meal = await (
    await page.request.post("/api/v1/food-preparations", {
      headers: headers(),
      data: {
        name: "Flow side",
        kind: "meal",
        ingredients: [{ foodId: food.id, quantity: 1 }],
      },
    })
  ).json();
  await page.goto("/food/meals/new?date=2026-11-07");
  return meal;
}
async function upload(page: Page) {
  const data = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 100;
    canvas.height = 60;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "green";
    ctx.fillRect(0, 0, 100, 60);
    return canvas.toDataURL("image/png").split(",")[1]!;
  });
  await page.getByLabel("Meal photo", { exact: true }).setInputFiles({
    name: "meal.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  });
  await expect(
    page.getByRole("button", { name: "Change photo", exact: true }),
  ).toBeEnabled();
}
test("meal creation uses one ingredient search, private photos and optional ordered preparation steps", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  await setup(page);
  const creator = page.getByRole("region", {
    name: "Create meal",
    exact: true,
  });
  await creator.getByLabel("Meal name", { exact: true }).fill("Rice dinner");
  await expect(
    creator.getByRole("button", {
      name: /^(Add recipe|Remove recipe|Use saved meal)$/,
    }),
  ).toHaveCount(0);
  const addPhoto = creator.getByRole("button", {
    name: "Add photo",
    exact: true,
  });
  expect((await addPhoto.boundingBox())!.height).toBeLessThanOrEqual(112);
  const chooser = page.waitForEvent("filechooser");
  await addPhoto.focus();
  await addPhoto.press("Enter");
  const fileChooser = await chooser;
  await fileChooser.setFiles([]);
  const drop = await page.evaluateHandle(() => {
    const data = new DataTransfer();
    data.items.add(
      new File(["invalid"], "invalid.svg", { type: "image/svg+xml" }),
    );
    return data;
  });
  await addPhoto.dispatchEvent("dragenter", { dataTransfer: drop });
  await expect(addPhoto).toHaveAttribute("data-dragging", "true");
  await addPhoto.dispatchEvent("drop", { dataTransfer: drop });
  await expect(creator.getByRole("alert")).toContainText("Choose a JPEG");
  await expect(addPhoto).not.toHaveAttribute("data-dragging", "true");
  await drop.dispose();
  const validDrop = await page.evaluateHandle(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 20;
    canvas.height = 20;
    canvas.getContext("2d")!.fillRect(0, 0, 20, 20);
    const bytes = Uint8Array.from(
      atob(canvas.toDataURL("image/png").split(",")[1]!),
      (c) => c.charCodeAt(0),
    );
    const data = new DataTransfer();
    data.items.add(new File([bytes], "meal.png", { type: "image/png" }));
    return data;
  });
  await addPhoto.dispatchEvent("drop", { dataTransfer: validDrop });
  await expect(
    creator.getByRole("button", { name: "Change photo", exact: true }),
  ).toBeEnabled();
  await validDrop.dispose();
  expect(
    (await creator
      .getByRole("button", { name: "Change photo", exact: true })
      .boundingBox())!.height,
  ).toBeLessThanOrEqual(112);
  await creator.getByLabel("Meal photo", { exact: true }).setInputFiles({
    name: "bad.svg",
    mimeType: "image/svg+xml",
    buffer: Buffer.from("<svg/>"),
  });
  await expect(creator.getByRole("alert")).toContainText("Choose a JPEG");
  await expect(
    creator.getByRole("img", { name: "Photo of your meal" }),
  ).toBeVisible();
  await upload(page);
  await creator
    .getByRole("button", { name: "Add ingredient", exact: true })
    .click();
  const picker = creator.getByRole("region", {
    name: "Add ingredients",
    exact: true,
  });
  await expect(picker.getByRole("searchbox")).toBeFocused();
  await expect(creator.getByLabel("Meal name", { exact: true })).toBeVisible();
  await expect(
    creator.getByRole("heading", { name: "Ingredients", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/food\/meals\/new/);
  await page.screenshot({
    path: info.outputPath("inline-ingredient-picker.png"),
    fullPage: true,
  });

  await picker.getByRole("button", { name: /^Flow rice.*100 g/ }).click();
  await creator
    .getByLabel("Servings of Flow rice · 100 g", { exact: true })
    .fill("2");
  await creator
    .getByRole("button", { name: "Add ingredient", exact: true })
    .click();
  await picker.getByRole("button", { name: /^Flow side.*1 serving/ }).click();
  const preparation = creator.getByRole("region", {
    name: "Preparation",
    exact: true,
  });
  expect(
    (await preparation
      .getByLabel("Makes (portions)", { exact: true })
      .boundingBox())!.width,
  ).toBeLessThanOrEqual(100);
  await expect(
    creator
      .getByRole("region", { name: "Ingredients", exact: true })
      .getByLabel("Makes (portions)", { exact: true }),
  ).toHaveCount(0);
  await creator.getByLabel("Makes (portions)", { exact: true }).fill("600");
  await expect(
    creator.getByRole("button", { name: "Double batch", exact: true }),
  ).toBeDisabled();
  await creator.getByLabel("Makes (portions)", { exact: true }).fill("2");
  await creator
    .getByLabel("Servings of Flow rice · 100 g", { exact: true })
    .fill("600");
  await expect(
    creator.getByRole("button", { name: "Double batch", exact: true }),
  ).toBeDisabled();
  await creator
    .getByLabel("Servings of Flow rice · 100 g", { exact: true })
    .fill("2");
  const firstStep = creator.getByLabel("Step 1", { exact: true });
  await expect(firstStep).toHaveAttribute("rows", "1");
  expect((await firstStep.boundingBox())!.height).toBe(44);
  await firstStep.fill("Mix.");
  const spacing = await firstStep.evaluate((field) => {
    const style = getComputedStyle(field);
    const top = parseFloat(style.borderTopWidth) + parseFloat(style.paddingTop);
    return {
      top,
      bottom:
        field.getBoundingClientRect().height -
        top -
        parseFloat(style.lineHeight),
    };
  });
  expect(Math.abs(spacing.top - spacing.bottom)).toBeLessThan(1);
  const addStepBox = (await creator
    .getByRole("button", { name: "Add step", exact: true })
    .boundingBox())!;
  expect(
    Math.abs(addStepBox.x - (await firstStep.boundingBox())!.x),
  ).toBeLessThan(1);
  await expect(
    creator.getByRole("button", { name: /Step \d+ actions/ }),
  ).toHaveCount(0);
  await creator
    .getByLabel("Step 1", { exact: true })
    .fill("Cook the rice.\n\nStir gently.");
  await creator.getByRole("button", { name: "Add step", exact: true }).click();
  await expect(creator.getByLabel("Step 2", { exact: true })).toBeFocused();
  await creator
    .getByLabel("Step 2", { exact: true })
    .fill("Serve with the side.");
  expect(
    (await creator.getByLabel("Step 2", { exact: true }).boundingBox())!.height,
  ).toBeLessThanOrEqual(80);

  for (const index of [1, 2]) {
    const input = (await creator
      .getByLabel(`Step ${index}`, { exact: true })
      .boundingBox())!;
    for (const name of [`Reorder step ${index}`, `Delete step ${index}`]) {
      const control = (await creator
        .getByRole("button", { name, exact: true })
        .boundingBox())!;
      expect(Math.abs(control.height - input.height)).toBeLessThan(1);
      expect(Math.abs(control.y - input.y)).toBeLessThan(1);
    }
  }
  expect(
    (await creator.getByLabel("Step 1", { exact: true }).boundingBox())!.height,
  ).toBeGreaterThan(44);
  const stepHandle = (index: number) =>
    creator.getByRole("button", { name: `Reorder step ${index}`, exact: true });
  await drag(
    page,
    stepHandle(2),
    stepHandle(1),
    info.project.name === "phone",
    true,
  );
  await expect(creator.getByLabel("Step 1", { exact: true })).toHaveValue(
    "Cook the rice.\n\nStir gently.",
  );
  await drag(page, stepHandle(2), stepHandle(1), info.project.name === "phone");
  await expect(creator.getByLabel("Step 1", { exact: true })).toHaveValue(
    "Serve with the side.",
  );
  await expect(stepHandle(1)).toBeFocused();
  await stepHandle(1).press("ArrowDown");
  await expect(creator.getByLabel("Step 1", { exact: true })).toHaveValue(
    "Cook the rice.\n\nStir gently.",
  );
  await expect(stepHandle(2)).toBeFocused();
  await creator
    .getByRole("button", { name: "Delete step 2", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await expect(creator.getByLabel("Step 2", { exact: true })).toHaveValue(
    "Serve with the side.",
  );
  await creator.getByRole("button", { name: "Add step", exact: true }).click();
  await creator.getByLabel("Step 3", { exact: true }).fill("A temporary step.");
  await creator
    .getByRole("button", { name: "Delete step 3", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove", exact: true })
    .click();
  await expect(creator.getByLabel("Step 3", { exact: true })).toHaveCount(0);
  await expect(creator.getByLabel("Step 2", { exact: true })).toBeFocused();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("meal-preparation.png"),
    fullPage: true,
  });
  await creator
    .getByLabel("Meal name", { exact: true })
    .scrollIntoViewIfNeeded();
  await page.screenshot({
    path: info.outputPath("meal-ingredients.png"),
    fullPage: true,
  });
  await creator
    .getByRole("button", { name: "Double batch", exact: true })
    .click();
  await expect(
    preparation.getByLabel("Makes (portions)", { exact: true }),
  ).toHaveValue("4");
  await expect(
    creator.getByLabel("Servings of Flow rice · 100 g", { exact: true }),
  ).toHaveValue("4");
  await expect(
    creator.getByLabel("Servings of Flow side · 1 serving", { exact: true }),
  ).toHaveValue("2");
  await creator.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(page).toHaveURL(/view=meals&date=2026-11-07/);
  const saved = (
    await (
      await page.request.get("/api/v1/foods?kind=meal&search=Rice dinner")
    ).json()
  ).items[0];
  expect(saved).toMatchObject({
    calories: 150,
    hasPhoto: true,
    recipe: {
      instructions: "Cook the rice.\n\nStir gently.\n\nServe with the side.",
      yieldServings: 4,
    },
  });
  expect(
    saved.ingredients.map(
      (ingredient: { quantity: number }) => ingredient.quantity,
    ),
  ).toEqual([4, 2]);
  expect(saved).not.toHaveProperty("photo");
  const card = page
    .locator(".food-library-grid article")
    .filter({ hasText: "Rice dinner" });
  await expect(card.getByRole("img")).toBeVisible();
  expect(
    await card
      .getByRole("img")
      .evaluate((e) => (e as HTMLImageElement).naturalWidth),
  ).toBeGreaterThan(0);
  await card.getByRole("button", { name: "Edit", exact: true }).click();
  await expect(page.getByLabel("Step 1", { exact: true })).toHaveValue(
    "Cook the rice.\n\nStir gently.",
  );
  await expect(page.getByLabel("Step 2", { exact: true })).toHaveValue(
    "Serve with the side.",
  );
  await page.getByRole("button", { name: "Remove photo", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove", exact: true })
    .click();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(card).toBeVisible();
  await expect(card.getByRole("img")).toHaveCount(0);
  expect(
    (await page.request.get(`/api/v1/foods/${saved.id}/photo`)).status(),
  ).toBe(404);
});
test("a photo and recipe survive exact save recovery after a committed response is lost and the page refreshes", async ({
  page,
}) => {
  await setup(page);
  await page.getByLabel("Meal name", { exact: true }).fill("Recovered dinner");
  await upload(page);
  await page
    .getByRole("button", { name: "Add ingredient", exact: true })
    .click();
  await page.getByRole("button", { name: /^Flow rice.*100 g/ }).click();
  await page.getByLabel("Step 1", { exact: true }).fill("Cook gently.");
  const attempts: { key: string | undefined; body: string | null }[] = [];
  await page.route("**/api/v1/food-preparations", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    attempts.push({
      key: route.request().headers()["idempotency-key"],
      body: route.request().postData(),
    });
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    if (attempts.length === 1) await route.abort();
    else await route.fulfill({ response });
  });
  await page.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Retry save", exact: true }),
  ).toBeVisible();
  const workspace = page.locator(".food-workspace");
  const beforeReload = await workspace.boundingBox();
  await page.reload();
  const recovery = page.getByRole("alert", { name: "Food save recovery" });
  await expect(recovery).toBeVisible();
  expect(
    await page
      .locator(".save-feedback-stack")
      .evaluate((e) => getComputedStyle(e).position),
  ).toBe("fixed");
  const afterReload = await workspace.boundingBox();
  expect(afterReload!.y).toBeCloseTo(beforeReload!.y, 0);
  expect(afterReload!.height).toBeCloseTo(beforeReload!.height, 0);
  await page
    .getByRole("button", { name: "Retry saved change", exact: true })
    .click();
  await expect(page).toHaveURL(/view=meals/);
  expect(attempts).toHaveLength(2);
  expect(attempts[0]).toEqual(attempts[1]);
  const meals = (
    await (
      await page.request.get("/api/v1/foods?kind=meal&search=Recovered dinner")
    ).json()
  ).items;
  expect(meals).toHaveLength(1);
  expect(meals[0]).toMatchObject({
    hasPhoto: true,
    recipe: { instructions: "Cook gently." },
  });
  expect(
    (await page.request.get(`/api/v1/foods/${meals[0].id}/photo`)).status(),
  ).toBe(200);
});

test("ingredients reorder with workout handles and replace the selected row without changing recorded meals", async ({
  page,
}, info) => {
  const reactWarnings: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().includes('unique "key"'))
      reactWarnings.push(message.text());
  });
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  const registration = await page.request.post("/api/__test/register", {
    headers: headers(),
    data: {
      name: "Ingredient rows",
      email: `ingredients-${randomUUID()}@example.com`,
      password: "Synthetic-ingredient-password-123",
    },
  });
  expect(registration.ok()).toBe(true);
  const foods = [];
  for (const [i, name] of [
    "Alpha grain",
    "Beta beans",
    "Gamma greens",
  ].entries()) {
    const response = await page.request.post("/api/v1/foods", {
      headers: headers(),
      data: {
        name,
        servingAmount: 100,
        servingUnit: "g",
        calories: (i + 1) * 10,
      },
    });
    expect(response.ok()).toBe(true);
    foods.push(await response.json());
  }
  const response = await page.request.post("/api/v1/food-preparations", {
    headers: headers(),
    data: {
      name: "Replaceable meal",
      kind: "meal",
      ingredients: foods.map((food, i) => ({
        foodId: food.id,
        quantity: i + 2,
      })),
    },
  });
  expect(response.ok()).toBe(true);
  const original = await response.json();
  const log = await page.request.post("/api/v1/food-entries", {
    headers: headers(),
    data: {
      foodId: original.id,
      foodVersion: original.version,
      quantity: 1,
      mealType: "other",
      consumedAt: "2026-11-07T12:00:00.000Z",
    },
  });
  expect(log.ok()).toBe(true);
  const recorded = await log.json();
  await page.goto(`/food/meals/${original.id}/edit?date=2026-11-07`);
  const editor = page.getByRole("region", { name: "Edit meal", exact: true });
  const rows = editor.locator(".food-ingredient-list > [data-reorder-item]");
  const titles = () => rows.locator("h3");
  const handle = (i: number) =>
    editor.getByRole("button", {
      name: `Reorder ingredient ${i}`,
      exact: true,
    });
  await expect(titles()).toHaveText([
    "Alpha grain",
    "Beta beans",
    "Gamma greens",
  ]);
  await expect(
    editor.getByRole("button", { name: "Move up", exact: true }),
  ).toHaveCount(0);
  await drag(page, handle(3), handle(1), info.project.name === "phone", true);
  await expect(titles()).toHaveText([
    "Alpha grain",
    "Beta beans",
    "Gamma greens",
  ]);
  await drag(page, handle(3), handle(1), info.project.name === "phone");
  await expect(titles()).toHaveText([
    "Gamma greens",
    "Alpha grain",
    "Beta beans",
  ]);
  await expect(rows.nth(0).locator("input")).toHaveValue("4");
  await expect(rows.nth(1).locator("input")).toHaveValue("2");
  await expect(rows.nth(2).locator("input")).toHaveValue("3");
  await expect(handle(1)).toBeFocused();
  await handle(1).press("ArrowDown");
  await expect(titles()).toHaveText([
    "Alpha grain",
    "Gamma greens",
    "Beta beans",
  ]);
  await expect(handle(2)).toBeFocused();
  await handle(2).press("ArrowUp");
  await expect(titles()).toHaveText([
    "Gamma greens",
    "Alpha grain",
    "Beta beans",
  ]);
  const replace = editor.getByRole("button", {
    name: "Replace ingredient 2",
    exact: true,
  });
  await replace.click();
  let picker = editor.getByRole("region", {
    name: "Replace ingredient",
    exact: true,
  });
  await expect(picker).toContainText("Replace Alpha grain");
  await picker
    .getByRole("button", { name: "Close ingredient search", exact: true })
    .click();
  await expect(replace).toBeFocused();
  await expect(titles()).toHaveText([
    "Gamma greens",
    "Alpha grain",
    "Beta beans",
  ]);
  await replace.click();
  // The replacement follows the same ingredient identity even if it moves while search is open.
  await handle(2).press("ArrowDown");
  await expect(titles()).toHaveText([
    "Gamma greens",
    "Beta beans",
    "Alpha grain",
  ]);
  await picker.getByRole("searchbox").fill("cheese souffle");
  await picker
    .getByRole("button", { name: "Add Cheese souffle", exact: true })
    .click();
  await expect(rows).toHaveCount(3);
  await expect(titles()).toHaveText([
    "Gamma greens",
    "Beta beans",
    "Cheese souffle",
  ]);
  await expect(rows.nth(2).locator("input")).toHaveValue("100");
  await expect(rows.nth(2).locator("input")).toBeFocused();
  await editor
    .getByRole("button", { name: "Unit for ingredient 3", exact: true })
    .click();
  await page.getByRole("menuitemradio", { name: /^250 ml \(/ }).click();
  await rows.nth(2).locator("input").fill("2");
  await editor
    .getByRole("button", { name: "Replace ingredient 1", exact: true })
    .click();
  picker = editor.getByRole("region", {
    name: "Replace ingredient",
    exact: true,
  });
  await picker.getByRole("searchbox").fill("Alpha grain");
  await picker.getByRole("button", { name: /^Alpha grain.*100 g/ }).click();
  await expect(titles()).toHaveText([
    "Alpha grain",
    "Beta beans",
    "Cheese souffle",
  ]);
  await expect(rows.nth(0).locator("input")).toHaveValue("1");
  await expect(rows.nth(1).locator("input")).toHaveValue("3");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await rows.nth(0).scrollIntoViewIfNeeded();
  await page.screenshot({
    path: info.outputPath("ingredient-cards.png"),
    fullPage: false,
  });
  await editor
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(editor).toHaveCount(0);
  const saved = await (
    await page.request.get(`/api/v1/foods/${original.id}`)
  ).json();
  expect(
    saved.ingredients.map((ingredient: { name: string }) => ingredient.name),
  ).toEqual(["Alpha grain", "Beta beans", "Cheese souffle"]);
  expect(saved.ingredients[0]).toMatchObject({
    foodId: foods[0].id,
    catalogueId: null,
    quantity: 1,
  });
  expect(saved.ingredients[1]).toMatchObject({
    foodId: foods[1].id,
    quantity: 3,
  });
  expect(saved.ingredients[2]).toMatchObject({
    foodId: null,
    quantity: 2.0076,
    source: { code: "2" },
  });
  const entries = await (
    await page.request.get("/api/v1/food-entries?date=2026-11-07")
  ).json();
  const history = entries.items.find(
    (entry: { id: string }) => entry.id === recorded.id,
  );
  expect(reactWarnings).toEqual([]);
  expect(history.caloriesSnapshot).toBe(200);
  expect(
    history.ingredientsSnapshot.map(
      (ingredient: { name: string }) => ingredient.name,
    ),
  ).toEqual(["Alpha grain", "Beta beans", "Gamma greens"]);
});
