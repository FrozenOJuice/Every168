import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("start training without a plan and resume a cached paused session after a failed refresh", async ({
  page,
}, info) => {
  const register = await page.request.post("/api/__test/register", {
    headers: {
      Origin: "http://localhost:3100",
      "Idempotency-Key": randomUUID(),
    },
    data: {
      name: "Workout tester",
      email: `fitness-start-${randomUUID()}@example.com`,
      password: "Synthetic-test-password-123",
    },
  });
  expect(register.ok()).toBe(true);
  await page.clock.install();
  await page.goto("/fitness");
  await page
    .getByRole("button", { name: "Start workout", exact: true })
    .click();
  await expect(page).toHaveURL(/\/fitness\/session\//);
  const id = new URL(page.url()).pathname.split("/").at(-1)!;
  const editor = page.locator(".fitness-session-shared-editor");
  await expect(editor).toBeVisible();
  await editor
    .getByLabel("Workout name", { exact: true })
    .fill("Unplanned training");
  if (info.project.name === "phone")
    await editor
      .getByRole("button", { name: "Add exercise", exact: true })
      .click();
  const library = page.getByRole("complementary", {
    name: "Exercise library panel",
  });
  await library
    .getByRole("button", { name: "Add Bench press", exact: true })
    .click();
  await editor
    .getByRole("button", { name: "Done editing", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Pause workout", exact: true })
    .click();
  await expect(page.locator(".fitness-save-state").first()).toHaveText("Saved");
  const nav = page.getByRole("navigation", { name: "Fitness views" });
  await nav.getByRole("link", { name: "Workouts" }).click();
  const card = page.getByRole("region", { name: "Paused: Unplanned training" });
  const resume = card.getByRole("button", { name: "Resume workout" });
  await expect(resume).toBeVisible();
  await nav.getByRole("link", { name: "Exercises" }).click();
  await page.getByRole("heading", { name: "Exercise library" }).waitFor();
  await page.clock.fastForward(45000);
  const url = "**/api/v1/strength-workouts?**";
  await page.route(url, (route) =>
    route.fulfill({
      status: 503,
      json: {
        error: { code: "UNAVAILABLE", message: "Temporarily unavailable." },
      },
    }),
  );
  await nav.getByRole("link", { name: "Workouts" }).click();
  await expect(
    page.getByRole("button", { name: "Retry active workouts" }),
  ).toBeVisible();
  await expect(resume).toBeVisible();
  await page.unroute(url);
  await page.getByRole("button", { name: "Retry active workouts" }).click();
  await expect(
    page.getByRole("button", { name: "Retry active workouts" }),
  ).toHaveCount(0);
  await resume.click();
  await expect(page.getByRole("status", { name: "Workout status" })).toHaveText(
    "In progress",
  );
  await expect(page.locator(".fitness-save-state").first()).toHaveText("Saved");
  const session = await (
    await page.request.get(`/api/v1/strength-workouts/${id}`)
  ).json();
  expect(session.pauses).toHaveLength(1);
  expect(session.pauses[0].endsAt).toBeTruthy();
  expect(session.exercises).toHaveLength(1);
  const plans = await (
    await page.request.get("/api/v1/strength-plans?kind=workout")
  ).json();
  expect(plans.items).toHaveLength(0);
});

test("starts an empty session from the saved workout library header", async ({
  page,
}, info) => {
  const post = (path: string, data: object) =>
    page.request.post(path, {
      headers: {
        Origin: "http://localhost:3100",
        "Idempotency-Key": randomUUID(),
      },
      data,
    });
  expect(
    (
      await post("/api/__test/register", {
        name: "Workout tester",
        email: `library-start-${randomUUID()}@example.com`,
        password: "Synthetic-test-password-123",
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (
      await post("/api/v1/strength-plans", {
        title: "Draft workout",
        isDraft: true,
        exercises: [],
      })
    ).ok(),
  ).toBeTruthy();
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/fitness");
  const actions = page.getByRole("group", {
    name: "Workout actions",
    exact: true,
  });
  const start = actions.getByRole("button", { name: "Start an empty workout" });
  await expect(start).toBeInViewport();
  await expect(
    actions.getByRole("link", { name: "Create workout" }),
  ).toBeInViewport();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await start.click();
  await expect(page).toHaveURL(/\/fitness\/session\//);
  await expect(page.getByLabel("Workout name", { exact: true })).toBeVisible();
});
