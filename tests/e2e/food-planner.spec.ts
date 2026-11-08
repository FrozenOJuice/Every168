import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("plans a week, copies with recovery, moves portions and keeps consumption separate", async ({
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
  await page.request.post("/api/v1/food-preparations", {
    headers: headers(),
    data: {
      kind: "meal",
      name: "Rice bowl",
      ingredients: [{ foodId: food.id, quantity: 1 }],
    },
  });
  await page.goto("/food?view=planner&date=2026-11-04");
  const planner = page.getByRole("region", {
    name: "Meal planner",
    exact: true,
  });
  await expect(planner.getByRole("region")).toHaveCount(8);
  const totals = planner.getByRole("region", {
    name: "Planned nutrition this week",
  });
  await expect(totals).toContainText("0 kcal");
  const wednesday = planner.getByRole("region", {
    name: "Wednesday, November 4, 2026",
    exact: true,
  });
  await wednesday
    .getByRole("button", { name: "Schedule meal", exact: true })
    .click();
  const schedule = page.getByRole("dialog", {
    name: "Schedule meal",
    exact: true,
  });
  await schedule
    .getByRole("button", { name: "Rice bowl", exact: true })
    .click();
  await schedule.getByLabel("Portions", { exact: true }).fill("2");
  await schedule
    .getByRole("button", { name: "Schedule meal", exact: true })
    .click();
  await expect(wednesday).toContainText("Rice bowl");
  await expect(totals).toContainText("400 kcal");
  await expect(totals).toContainText("Unknown");
  await wednesday
    .getByRole("button", { name: "Copy meal", exact: true })
    .click();
  const copy = page.getByRole("dialog", {
    name: "Copy planned meal",
    exact: true,
  });
  await expect(copy.getByLabel("Date and time", { exact: true })).toHaveValue(
    "2026-11-05T18:00",
  );
  let lost = true;
  await page.route("**/api/v1/meal-plans/*/copy", async (route) => {
    if (lost) {
      lost = false;
      await route.fetch();
      await route.abort("failed");
    } else await route.continue();
  });
  await copy.getByRole("button", { name: "Copy meal", exact: true }).click();
  await expect(
    copy.getByRole("button", { name: "Retry save", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Retry saved change", exact: true })
    .click();
  await expect(page).toHaveURL(/view=planner/);
  await expect(totals).toContainText("800 kcal");
  const thursday = planner.getByRole("region", {
    name: "Thursday, November 5, 2026",
    exact: true,
  });
  await thursday
    .getByRole("button", { name: "Edit plan", exact: true })
    .click();
  const edit = page.getByRole("dialog", {
    name: "Edit planned meal",
    exact: true,
  });
  await edit
    .getByLabel("Date and time", { exact: true })
    .fill("2026-11-06T19:30");
  await edit.getByLabel("Portions", { exact: true }).fill("1");
  await edit.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(thursday).toContainText("No meals scheduled.");
  const friday = planner.getByRole("region", {
    name: "Friday, November 6, 2026",
    exact: true,
  });
  await expect(friday).toContainText("Rice bowl");
  await expect(totals).toContainText("600 kcal");
  const consumed = await (
    await page.request.get("/api/v1/nutrition/daily?date=2026-11-06")
  ).json();
  expect(consumed.count).toBe(0);
  await friday.getByText("Planned nutrition", { exact: true }).click();
  await expect(friday).toContainText("200 kcal");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const nav = page.getByRole("navigation", { name: "Food navigation" });
  expect(await nav.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(true);
  await page.screenshot({
    path: info.outputPath("weekly-planner.png"),
    fullPage: true,
  });
  await planner.getByRole("button", { name: "Next week", exact: true }).click();
  await expect(totals).toContainText("0 kcal");
  await planner
    .getByRole("button", { name: "Previous week", exact: true })
    .click();
  await expect(totals).toContainText("600 kcal");
  await friday
    .getByRole("button", { name: "Remove plan", exact: true })
    .click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Remove", exact: true })
    .click();
  await expect(totals).toContainText("400 kcal");
  if (info.project.name === "phone") {
    await page.getByRole("button", { name: "Day", exact: true }).click();
    await expect(page.getByRole("dialog", { name: "Your day" })).toBeVisible();
  }
});

test("repeats meals, recovers creation, edits following occurrences and removes a series", async ({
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
  await page.request.post("/api/v1/food-preparations", {
    headers: headers(),
    data: {
      kind: "meal",
      name: "Rice bowl",
      ingredients: [{ foodId: food.id, quantity: 1 }],
    },
  });

  await page.goto("/food?view=planner&date=2026-11-02");
  const day = (name: string) => page.getByRole("region", { name, exact: true });
  await day("Monday, November 2, 2026")
    .getByRole("button", { name: "Schedule meal", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Schedule meal",
    exact: true,
  });
  await dialog.getByRole("button", { name: "Rice bowl", exact: true }).click();
  await dialog.getByRole("button", { name: "Repeat", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Daily", exact: true }).click();
  await dialog.getByLabel("Repeat through", { exact: true }).fill("2026-11-08");
  let lose = true;
  await page.route("**/api/v1/meal-plans", async (route) => {
    if (route.request().method() === "POST" && lose) {
      lose = false;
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
  await expect(
    page.getByRole("region", { name: "Planned nutrition this week" }),
  ).toContainText("1,400 kcal");
  const wednesday = day("Wednesday, November 4, 2026");
  await wednesday
    .getByRole("button", { name: "Edit plan", exact: true })
    .click();
  const edit = page.getByRole("dialog", {
    name: "Edit planned meal",
    exact: true,
  });
  await edit.getByRole("button", { name: "Repeat", exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Custom", exact: true })
    .click();
  await edit.getByRole("button", { name: "Frequency", exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Weekly", exact: true })
    .click();
  await edit
    .getByRole("group", { name: "Repeat on" })
    .getByRole("button", { name: "Wed", exact: true })
    .click();
  await edit.getByLabel("Repeat through", { exact: true }).fill("2026-11-18");
  await edit.getByLabel("Portions", { exact: true }).fill("2");
  await expect(
    edit.getByRole("button", { name: "Apply changes to", exact: true }),
  ).toContainText("This and following occurrences");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({ path: info.outputPath("repeat-meal-editor.png") });
  await edit.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(wednesday).toContainText("2 portions");
  await expect(day("Thursday, November 5, 2026")).toContainText(
    "No meals scheduled.",
  );
  await expect(day("Monday, November 2, 2026")).toContainText("1 portion");
  await page.getByRole("button", { name: "Next week", exact: true }).click();
  await expect(day("Monday, November 9, 2026")).toContainText("2 portions");
  const nextWednesday = day("Wednesday, November 11, 2026");
  await nextWednesday
    .getByRole("button", { name: "Remove plan", exact: true })
    .click();
  const removal = page.getByRole("dialog", {
    name: "Remove planned meal",
    exact: true,
  });
  await removal.getByRole("button", { name: "Remove", exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Entire series", exact: true })
    .click();
  await removal
    .getByRole("button", { name: "Remove plan", exact: true })
    .click();
  await expect(nextWednesday).toContainText("No meals scheduled.");
  await expect(day("Monday, November 9, 2026")).toContainText(
    "No meals scheduled.",
  );
  await page
    .getByRole("button", { name: "Previous week", exact: true })
    .click();
  await expect(day("Monday, November 2, 2026")).toContainText("1 portion");
  const consumed = await (
    await page.request.get("/api/v1/nutrition/daily?date=2026-11-02")
  ).json();
  expect(consumed.count).toBe(0);
});
