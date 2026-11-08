import { drag } from "./helpers/reorder";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.use({ actionTimeout: 10000 });
test("workout handles retain pointer and keyboard reordering with shared tooltips", async ({
  page,
}, info) => {
  const post = async (path: string, data: object) => {
    const response = await page.request.post(path, {
      headers: {
        Origin: "http://localhost:3100",
        "Idempotency-Key": randomUUID(),
      },
      data,
    });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  await post("/api/__test/register", {
    name: "Card member",
    email: `cards-${randomUUID()}@example.com`,
    password: "Synthetic-card-password-123",
  });
  const press = await post("/api/v1/exercises", {
    name: "First exercise",
    loggingType: "reps_load",
  });
  const squat = await post("/api/v1/exercises", {
    name: "Second exercise",
    loggingType: "reps_load",
  });
  const plan = await post("/api/v1/strength-plans", {
    title: "Reorder workout",
    exercises: [press, squat].map((exercise) => ({
      exerciseId: exercise.id,
      loggingType: "reps_load",
      sets: [
        { targetReps: 5, targetWeightKg: 20 },
        { targetReps: 8, targetWeightKg: 30 },
      ],
    })),
  });
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  await page.goto(`/fitness/workout/${plan.id}`);
  const cards = page.locator(".fitness-workout-exercise-list > section");
  const names = () => cards.locator(".fitness-exercise-name");
  await expect(names()).toHaveText(["First exercise", "Second exercise"]);
  for (const name of await names().all()) {
    if ((await name.getAttribute("aria-expanded")) === "true")
      await name.click();
  }
  const handles = page.locator(
    ".fitness-workout-exercise-heading > .fitness-reorder-handle",
  );
  const touch = info.project.name === "phone";
  await drag(page, handles.first(), handles.nth(1), touch, true);
  await expect(names()).toHaveText(["First exercise", "Second exercise"]);
  await drag(page, handles.first(), handles.nth(1), touch);
  await expect(names()).toHaveText(["Second exercise", "First exercise"]);
  await handles.nth(1).focus();
  await page.keyboard.press("ArrowUp");
  await expect(names()).toHaveText(["First exercise", "Second exercise"]);
  await expect(handles.first()).toBeFocused();
  await cards
    .first()
    .getByRole("button", {
      name: "Expand First exercise exercise",
      exact: true,
    })
    .click();
  const rows = cards
    .first()
    .locator(".fitness-workout-set-list > [data-reorder-item]");
  await expect(rows).toHaveCount(2);
  const setHandles = rows.locator(".fitness-reorder-handle");
  await expect(setHandles.first()).toBeVisible();
  await setHandles.first().focus();
  await expect(setHandles.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  const reps = rows.getByLabel("Target reps", { exact: true });
  await expect(reps.first()).toHaveValue("8");
  await expect(reps.nth(1)).toHaveValue("5");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.getByRole("button", { name: "Save workout", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "My workouts", exact: true }),
  ).toBeVisible();
  await page.goto(`/fitness/workout/${plan.id}`);
  await expect(names()).toHaveText(["First exercise", "Second exercise"]);
  await expect(
    cards.first().getByLabel("Target reps", { exact: true }).first(),
  ).toHaveValue("8");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
