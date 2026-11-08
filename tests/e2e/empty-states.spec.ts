import { randomUUID } from "node:crypto";
import { expect, test, type Locator } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function appearance(message: Locator) {
  await expect(message).toBeVisible();
  return message.evaluate((element) => {
    const text = getComputedStyle(element);
    const box = getComputedStyle(element.closest(".empty-state")!);
    return {
      font: text.fontSize,
      weight: text.fontWeight,
      color: text.color,
      lineHeight: text.lineHeight,
      margin: text.margin,
      alignment: box.textAlign,
      padding: box.padding,
      background: box.backgroundColor,
      border: box.border,
      radius: box.borderRadius,
    };
  });
}

test("empty collections, date ranges and searches share one accessible presentation and accurate wording", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  const registration = await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Empty states",
      email: `empty-${randomUUID()}@example.com`,
      password: "Synthetic-empty-states-password-123",
    },
  });
  expect(registration.ok()).toBe(true);
  await page.goto("/fitness?date=2026-11-02");
  const baseline = await appearance(
    page.getByText("No saved workouts yet.", { exact: true }),
  );
  expect(baseline).toMatchObject({
    font: "14px",
    weight: "400",
    color: "rgb(102, 112, 108)",
    padding: "24px 16px",
    alignment: "center",
    radius: "8px",
  });
  expect(baseline.border).toContain("dashed");
  await page
    .getByRole("searchbox", { name: "Search workouts", exact: true })
    .fill("No such workout");
  expect(
    await appearance(
      page.getByText("No workouts match your search.", { exact: true }),
    ),
  ).toEqual(baseline);
  await page.getByRole("link", { name: "History", exact: true }).click();
  expect(
    await appearance(
      page.getByText("No finished workouts yet.", { exact: true }),
    ),
  ).toEqual(baseline);
  expect(
    await appearance(
      page.getByText("No finished workouts this week.", { exact: true }),
    ),
  ).toEqual(baseline);
  await page.screenshot({
    path: info.outputPath("fitness-empty-history.png"),
    fullPage: false,
  });
  await page.getByRole("link", { name: "Exercises", exact: true }).click();
  await page
    .getByRole("searchbox", { name: "Find an exercise", exact: true })
    .fill("zzzznoexerciseexists");
  expect(
    await appearance(page.getByText("No matching exercises.", { exact: true })),
  ).toEqual(baseline);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);

  await page.goto("/food?view=meals&date=2026-11-02");
  const meals = page.locator(".food-collection");
  expect(
    await appearance(meals.getByText("No saved meals yet.", { exact: true })),
  ).toEqual(baseline);
  await expect(meals).not.toContainText("No matching meals");
  const filtersBox = (await meals
    .locator(".food-library-filters")
    .boundingBox())!;
  const emptyBox = (await meals.locator(".empty-state").boundingBox())!;
  expect(emptyBox.y - filtersBox.y - filtersBox.height).toBeCloseTo(16, 0);

  const search = page.getByRole("searchbox", {
    name: "Search meals",
    exact: true,
  });
  await search.fill("No such meal");
  expect(
    await appearance(
      meals.getByText("No meals match your search.", { exact: true }),
    ),
  ).toEqual(baseline);
  await search.fill("");
  await page.getByRole("button", { name: "Has recipe", exact: true }).click();
  expect(
    await appearance(
      meals.getByText("No meals match your filters.", { exact: true }),
    ),
  ).toEqual(baseline);
  await page.getByRole("button", { name: "Has recipe", exact: true }).click();
  await page.getByRole("button", { name: "Archived", exact: true }).click();
  expect(
    await appearance(meals.getByText("No archived meals.", { exact: true })),
  ).toEqual(baseline);
  await page.screenshot({
    path: info.outputPath("food-empty-meals.png"),
    fullPage: false,
  });
  await page.route("**/api/v1/foods?**", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: {
          code: "UNAVAILABLE",
          message: "Meals temporarily unavailable",
        },
      }),
    }),
  );
  await search.fill("Unavailable result");
  await expect(meals.getByRole("alert")).toContainText(
    "Meals temporarily unavailable",
  );
  await expect(meals.locator(".empty-state")).toHaveCount(0);
  await page.unroute("**/api/v1/foods?**");

  await page.getByRole("link", { name: "Today", exact: true }).click();
  expect(
    await appearance(
      page.getByText("No food recorded for this day.", { exact: true }),
    ),
  ).toEqual(baseline);
  await page.getByRole("button", { name: "Log food", exact: true }).click();
  const log = page.getByRole("dialog", { name: "Log food", exact: true });
  expect(
    await appearance(
      log.getByText("No custom foods or meals yet.", { exact: true }),
    ),
  ).toEqual(baseline);
  await log.getByRole("button", { name: "Close dialog", exact: true }).click();
  if (info.project.name !== "desktop") {
    await page.getByRole("button", { name: "Day", exact: true }).click();
    const day = page.getByRole("dialog", { name: "Your day", exact: true });
    expect(
      await appearance(
        day.getByText("No Food plans or activity for this day.", {
          exact: true,
        }),
      ),
    ).toEqual(baseline);
    await day
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
  }
  await page.goto("/tasks?view=inbox&date=2026-11-02");
  expect(
    await appearance(page.getByText("Your inbox is empty.", { exact: true })),
  ).toEqual(baseline);
  await page.getByLabel("Search tasks", { exact: true }).fill("No such task");
  expect(
    await appearance(
      page.getByText("No tasks match your search.", { exact: true }),
    ),
  ).toEqual(baseline);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
