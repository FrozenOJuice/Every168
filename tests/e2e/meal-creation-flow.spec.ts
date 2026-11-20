import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const headers = () => ({
  Origin: "http://localhost:3100",
  "Idempotency-Key": randomUUID(),
});
test("build a meal gradually, link foods to steps and change portions without scaling foods", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Meal author",
          email: `meal-${randomUUID()}@example.com`,
          password: "Synthetic-meal-author-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  for (const name of ["Flow rice", "Flow beans"])
    expect(
      (
        await page.request.post("/api/v1/foods", {
          headers: headers(),
          data: {
            name,
            servingAmount: 100,
            servingUnit: "g",
            calories: 100,
            proteinG: 2,
            carbsG: 20,
            fatG: 0,
          },
        })
      ).ok(),
    ).toBe(true);
  await page.goto("/food/meals/new?date=2026-11-07");
  await page.getByLabel("Meal name", { exact: true }).fill("Dinner idea");
  await expect(
    page.getByRole("button", { name: "Double batch", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Nutrition preview" }),
  ).toContainText("Unknown");
  await expect(
    page.getByRole("textbox", { name: "Step 1", exact: true }),
  ).toHaveValue("");
  await expect(page.locator("details details")).toHaveCount(0);
  expect(
    await page
      .getByLabel("Makes (portions)", { exact: true })
      .evaluate((el) => !!el.closest('[aria-label="Nutrition preview"]')),
  ).toBe(true);
  await page.getByRole("button", { name: "Save meal", exact: true }).click();
  await page.getByRole("link", { name: "Dinner idea", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Meal ingredients" }),
  ).toContainText("No foods added yet");
  await page.getByRole("link", { name: "Edit meal", exact: true }).click();
  await page
    .getByRole("button", { name: "Add ingredient", exact: true })
    .click();
  const picker = page.getByRole("region", {
    name: "Add ingredients",
    exact: true,
  });
  await picker.getByRole("searchbox").fill("Flow");
  await picker.getByRole("button", { name: /^Flow rice/ }).click();
  await expect(picker).toBeVisible();
  await picker.getByRole("button", { name: /^Flow beans/ }).click();
  await expect(
    picker.getByRole("button", { name: "Archived foods", exact: true }),
  ).toHaveCount(0);
  await picker
    .getByRole("button", { name: "Done adding foods", exact: true })
    .click();
  await page.getByLabel("Amount of Flow rice", { exact: true }).fill("400");
  await page.getByLabel("Makes (portions)", { exact: true }).fill("2");
  await expect(
    page.getByRole("region", { name: "Nutrition preview" }),
  ).toContainText("250 kcal");
  await page.getByLabel("Makes (portions)", { exact: true }).fill("4");
  await expect(
    page.getByLabel("Amount of Flow rice", { exact: true }),
  ).toHaveValue("400");
  await expect(
    page.getByRole("region", { name: "Nutrition preview" }),
  ).toContainText("125 kcal");
  await page
    .getByRole("textbox", { name: "Step 1", exact: true })
    .fill("Cook the rice.");
  await page.getByRole("button", { name: "Link foods", exact: true }).click();
  await page
    .getByRole("group", { name: "Foods for step 1" })
    .getByRole("button", { name: "Flow rice", exact: true })
    .click();
  await page.getByRole("button", { name: "Linked foods", exact: true }).click();
  await page.getByRole("button", { name: "Add step", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Step 2", exact: true })
    .fill("Add beans and serve.");
  await page
    .getByRole("button", { name: "Reorder ingredient 1", exact: true })
    .press("ArrowDown");
  await page
    .getByRole("button", { name: "Reorder step 1", exact: true })
    .press("ArrowDown");
  await expect(
    page.getByRole("textbox", { name: "Step 2", exact: true }),
  ).toHaveValue("Cook the rice.");
  await page.screenshot({
    path: info.outputPath("meal-creator.png"),
    fullPage: true,
  });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(page.locator("details details")).toHaveCount(0);
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Meal nutrition" }),
  ).toContainText("125 kcal");
  await page.reload();
  const steps = page
    .getByRole("region", { name: "Meal preparation" })
    .locator("li");
  await expect(steps.nth(1)).toContainText("Cook the rice.");
  await expect(steps.nth(1)).toContainText("Flow rice");
  await page.getByRole("link", { name: "Edit meal", exact: true }).click();
  await page
    .getByRole("region", { name: "Ingredient 2", exact: true })
    .getByRole("button", { name: "Remove ingredient", exact: true })
    .click();
  await expect(page.locator("details details")).toHaveCount(0);
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Meal preparation" }),
  ).not.toContainText("Flow rice");
  await expect(
    page.getByRole("region", { name: "Meal nutrition" }),
  ).toContainText("25 kcal");
});
