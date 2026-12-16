import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const headers = () => ({
  Origin: "http://localhost:3100",
  "Idempotency-Key": randomUUID(),
});
async function seed(page: Page) {
  const registered = await page.request.post("/api/__test/register", {
    headers: headers(),
    data: {
      name: "Meal scheduling",
      email: `meal-plan-${randomUUID()}@example.com`,
      password: "Synthetic-meal-scheduling-123",
    },
  });
  expect(registered.ok()).toBe(true);
  await page.request.get("/api/v1/me");
  const prefs = await page.request.put("/api/v1/preferences", {
    headers: { ...headers(), "If-Match": '"1"' },
    data: {
      timezone: "America/Edmonton",
      weekStartsOn: 1,
      weightUnit: "kg",
      distanceUnit: "km",
    },
  });
  expect(prefs.ok()).toBe(true);
  const food = await page.request.post("/api/v1/foods", {
    headers: headers(),
    data: {
      name: "Oats",
      servingAmount: 100,
      servingUnit: "g",
      calories: 200,
      proteinG: 10,
      carbsG: 30,
      fatG: 0,
    },
  });
  expect(food.ok()).toBe(true);
  const meal = await page.request.post("/api/v1/food-preparations", {
    headers: headers(),
    data: {
      kind: "meal",
      name: "Oat bowl",
      ingredients: [{ foodId: (await food.json()).id, quantity: 1 }],
    },
  });
  expect(meal.ok()).toBe(true);
}
test("schedule, reschedule, log and remove meals without changing the saved meal", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  await seed(page);
  await page.goto("/food?view=meals&date=2026-11-07");
  await page.getByRole("link", { name: "Oat bowl", exact: true }).click();
  await page
    .getByRole("region", { name: "Meal details", exact: true })
    .getByRole("button", { name: "Schedule meal", exact: true })
    .click();
  let dialog = page.getByRole("dialog", { name: "Schedule meal", exact: true });
  await expect(dialog.getByLabel("Date and time", { exact: true })).toHaveValue(
    "2026-11-07T18:00",
  );
  await dialog.getByLabel("Portions", { exact: true }).fill("2");
  expect(
    (await new AxeBuilder({ page }).include("dialog").analyze()).violations,
  ).toEqual([]);
  await page.screenshot({ path: info.outputPath("schedule-meal.png") });
  await dialog
    .getByRole("button", { name: "Schedule meal", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  const planned = page.getByRole("region", {
    name: "Planned meals",
    exact: true,
  });
  await expect(planned).toContainText("Oat bowl");
  const summary = page.getByRole("region", {
    name: "Daily nutrition",
    exact: true,
  });
  await expect(summary).toContainText("0 kcal");
  await planned.getByText("More actions", { exact: true }).click();
  await planned
    .getByRole("button", { name: "Reschedule", exact: true })
    .click();
  dialog = page.getByRole("dialog", { name: "Reschedule meal", exact: true });
  await dialog
    .getByLabel("Date and time", { exact: true })
    .fill("2026-11-07T19:00");
  await dialog
    .getByRole("button", { name: "Save changes", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await planned
    .getByRole("button", { name: "Log as eaten", exact: true })
    .click();
  dialog = page.getByRole("dialog", { name: "Log planned meal", exact: true });
  await dialog.getByLabel("Amount", { exact: true }).fill("1.5");
  const preview = dialog.getByRole("region", {
    name: "Nutrition for this entry",
  });
  await expect(preview).toContainText("300 kcal");
  await expect(preview).toContainText("Unknown");
  await dialog
    .getByText("Adjust ingredient amounts for this entry", { exact: true })
    .click();
  await dialog.getByLabel("Amount of Oats", { exact: true }).fill("200");
  await expect(preview).toContainText("600 kcal");
  expect(
    (await new AxeBuilder({ page }).include("dialog").analyze()).violations,
  ).toEqual([]);
  await page.screenshot({
    path: info.outputPath("planned-meal-nutrition.png"),
  });
  let loseLog = true;
  await page.route("**/api/v1/meal-plans/*/log", async (route) => {
    if (loseLog) {
      loseLog = false;
      await route.fetch();
      await route.abort("failed");
    } else await route.continue();
  });
  await dialog
    .getByRole("button", { name: "Log as eaten", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Retry save", exact: true }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: "Retry save", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    planned.getByRole("button", { name: "Log as eaten" }),
  ).toHaveCount(0);
  await expect(summary).toContainText("600 kcal");
  await planned
    .getByRole("button", { name: "Schedule meal", exact: true })
    .click();
  dialog = page.getByRole("dialog", { name: "Schedule meal", exact: true });
  await dialog.getByRole("button", { name: "Oat bowl", exact: true }).click();
  await dialog
    .getByRole("button", { name: "Schedule meal", exact: true })
    .click();
  await expect(dialog).toHaveCount(0);
  await planned.getByText("More actions", { exact: true }).click();
  await planned
    .getByRole("button", { name: "Remove plan", exact: true })
    .click();
  const confirmation = page.getByRole("dialog");
  await confirmation
    .getByRole("button", { name: "Remove", exact: true })
    .click();
  await expect(
    planned.getByRole("button", { name: "Log as eaten" }),
  ).toHaveCount(0);
  await expect(summary).toContainText("600 kcal");
  await page.getByRole("button", { name: "Edit entry", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Edit food entry", exact: true });
  await dialog.getByLabel("Amount", { exact: true }).fill("1");
  await expect(
    dialog.getByRole("region", { name: "Nutrition for this entry" }),
  ).toContainText("400 kcal");
  await dialog.getByRole("button", { name: "Save entry", exact: true }).click();
  await expect(summary).toContainText("400 kcal");
  await page.getByRole("button", { name: "Copy entry", exact: true }).click();
  dialog = page.getByRole("dialog", { name: "Copy food entry", exact: true });
  await dialog.getByRole("button", { name: "Log food", exact: true }).click();
  await expect(summary).toContainText("800 kcal");
  await page
    .getByRole("button", { name: "Delete entry", exact: true })
    .last()
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete", exact: true })
    .click();
  await expect(summary).toContainText("400 kcal");
  await expect(page.locator(".food-entry-energy")).toHaveText("400 kcal");
  const meals = await page.request.get("/api/v1/foods?kind=meal");
  expect((await meals.json()).items).toHaveLength(1);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: info.outputPath("planned-meals-day.png") });
});
test("Calendar schedules a meal at the selected local time and recovers a lost response after reload", async ({
  page,
}) => {
  await seed(page);
  await page.goto("/?date=2026-11-07&view=day");
  await expect(page.locator(".calendar-interactions")).toHaveAttribute(
    "aria-busy",
    "false",
  );
  const slot = page.locator(
    '.hour-slot[data-context-date="2026-11-07"][data-context-hour="18"]',
  );
  await slot.focus();
  await slot.press("ArrowDown");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page
    .getByRole("menuitem", { name: "Schedule meal", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Schedule meal",
    exact: true,
  });
  await dialog.getByRole("button", { name: "Oat bowl", exact: true }).click();
  await expect(dialog.getByLabel("Date and time", { exact: true })).toHaveValue(
    "2026-11-07T18:05",
  );
  let lost = true;
  await page.route("**/api/v1/meal-plans", async (route) => {
    if (route.request().method() === "POST" && lost) {
      lost = false;
      await route.fetch();
      await route.abort("failed");
    } else await route.continue();
  });
  await dialog
    .getByRole("button", { name: "Schedule meal", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Retry save", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Retry saved change", exact: true })
    .click();
  await expect(page).toHaveURL(/\/food\?.*date=2026-11-07/);
  await expect(
    page.getByRole("region", { name: "Planned meals", exact: true }),
  ).toContainText("Oat bowl");
  const plans = await page.request.get("/api/v1/meal-plans?date=2026-11-07");
  const rows = await plans.json();
  expect(rows).toHaveLength(1);
  expect(rows[0].scheduledAt).toBe("2026-11-08T00:05:00.000Z");
  await page.goto("/?date=2026-11-07&view=day");
  await expect(
    page.locator(".activity-record").filter({ hasText: "Oat bowl" }).first(),
  ).toContainText("Planned");
  await page
    .locator(".activity-record")
    .filter({ hasText: "Oat bowl" })
    .first()
    .click();
  await expect(page).toHaveURL(/\/food\?date=2026-11-07/);
});

test("daily totals and entries remain available when a refresh fails", async ({
  page,
}) => {
  await seed(page);
  const meals = await (
    await page.request.get("/api/v1/foods?kind=meal")
  ).json();
  const logged = await page.request.post("/api/v1/food-entries", {
    headers: headers(),
    data: {
      foodId: meals.items[0].id,
      quantity: 1,
      consumedAt: "2026-11-07T18:00:00Z",
    },
  });
  expect(logged.ok()).toBe(true);
  await page.goto("/food?date=2026-11-07");
  const summary = page.getByRole("region", {
    name: "Daily nutrition",
    exact: true,
  });
  await expect(summary).toContainText("200 kcal");
  await page.route("**/api/v1/nutrition/daily?**", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: { code: "UNAVAILABLE", message: "Daily refresh unavailable" },
      }),
    }),
  );
  await page.getByRole("button", { name: "Edit entry", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Edit food entry",
    exact: true,
  });
  await dialog.getByLabel("Amount", { exact: true }).fill("2");
  await dialog.getByRole("button", { name: "Save entry", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  await expect(
    page.getByRole("alert").filter({ hasText: "Daily refresh unavailable" }),
  ).toBeVisible();
  await expect(summary).toContainText("200 kcal");
  await expect(
    page.getByRole("button", { name: "Edit entry", exact: true }),
  ).toBeVisible();
  await page.unroute("**/api/v1/nutrition/daily?**");
  await page
    .getByRole("alert")
    .filter({ hasText: "Daily refresh unavailable" })
    .getByRole("button", { name: "Try again" })
    .click();
  await expect(summary).toContainText("400 kcal");
});
