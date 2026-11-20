import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("custom nutrition labels support additional nutrients, snapshots and partial daily totals", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  const origin = "http://localhost:3100";
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: { Origin: origin },
        data: {
          name: "Nutrition author",
          email: `nutrition-${randomUUID()}@example.com`,
          password: "Synthetic-nutrition-author-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/food/foods/new?date=2026-11-07");
  const create = page.getByRole("region", { name: "Create food", exact: true });
  await expect(
    create.getByLabel("Brand (optional)", { exact: true }),
  ).toBeHidden();
  await create
    .getByLabel("Food name", { exact: true })
    .fill("Nutrition label food");
  await create.getByLabel("Calories (kcal)", { exact: true }).fill("200");
  await create
    .getByRole("button", { name: "Add nutrient", exact: true })
    .click();
  const picker = create.getByRole("region", {
    name: "Add nutrients",
    exact: true,
  });
  await picker
    .getByRole("searchbox", { name: "Search nutrients", exact: true })
    .fill("sodium");
  await picker.getByRole("button", { name: /^Sodium/ }).click();
  await create.getByLabel("Sodium (mg)", { exact: true }).fill("120");
  await picker.getByRole("searchbox").fill("vitamin C");
  await picker.getByRole("button", { name: /^Vitamin C / }).click();
  await create.getByLabel("Vitamin C (mg)", { exact: true }).fill("0");
  await picker.getByRole("searchbox").fill("iron");
  await picker.getByRole("button", { name: /^Iron / }).click();
  await create.getByLabel("Iron (mg)", { exact: true }).fill("2");
  await create
    .getByRole("button", { name: "Remove Iron", exact: true })
    .click();
  await expect(create.getByLabel("Iron (mg)", { exact: true })).toHaveCount(0);
  await create
    .getByRole("button", { name: "Done adding nutrients", exact: true })
    .click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("nutrition-label-editor.png"),
  });
  await create
    .getByRole("button", { name: "Create food", exact: true })
    .click();
  await page
    .getByLabel("Search foods", { exact: true })
    .fill("Nutrition label food");
  await page
    .getByRole("link", { name: "Nutrition label food", exact: true })
    .click();
  const details = page.getByRole("region", {
    name: "Food details",
    exact: true,
  });
  await details.getByText("Full nutrition", { exact: true }).click();
  const full = details.locator(".full-nutrition");
  await expect(
    full.getByRole("group", { name: "Minerals", exact: true }),
  ).toContainText("Sodium120 mg");
  await expect(
    full.getByRole("group", { name: "Vitamins", exact: true }),
  ).toContainText("Vitamin C0 mg");
  await details.getByLabel("Amount", { exact: true }).fill("50");
  await expect(full).toContainText("Sodium60 mg");
  await details.getByRole("button", { name: "Log food", exact: true }).click();
  const log = page.getByRole("dialog", { name: "Log food", exact: true });
  await log.getByText("Full nutrition", { exact: true }).click();
  await expect(log.locator(".full-nutrition")).toContainText("Sodium60 mg");
  await log.getByRole("button", { name: "Log food", exact: true }).click();
  const daily = page.getByRole("region", {
    name: "Daily nutrition",
    exact: true,
  });
  await daily.getByText("Full nutrition", { exact: true }).click();
  await expect(daily.locator(".full-nutrition")).toContainText("Sodium60 mg");
  const food = (
    await (await page.request.get("/api/v1/foods?kind=food")).json()
  ).items[0];
  const changed = await page.request.put(`/api/v1/foods/${food.id}`, {
    headers: {
      Origin: origin,
      "If-Match": `"${food.version}"`,
      "Idempotency-Key": randomUUID(),
    },
    data: {
      name: food.name,
      servingAmount: 100,
      servingUnit: "g",
      calories: 200,
      additionalNutrients: { sodiumMg: 999 },
    },
  });
  expect(changed.ok()).toBe(true);
  expect(
    (
      await page.request.post("/api/v1/food-entries/quick", {
        headers: { Origin: origin, "Idempotency-Key": randomUUID() },
        data: {
          quantity: 1,
          consumedAt: "2026-11-07T12:00:00Z",
          food: {
            name: "Unknown extras",
            servingAmount: 1,
            servingUnit: "item",
            calories: 50,
          },
        },
      })
    ).ok(),
  ).toBe(true);
  await page.reload();
  await daily.getByText("Full nutrition", { exact: true }).click();
  await expect(daily.locator(".full-nutrition")).toContainText(
    "Sodium60 mg1 entry unknown · partial total",
  );
  const recorded = page
    .locator(".food-entry-list > li")
    .filter({
      has: page.getByRole("heading", { name: food.name, exact: true }),
    })
    .getByText("Recorded nutrition and portions", { exact: true });
  await recorded.click();
  const recordedDetails = recorded.locator("..");
  await expect(recordedDetails.locator("details")).toHaveCount(0);
  await expect(
    recordedDetails.getByRole("group", { name: "Minerals" }),
  ).toContainText("Sodium60 mg");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: info.outputPath("daily-full-nutrition.png") });
  await page.goto(`/food/foods/${food.id}/edit?date=2026-11-07`);
  await expect(page.getByLabel("Sodium (mg)", { exact: true })).toHaveValue(
    "999",
  );
});

test("CNF full nutrition scales through meal creation and logging", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: { Origin: "http://localhost:3100" },
        data: {
          name: "Catalogue nutrition",
          email: `catalogue-nutrition-${randomUUID()}@example.com`,
          password: "Synthetic-catalogue-nutrition-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  const catalogue = (
    await (
      await page.request.get("/api/v1/food-catalogue?search=cheese%20souffle")
    ).json()
  ).items[0];
  const sodium = catalogue.additionalNutrients.sodiumMg;
  expect(sodium).toBeGreaterThan(0);
  await page.goto(`/food/catalogue/${catalogue.id}?date=2026-11-07`);
  await page.getByLabel("Amount", { exact: true }).fill("200");
  await page.getByRole("button", { name: "Add to meal", exact: true }).click();
  await page
    .getByRole("link", { name: "Create new meal", exact: true })
    .click();
  const meal = page.getByRole("region", { name: "Create meal", exact: true });
  await meal
    .getByLabel("Meal name", { exact: true })
    .fill("Complete catalogue meal");
  await meal.getByLabel("Makes (portions)", { exact: true }).fill("2");
  const preview = meal.getByRole("region", {
    name: "Nutrition preview",
    exact: true,
  });
  await preview.getByText("Full nutrition", { exact: true }).click();
  await expect(preview.locator(".full-nutrition")).toContainText("Sodium");
  await meal.getByRole("button", { name: "Save meal", exact: true }).click();
  const saved = (
    await (await page.request.get("/api/v1/foods?kind=meal")).json()
  ).items[0];
  expect(saved.additionalNutrients.sodiumMg).toBeCloseTo(sodium);
  await page
    .getByRole("link", { name: "Complete catalogue meal", exact: true })
    .click();
  const details = page.getByRole("region", {
    name: "Meal details",
    exact: true,
  });
  await details.getByText("Full nutrition", { exact: true }).click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await details.getByRole("button", { name: "Log meal", exact: true }).click();
  const log = page.getByRole("dialog", { name: "Log food", exact: true });
  await log.getByRole("button", { name: "Log food", exact: true }).click();
  const entry = (await (await page.request.get("/api/v1/food-entries")).json())
    .items[0];
  expect(entry.additionalNutrientsSnapshot.sodiumMg).toBeCloseTo(sodium);
});
