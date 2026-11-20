import { randomUUID } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
async function setup(page: Page) {
  const response = await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Foods library",
      email: `foods-library-${randomUUID()}@example.com`,
      password: "Synthetic-foods-library-password-123",
    },
  });
  expect(response.ok()).toBe(true);
  await page.goto("/food?view=foods&date=2026-11-07");
}
test("compact previews open read-only food details and preserve the library context", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  await setup(page);
  const cards = page.locator(".foods-library-card");
  await expect(cards).toHaveCount(20);
  await expect(
    cards.getByRole("button", { name: /^(Log food|Add to meal|Archive)$/ }),
  ).toHaveCount(0);
  await expect(cards.locator("details, dl")).toHaveCount(0);
  await page.screenshot({ path: info.outputPath("foods-previews.png") });
  await page.getByLabel("Food source", { exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Catalogue", exact: true })
    .click();
  await page.getByLabel("Search foods", { exact: true }).fill("cheese souffle");
  const card = cards.filter({
    has: page.getByRole("heading", { name: "Cheese souffle", exact: true }),
  });
  await expect(card).toContainText("204 kcal");
  await expect(card).toContainText("per 100 g");
  await card
    .getByRole("button", { name: "Favourite Cheese souffle", exact: true })
    .click();
  await expect(
    card.getByRole("button", { name: "Favourite Cheese souffle", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Favourites", exact: true }).click();
  await expect(cards).toHaveCount(1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  // Native links support keyboard activation and direct/reloaded detail URLs.
  await card.getByRole("link", { name: "Cheese souffle", exact: true }).focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/food\/catalogue\//);
  await page.reload();
  const details = page.getByRole("region", {
    name: "Food details",
    exact: true,
  });
  await expect(
    details.getByRole("heading", { name: "Cheese souffle", exact: true }),
  ).toBeVisible();
  await expect(
    details.getByRole("button", { name: "Favourite", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    details.getByRole("region", { name: "Food nutrition", exact: true }),
  ).toContainText("Protein9.5 g");
  await expect(details.getByLabel("Amount", { exact: true })).toHaveValue(
    "100",
  );
  await details
    .getByRole("button", { name: "Food measure", exact: true })
    .click();
  await page
    .getByRole("menuitemradio", { name: "Cup (250 ml)", exact: true })
    .click();
  await details.getByLabel("Amount", { exact: true }).fill("2");
  await expect(
    details.getByRole("region", { name: "Food nutrition", exact: true }),
  ).toContainText("409.6 kcal");
  await expect(details.locator(".food-measure-equivalent")).toHaveCount(0);
  await expect(details.locator(".food-detail-identity")).toHaveCount(0);
  await expect(
    details.getByRole("link", { name: "Edit food", exact: true }),
  ).toHaveCount(0);
  await expect(
    details.getByRole("button", { name: "Archive", exact: true }),
  ).toHaveCount(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("food-details.png"),
    fullPage: info.project.name === "desktop",
  });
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
  await expect(page).toHaveURL(/\/food\/catalogue\/.*date=2026-11-08/);
  await details
    .getByRole("link", { name: "Back to Foods", exact: true })
    .click();
  await expect(page.getByLabel("Search foods", { exact: true })).toHaveValue(
    "cheese souffle",
  );
  await expect(page.getByLabel("Food source", { exact: true })).toHaveText(
    "Catalogue",
  );
  await expect(
    page.getByRole("button", { name: "Favourites", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(cards).toHaveCount(1);
  await card.getByRole("link", { name: "Cheese souffle", exact: true }).click();
  await details
    .getByRole("button", { name: "Food measure", exact: true })
    .click();
  await page
    .getByRole("menuitemradio", { name: "Cup (250 ml)", exact: true })
    .click();
  await details.getByLabel("Amount", { exact: true }).fill("2");
  await details.getByRole("button", { name: "Log food", exact: true }).click();
  const log = page.getByRole("dialog", { name: "Log food", exact: true });
  await expect(log.getByLabel("Amount", { exact: true })).toHaveValue("2");
  await log.getByRole("button", { name: "Measure", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Grams", exact: true }).click();
  await log.getByLabel("Amount", { exact: true }).fill("50");
  await log.getByRole("button", { name: "Log food", exact: true }).click();
  await expect(page).toHaveURL(/view=day&date=2026-11-08/);
  await expect(
    page.getByRole("region", { name: "Daily nutrition", exact: true }),
  ).toContainText("102 kcal");
  expect(
    (await (await page.request.get("/api/v1/foods?kind=food")).json()).items,
  ).toHaveLength(0);
});
test("custom restaurant foods can be edited, archived and added to new or existing meals", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  await setup(page);
  await page.getByRole("link", { name: "Create food", exact: true }).click();
  const create = page.getByRole("region", { name: "Create food", exact: true });
  await create.getByLabel("Food name", { exact: true }).fill("Burger order");
  await expect(
    create.getByRole("region", { name: "Nutrition definition", exact: true }),
  ).toContainText("For 100 g");
  await create.getByLabel("Amount", { exact: true }).fill("0.05");
  await expect(
    create.getByRole("region", { name: "Nutrition definition", exact: true }),
  ).toContainText("For 0.05 g");
  await expect(
    create.getByLabel("Protein (g)", { exact: true }),
  ).toHaveAttribute("placeholder", "Unknown");

  await create.getByText("Food details (optional)", { exact: true }).click();
  await create
    .getByLabel("Brand (optional)", { exact: true })
    .fill("Example brand");
  await create
    .getByLabel("Restaurant (optional)", { exact: true })
    .fill("Corner diner");
  await create.getByLabel("Amount", { exact: true }).fill("1");
  await create.getByLabel("Measure", { exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Items", exact: true }).click();
  await expect(
    create.getByRole("region", { name: "Nutrition definition", exact: true }),
  ).toContainText("For 1 item");
  await create.getByLabel("Calories (kcal)", { exact: true }).fill("450");
  await create.getByLabel("Carbohydrates (g)", { exact: true }).fill("0");
  const nameBox = await create
    .getByLabel("Food name", { exact: true })
    .boundingBox();
  const cancelBox = await create
    .getByRole("button", { name: "Cancel", exact: true })
    .boundingBox();
  const saveBox = await create
    .getByRole("button", { name: "Create food", exact: true })
    .boundingBox();
  expect(Math.abs(nameBox!.x - cancelBox!.x)).toBeLessThan(1);
  expect(
    Math.abs(nameBox!.x + nameBox!.width - saveBox!.x - saveBox!.width),
  ).toBeLessThan(1);
  expect(await create.locator("form").evaluate((el) => el.scrollLeft)).toBe(0);

  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("custom-food-creator.png"),
    fullPage: info.project.name === "desktop",
  });
  await create
    .getByRole("button", { name: "Create food", exact: true })
    .click();
  await expect(page).toHaveURL(/view=foods/);
  const search = page.getByLabel("Search foods", { exact: true });
  await search.fill("Corner diner");
  const cards = page.locator(".foods-library-card");
  await expect(cards).toHaveCount(1);
  await cards.getByRole("link", { name: "Burger order", exact: true }).click();
  const details = page.getByRole("region", {
    name: "Food details",
    exact: true,
  });
  await expect(details).toContainText("ProteinUnknown");
  await expect(details).toContainText("Carbohydrates0 g");
  await details.getByLabel("Amount", { exact: true }).fill("2");
  await expect(details).toContainText("900 kcal");
  await expect(details).toContainText("ProteinUnknown");
  await expect(details).toContainText("Carbohydrates0 g");
  await details.getByLabel("Amount", { exact: true }).fill("");
  await expect(
    details.getByRole("button", { name: "Log food", exact: true }),
  ).toBeDisabled();
  await details.getByLabel("Amount", { exact: true }).fill("1");
  await details.getByRole("link", { name: "Edit food", exact: true }).click();
  const edit = page.getByRole("region", { name: "Edit food", exact: true });
  await expect(
    edit.getByLabel("Restaurant (optional)", { exact: true }),
  ).toHaveValue("Corner diner");
  await edit.getByLabel("Calories (kcal)", { exact: true }).fill("500");
  await edit.getByRole("button", { name: "Save food", exact: true }).click();
  await expect(details).toContainText("500 kcal");
  await details.getByRole("button", { name: "Archive", exact: true }).click();
  await expect(
    details.getByRole("button", { name: "Restore", exact: true }),
  ).toBeVisible();
  await expect(
    details.getByRole("button", { name: "Log food", exact: true }),
  ).toBeDisabled();
  await details
    .getByRole("link", { name: "Back to Foods", exact: true })
    .click();
  await expect(search).toHaveValue("Corner diner");
  await expect(cards).toHaveCount(0);
  await page.getByRole("button", { name: "Archived", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await cards.getByRole("link", { name: "Burger order", exact: true }).click();
  await details.getByRole("button", { name: "Restore", exact: true }).click();
  await expect(
    details.getByRole("button", { name: "Archive", exact: true }),
  ).toBeVisible();
  await details
    .getByRole("button", { name: "Add to meal", exact: true })
    .click();
  await page
    .getByRole("link", { name: "Create new meal", exact: true })
    .click();
  const meal = page.getByRole("region", { name: "Create meal", exact: true });
  await expect(
    meal.getByLabel("Amount of Burger order", { exact: true }),
  ).toHaveValue("1");
  // The prefilled ingredient is an unsaved change even before typing.
  await meal.getByRole("link", { name: "Back to Meals", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Discard changes?", exact: true })
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  await meal.getByLabel("Meal name", { exact: true }).fill("Diner lunch");
  await meal.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(page).toHaveURL(/view=meals/);
  const saved = (
    await (await page.request.get("/api/v1/foods?kind=meal")).json()
  ).items[0];
  expect(saved.ingredients[0]).toMatchObject({
    restaurant: "Corner diner",
    calories: 500,
    quantity: 1,
  });
  await page
    .getByRole("navigation", { name: "Food navigation", exact: true })
    .getByRole("link", { name: "Foods", exact: true })
    .click();
  await search.fill("Corner diner");
  await cards.getByRole("link", { name: "Burger order", exact: true }).click();
  await details
    .getByRole("button", { name: "Add to meal", exact: true })
    .click();
  const chooser = page.getByRole("dialog", {
    name: "Add to meal",
    exact: true,
  });
  await chooser
    .getByLabel("Find a saved meal", { exact: true })
    .fill("Diner lunch");
  await chooser.getByRole("button", { name: /^Diner lunch/ }).click();
  const existing = page.getByRole("region", { name: "Edit meal", exact: true });
  await expect(
    existing.getByRole("region", { name: /^Ingredient \d+$/ }),
  ).toHaveCount(2);
  await existing
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(page).toHaveURL(/view=meals/);
  const updated = await (
    await page.request.get(`/api/v1/foods/${saved.id}`)
  ).json();
  expect(updated.ingredients).toHaveLength(2);
  expect(updated.calories).toBe(1000);
});
test("an uncertain catalogue favourite recovers after reload with the original command", async ({
  page,
}) => {
  await setup(page);
  await page.getByLabel("Search foods", { exact: true }).fill("cheese souffle");
  await page
    .locator(".foods-library-card")
    .getByRole("link", { name: "Cheese souffle", exact: true })
    .click();
  const details = page.getByRole("region", {
    name: "Food details",
    exact: true,
  });
  const attempts: { key: string | undefined; body: string | null }[] = [];
  await page.route("**/api/v1/food-catalogue/*/favourite", async (route) => {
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
          error: { code: "UNAVAILABLE", message: "Response lost" },
        }),
      });
    else await route.fulfill({ response });
  });
  await details.getByRole("button", { name: "Favourite", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Retry same change", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Retry saved change", exact: true })
    .click();
  await expect(
    page.getByRole("alert", { name: "Food save recovery", exact: true }),
  ).toHaveCount(0);
  expect(attempts).toHaveLength(2);
  expect(attempts[0]).toEqual(attempts[1]);
  await expect(page).toHaveURL(/view=foods/);
  await page.getByRole("button", { name: "Favourites", exact: true }).click();
  await expect(page.locator(".foods-library-card")).toHaveCount(1);
  expect(
    (
      await (
        await page.request.get(
          "/api/v1/food-catalogue?browse=true&favourite=true",
        )
      ).json()
    ).items[0],
  ).toMatchObject({ favourite: true, favouriteVersion: 2 });
});

test("catalogue ingredients enter meal drafts with source portions and retain the selected date", async ({
  page,
}, info) => {
  await setup(page);
  await page.getByLabel("Food source", { exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Catalogue", exact: true })
    .click();
  await page.getByLabel("Search foods", { exact: true }).fill("cheese souffle");
  const card = page.locator(".foods-library-card").filter({
    has: page.getByRole("heading", { name: "Cheese souffle", exact: true }),
  });
  await card.getByRole("link", { name: "Cheese souffle", exact: true }).click();
  const foodDetails = page.getByRole("region", {
    name: "Food details",
    exact: true,
  });
  await foodDetails
    .getByRole("button", { name: "Food measure", exact: true })
    .click();
  await page
    .getByRole("menuitemradio", { name: "Cup (250 ml)", exact: true })
    .click();
  await foodDetails.getByLabel("Amount", { exact: true }).fill("2");
  await page
    .getByRole("region", { name: "Food details", exact: true })
    .getByRole("button", { name: "Add to meal", exact: true })
    .click();
  await page
    .getByRole("link", { name: "Create new meal", exact: true })
    .click();
  await expect(page).toHaveURL(/addCatalogue=/);
  const meal = page.getByRole("region", { name: "Create meal", exact: true });
  await meal.getByLabel("Meal name", { exact: true }).fill("Catalogue lunch");
  await expect(
    meal.getByLabel("Amount of Cheese souffle · 100 g", { exact: true }),
  ).toHaveValue("2");
  await meal.getByLabel("Measure for ingredient 1", { exact: true }).click();
  await page.getByRole("menuitemradio", { name: /^Cup \(250 ml\)/ }).click();
  await meal
    .getByLabel("Amount of Cheese souffle · 100 g", { exact: true })
    .fill("2");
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
  await expect(page).toHaveURL(/date=2026-11-08.*addCatalogue=/);
  await expect(meal.getByLabel("Meal name", { exact: true })).toHaveValue(
    "Catalogue lunch",
  );
  await expect(
    meal.getByLabel("Amount of Cheese souffle · 100 g", { exact: true }),
  ).toHaveValue("2");
  await meal.getByRole("button", { name: "Save meal", exact: true }).click();
  await expect(page).toHaveURL(/view=meals&date=2026-11-08/);
  const saved = (
    await (await page.request.get("/api/v1/foods?kind=meal")).json()
  ).items[0];
  expect(saved.ingredients[0]).toMatchObject({
    foodId: null,
    source: { provider: "cnf", code: "2" },
  });
  expect(saved.calories).toBeCloseTo(409.5504);
});

test("Every168 measures keep agave objective and log the entered gram weight", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  await setup(page);
  await page.getByLabel("Search foods", { exact: true }).fill("Agave, dried");
  await page.getByRole("link", { name: "Agave, dried", exact: true }).click();
  const details = page.getByRole("region", {
    name: "Food details",
    exact: true,
  });
  await details
    .getByRole("button", { name: "Food measure", exact: true })
    .click();
  await expect(page.getByRole("menuitemradio")).toHaveCount(2);
  await expect(page.getByRole("menuitemradio")).toContainText([
    "Grams",
    "Ounces",
  ]);
  await page
    .getByRole("menuitemradio", { name: "Ounces", exact: true })
    .click();
  await expect(details.locator(".food-measure-equivalent")).toHaveCount(0);
  await expect(details.locator(".food-detail-identity")).toHaveCount(0);
  await details
    .getByRole("button", { name: "Food measure", exact: true })
    .click();
  await page.getByRole("menuitemradio", { name: "Grams", exact: true }).click();
  await details.getByLabel("Amount", { exact: true }).fill("60");
  await expect(details).toContainText("204.6 kcal");
  await details.getByRole("button", { name: "Log food", exact: true }).click();
  const log = page.getByRole("dialog", { name: "Log food", exact: true });
  await expect(log.getByLabel("Amount", { exact: true })).toHaveValue("60");
  await expect(log.getByLabel("Measure", { exact: true })).toHaveText("Grams");
  await log.getByRole("button", { name: "Log food", exact: true }).click();
  await expect(log).toHaveCount(0);
  const entries = (
    await (await page.request.get("/api/v1/food-entries")).json()
  ).items;
  expect(entries[0].quantity).toBeCloseTo(0.6);
  expect(entries[0].caloriesSnapshot).toBe(341);
  await page.goto("/food?view=foods&date=2026-11-07&search=Egg%2C%20duck");
  await page
    .getByRole("link", { name: "Egg, duck, whole, fresh, raw", exact: true })
    .click();
  await details
    .getByRole("button", { name: "Food measure", exact: true })
    .click();
  await page
    .getByRole("menuitemradio", { name: "Egg (70 g)", exact: true })
    .click();
  await details.getByLabel("Amount", { exact: true }).fill("2");
  await expect(details.locator(".food-measure-caption")).toHaveText(
    "Measure140 g total",
  );
  const amountBox = await details
    .getByLabel("Amount", { exact: true })
    .boundingBox();
  const measureBox = await details
    .getByRole("button", { name: "Food measure", exact: true })
    .boundingBox();
  expect(
    Math.abs(
      amountBox!.y + amountBox!.height - measureBox!.y - measureBox!.height,
    ),
  ).toBeLessThan(1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: info.outputPath("food-measure-caption.png") });
});
