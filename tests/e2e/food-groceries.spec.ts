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
    .getByRole("button", { name: "Shop planned meals", exact: true })
    .click();
  await page.getByLabel("List name", { exact: true }).fill("Weekly shopping");
  await page.getByRole("button", { name: "Next 7 days", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Start date", exact: true }),
  ).toHaveText("Nov 4, 2026");
  await page
    .getByRole("button", { name: "Selected week", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Start date", exact: true }),
  ).toHaveText("Nov 2, 2026");
  await page.getByRole("button", { name: "Start date", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Choose day", exact: true })
    .getByRole("button", { name: "Monday, November 2, 2026", exact: true })
    .click();
  await page.getByRole("button", { name: "End date", exact: true }).click();
  let calendar = page.getByRole("dialog", { name: "Choose day", exact: true });
  await calendar
    .getByRole("button", { name: "Next picker month", exact: true })
    .click();
  await calendar
    .getByRole("button", { name: "Wednesday, December 9, 2026", exact: true })
    .click();
  await page.getByRole("button", { name: "Create list", exact: true }).click();
  await expect(
    page.getByText("Choose a range of up to 31 days.", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "End date", exact: true }).click();
  calendar = page.getByRole("dialog", { name: "Choose day", exact: true });
  await calendar
    .getByRole("button", { name: "Previous picker month", exact: true })
    .click();
  await calendar
    .getByRole("button", { name: "Tuesday, November 3, 2026", exact: true })
    .click();
  await expect(
    page.getByText("Choose a range of up to 31 days.", { exact: true }),
  ).toHaveCount(0);
  let lost = true;
  await page.route("**/api/v1/grocery-lists/from-plans", async (route) => {
    if (lost) {
      lost = false;
      await route.fetch();
      await route.abort("failed");
    } else await route.continue();
  });
  await page.getByRole("button", { name: "Create list", exact: true }).click();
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
  const addCard = page.getByRole("region", {
    name: "Add grocery item",
    exact: true,
  });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(addCard.getByLabel("Item name", { exact: true })).toBeFocused();
  await addCard.getByLabel("Item name", { exact: true }).fill("Temporary item");
  await addCard.getByRole("button", { name: "Cancel", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Discard unsaved item changes?", exact: true })
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  await expect(addCard.getByLabel("Item name", { exact: true })).toHaveValue(
    "Temporary item",
  );
  await addCard.getByRole("button", { name: "Cancel", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Discard unsaved item changes?", exact: true })
    .getByRole("button", { name: "Discard", exact: true })
    .click();
  await expect(addCard).toHaveCount(0);
  await expect(
    items.getByRole("button", { name: "Add item", exact: true }),
  ).toBeFocused();
  await items.getByRole("button", { name: "Add item", exact: true }).click();
  await addCard.getByLabel("Item name", { exact: true }).fill("Dish soap");
  await addCard.getByRole("button", { name: "Add item", exact: true }).click();
  await expect(items).toContainText("Dish soap");
  await items
    .getByRole("button", { name: "Edit Dish soap", exact: true })
    .click();
  const editCard = page.getByRole("region", {
    name: "Edit Dish soap",
    exact: true,
  });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(editCard.locator("..")).toHaveClass("grocery-editing-row");
  await editCard.getByLabel("Quantity", { exact: true }).fill("2");
  await editCard.getByLabel("Unit or size", { exact: true }).fill("bottles");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("grocery-inline-edit.png"),
    fullPage: true,
  });
  await editCard
    .getByRole("button", { name: "Save item", exact: true })
    .click();
  await expect(
    items.getByRole("button", { name: "Edit Dish soap", exact: true }),
  ).toBeFocused();
  await expect(items).toContainText("2 bottles");
  await expect(
    items.getByRole("heading", { name: "Shopping list", exact: true }),
  ).toHaveCount(0);
  const listBox = (await items.boundingBox())!;
  const progressBox = (await items
    .getByRole("progressbar", { name: "Shopping progress", exact: true })
    .boundingBox())!;
  expect(Math.abs(progressBox.x - listBox.x)).toBeLessThanOrEqual(1);
  expect(Math.abs(progressBox.width - listBox.width)).toBeLessThanOrEqual(1);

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
  const dialog = page.getByRole("dialog", {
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
  await expect(page.getByLabel("List name", { exact: true })).toHaveValue("");
  await page.getByLabel("List name", { exact: true }).fill("Manual shopping");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  const first = page.getByRole("group", { name: "Item 1", exact: true });
  await first.getByLabel("Item name", { exact: true }).fill("Apples");
  await first.getByLabel("Quantity", { exact: true }).fill("3");
  await first.getByLabel("Unit or size", { exact: true }).fill("bags");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page
    .getByRole("group", { name: "Item 2", exact: true })
    .getByLabel("Item name", { exact: true })
    .fill("Milk");
  await page.getByRole("button", { name: "Add item", exact: true }).click();
  await page
    .getByRole("button", { name: "Remove item 3", exact: true })
    .click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("grocery-creator.png"),
    fullPage: true,
  });
  await page.getByRole("button", { name: "Create list", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Manual shopping", exact: true }),
  ).toBeVisible();
  await expect(items).toContainText("Apples");
  await expect(items).toContainText("3 bags");
  await expect(items).toContainText("Milk");
  const savedLists = (
    await (await page.request.get("/api/v1/grocery-lists")).json()
  ).items;
  expect(savedLists).toHaveLength(1);
  expect(savedLists[0].items).toHaveLength(2);
  expect(
    savedLists[0].items.find((i: { name: string }) => i.name === "Milk")
      .quantity,
  ).toBeNull();
});
