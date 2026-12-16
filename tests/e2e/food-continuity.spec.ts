import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const headers = () => ({
  Origin: "http://localhost:3100",
  "Idempotency-Key": randomUUID(),
});

test("custom quantities stay in native units through logging, corrections, copies and quick entry", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Food continuity",
          email: `continuity-${randomUUID()}@example.com`,
          password: "Synthetic-food-continuity-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  let gramFood: { id: string; version: number } | undefined;
  let gramEntry: { id: string } | undefined;
  for (const [unit, basis, amount, label] of [
    ["g", 100, 250, "Grams"],
    ["ml", 200, 350, "Millilitres"],
    ["item", 1, 2, "Items"],
  ] as const) {
    const response = await page.request.post("/api/v1/foods", {
      headers: headers(),
      data: {
        name: `Native ${unit} food`,
        servingAmount: basis,
        servingUnit: unit,
        calories: 100,
        proteinG: null,
        fatG: 0,
        additionalNutrients: { sodiumMg: 100 },
      },
    });
    expect(response.ok()).toBe(true);
    const food = await response.json();
    await page.goto(`/food/foods/${food.id}?date=2026-11-07`);
    const details = page.getByRole("region", {
      name: "Food details",
      exact: true,
    });
    await details.getByLabel("Amount", { exact: true }).fill(String(amount));
    await expect(details.getByLabel("Measure", { exact: true })).toHaveText(
      label,
    );
    await details
      .getByRole("button", { name: "Log food", exact: true })
      .click();
    const log = page.getByRole("dialog", { name: "Log food", exact: true });
    await expect(log.getByLabel("Amount", { exact: true })).toHaveValue(
      String(amount),
    );
    await expect(log.getByLabel("Measure", { exact: true })).toHaveText(label);
    await expect(
      log.getByRole("region", {
        name: "Nutrition for this entry",
        exact: true,
      }),
    ).toContainText(`${(amount / basis) * 100} kcal`);
    await log.getByRole("button", { name: "Log food", exact: true }).click();
    await expect(log).toHaveCount(0);
    const entries = (
      await (await page.request.get("/api/v1/food-entries")).json()
    ).items;
    const entry = entries.find(
      (entry: { foodId: string }) => entry.foodId === food.id,
    );
    expect(entry.quantity).toBe(amount / basis);
    expect(entry.servingAmountSnapshot).toBe(basis);
    if (unit === "g") {
      gramFood = food;
      gramEntry = entry;
    }
  }
  // Source edits do not alter a correction/copy's recorded unit or basis.
  expect(
    (
      await page.request.put(`/api/v1/foods/${gramFood!.id}`, {
        headers: { ...headers(), "If-Match": `"${gramFood!.version}"` },
        data: {
          name: "Changed source",
          servingAmount: 200,
          servingUnit: "ml",
          calories: 999,
        },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/food?view=day&date=2026-11-07");
  const row = page.locator(".food-entry-list > li").filter({
    has: page.getByRole("heading", { name: "Native g food", exact: true }),
  });
  await row.getByRole("button", { name: "Edit entry", exact: true }).click();
  const edit = page.getByRole("dialog", {
    name: "Edit food entry",
    exact: true,
  });
  await expect(edit.getByLabel("Amount", { exact: true })).toHaveValue("250");
  await expect(edit.getByLabel("Measure", { exact: true })).toHaveText("Grams");
  await edit.getByLabel("Amount", { exact: true }).fill("300");
  await expect(
    edit.getByRole("region", { name: "Nutrition for this entry", exact: true }),
  ).toContainText("300 kcal");
  await edit.getByRole("button", { name: "Save entry", exact: true }).click();
  await expect(edit).toHaveCount(0);
  expect(
    (
      await (
        await page.request.get(`/api/v1/food-entries/${gramEntry!.id}`)
      ).json()
    ).quantity,
  ).toBe(3);
  await row.getByRole("button", { name: "Copy entry", exact: true }).click();
  const copy = page.getByRole("dialog", {
    name: "Copy food entry",
    exact: true,
  });
  await expect(copy.getByLabel("Amount", { exact: true })).toHaveValue("300");
  await expect(copy.getByLabel("Measure", { exact: true })).toHaveText("Grams");
  await copy.getByLabel("Amount", { exact: true }).fill("50");
  await copy.getByRole("button", { name: "Log food", exact: true }).click();
  await expect(copy).toHaveCount(0);
  await page.getByRole("button", { name: "Log food", exact: true }).click();
  const quick = page.getByRole("dialog", { name: "Log food", exact: true });
  await quick.getByRole("button", { name: "Quick entry", exact: true }).click();
  await quick
    .getByLabel("Food name", { exact: true })
    .fill("Quick native food");
  await quick
    .getByRole("button", { name: "Enter nutrition from a label" })
    .click();
  await quick.getByLabel("Nutrition measure", { exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Grams", exact: true }).click();
  await quick.getByLabel("Nutrition amount", { exact: true }).fill("100");
  await quick.getByLabel("Calories (kcal)", { exact: true }).fill("100");
  await expect(quick.getByLabel("Amount", { exact: true })).toHaveValue("100");
  await quick.getByLabel("Amount", { exact: true }).fill("250");
  await expect(quick.getByLabel("Measure", { exact: true })).toHaveText(
    "Grams",
  );
  await expect(
    quick.getByRole("region", {
      name: "Nutrition for this entry",
      exact: true,
    }),
  ).toContainText("250 kcal");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: info.outputPath("native-quantity-log.png") });
  await quick.getByRole("button", { name: "Log food", exact: true }).click();
  await expect(quick).toHaveCount(0);
});

test("food and meal details share the same calorie, macro and full-nutrition hierarchy", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Details hierarchy",
          email: `hierarchy-${randomUUID()}@example.com`,
          password: "Synthetic-food-hierarchy-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  const food = await (
    await page.request.post("/api/v1/foods", {
      headers: headers(),
      data: {
        name: "Hierarchy food",
        servingAmount: 100,
        servingUnit: "g",
        calories: 100,
        proteinG: 5,
        carbsG: 20,
        fatG: 0,
        fiberG: null,
        additionalNutrients: { sodiumMg: 10 },
      },
    })
  ).json();
  const meal = await (
    await page.request.post("/api/v1/food-preparations", {
      headers: headers(),
      data: {
        name: "Hierarchy meal",
        kind: "meal",
        ingredients: [{ foodId: food.id, quantity: 2 }],
        recipe: { yieldServings: 2 },
      },
    })
  ).json();
  let baseline: { padding: string; calorie: string; macro: string } | undefined;
  for (const [kind, id, label] of [
    ["foods", food.id, "Food nutrition"],
    ["meals", meal.id, "Meal nutrition"],
  ] as const) {
    await page.goto(`/food/${kind}/${id}?date=2026-11-07`);
    const facts = page.getByRole("region", { name: label, exact: true });
    await expect(facts.locator(".food-facts-grid")).toContainText(
      "Calories100 kcalProtein5 gCarbohydrates20 gFat0 gFibreUnknown",
    );
    const styles = await facts.evaluate((el) => ({
      padding: getComputedStyle(el).padding,
      calorie: getComputedStyle(el.querySelector(".food-facts-grid dd")!)
        .fontSize,
      macro: getComputedStyle(el.querySelectorAll(".food-facts-grid dd")[1]!)
        .fontSize,
    }));
    if (baseline) expect(styles).toEqual(baseline);
    else baseline = styles;
    await facts.getByText("Full nutrition", { exact: true }).click();
    await expect(facts.locator(".full-nutrition")).toContainText("Sodium10 mg");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.screenshot({
      path: info.outputPath(`${kind}-nutrition-hierarchy.png`),
    });
  }
});
