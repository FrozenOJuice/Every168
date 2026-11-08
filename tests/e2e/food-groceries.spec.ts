import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("generates groceries, recovers saves and manages a shopping checklist", async ({
  page,
}, info) => {
  await page.setViewportSize(
    info.project.name === "phone"
      ? { width: 320, height: 740 }
      : { width: 1440, height: 900 },
  );
  const headers = () => ({
    Origin: "http://localhost:3100",
    "Idempotency-Key": randomUUID(),
  });
  const register = await page.request.post("/api/__test/register", {
    headers: headers(),
    data: {
      name: "Food planner",
      email: `planner-${randomUUID()}@example.com`,
      password: "Synthetic-planner-password-123",
    },
  });
  expect(register.ok()).toBe(true);
  await page.request.get("/api/v1/me");
  await page.request.put("/api/v1/preferences", {
    headers: { ...headers(), "If-Match": '"1"' },
    data: {
      timezone: "America/Edmonton",
      weekStartsOn: 1,
      weightUnit: "kg",
      distanceUnit: "km",
    },
  });
  const food = await (
    await page.request.post("/api/v1/foods", {
      headers: headers(),
      data: {
        name: "Planner rice",
        servingAmount: 100,
        servingUnit: "g",
        calories: 200,
        fatG: 0,
      },
    })
  ).json();
  const savedMealResponse = await page.request.post(
    "/api/v1/food-preparations",
    {
      headers: headers(),
      data: {
        kind: "meal",
        name: "Rice bowl",
        ingredients: [{ foodId: food.id, quantity: 1 }],
      },
    },
  );

  const savedMeal = await savedMealResponse.json();
  await page.request.post("/api/v1/meal-plans", {
    headers: headers(),
    data: {
      foodId: savedMeal.id,
      scheduledAt: "2026-11-02T18:00:00Z",
      quantity: 2,
      repeat: {
        timezone: "America/Edmonton",
        startDate: "2026-11-02",
        untilDate: "2026-11-03",
        startMinute: 720,
        frequency: "daily",
        interval: 1,
        weekdays: [1],
      },
    },
  });
  await page.goto("/food?view=groceries&date=2026-11-04");
  await expect(page.getByText("No grocery lists yet.")).toBeVisible();
  await page
    .getByRole("button", { name: "From planned meals", exact: true })
    .click();
  await page.getByLabel("List name", { exact: true }).fill("Weekly shopping");
  await page.getByLabel("From", { exact: true }).fill("2026-11-02");
  await page.getByLabel("Through", { exact: true }).fill("2026-11-03");
  let lost = true;
  await page.route("**/api/v1/grocery-lists/from-plans", async (route) => {
    if (lost) {
      lost = false;
      await route.fetch();
      await route.abort("failed");
    } else await route.continue();
  });
  await page
    .getByRole("button", { name: "Generate list", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Retry save", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Retry saved change", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Weekly shopping", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(/groceryId=[a-f0-9-]+/);
  const items = page.getByRole("region", { name: "Grocery list", exact: true });
  await expect(items).toContainText("400 g");
  expect(
    (await (await page.request.get("/api/v1/grocery-lists")).json()).items,
  ).toHaveLength(1);
  let lostCheck = true;
  await page.route("**/api/v1/grocery-lists/*", async (route) => {
    if (route.request().method() === "PUT" && lostCheck) {
      lostCheck = false;
      await route.fetch();
      await route.abort("failed");
    } else await route.continue();
  });
  await items
    .getByRole("button", {
      name: "Mark Planner rice as picked up",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", { name: "Retry same change", exact: true })
    .click();
  await expect(
    items.getByRole("button", {
      name: "Mark Planner rice as needed",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(items).toContainText("1 of 1 picked up");
  await items.getByRole("button", { name: "Add item", exact: true }).click();
  let dialog = page.getByRole("dialog", {
    name: "Add grocery item",
    exact: true,
  });
  await dialog.getByLabel("Item name", { exact: true }).fill("Dish soap");
  await dialog.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(items).toContainText("Dish soap");
  await items
    .getByRole("button", { name: "Edit Dish soap", exact: true })
    .click();
  dialog = page.getByRole("dialog", { name: "Edit grocery item", exact: true });
  await dialog.getByLabel("Quantity (optional)", { exact: true }).fill("2");
  await dialog
    .getByLabel("Unit or size (optional)", { exact: true })
    .fill("bottles");
  await dialog.getByRole("button", { name: "Save item", exact: true }).click();
  await expect(items).toContainText("2 bottles");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect(
    await page
      .getByRole("navigation", { name: "Food navigation" })
      .evaluate((e) => e.scrollWidth <= e.clientWidth),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("groceries.png"),
    fullPage: true,
  });
  await items
    .getByRole("button", { name: "Remove Dish soap", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove", exact: true })
    .click();
  await expect(items.getByText("Dish soap", { exact: true })).toHaveCount(0);
  await items.getByRole("button", { name: "Rename list", exact: true }).click();
  dialog = page.getByRole("dialog", {
    name: "Rename grocery list",
    exact: true,
  });
  await dialog
    .getByLabel("List name", { exact: true })
    .fill("Weekend shopping");
  await dialog.getByRole("button", { name: "Save name", exact: true }).click();
  await expect(
    items.getByRole("heading", { name: "Weekend shopping", exact: true }),
  ).toBeVisible();
  await items.getByRole("button", { name: "Delete list", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(page.getByText("No grocery lists yet.")).toBeVisible();
  await page.getByRole("button", { name: "Create list", exact: true }).click();
  await page.getByLabel("List name", { exact: true }).fill("Manual shopping");
  await page.getByRole("button", { name: "Create list", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Manual shopping", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("No grocery items yet.")).toBeVisible();
});
