import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { openSection } from "./helpers/navigation";
import AxeBuilder from "@axe-core/playwright";

test("normal scope exposes Calendar, Fitness, Food and Tasks while unfinished areas stay unavailable", async ({
  page,
}, info) => {
  test.skip(
    info.config.metadata.releaseScope !== "core",
    "Run with playwright.release.config.ts for the first-release boundary.",
  );
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  const signup = await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Release scope",
      email: `release-${randomUUID()}@example.com`,
      password: "Synthetic-release-password-123",
    },
  });
  expect(signup.ok()).toBe(true);
  await page.goto("/?date=2026-10-27&view=day");
  const navigation = page.getByRole("navigation", {
    name: "Main navigation",
    exact: true,
  });
  const initialViewport = page.viewportSize()!;
  const compactNavigation = initialViewport.width <= 900;
  const sections = [
    "Calendar",
    "Fitness",
    "Food",
    "Tasks",
    "Routines",
    "Sleep",
    "Goals",
  ];
  await expect(navigation.getByRole("link")).toHaveText(
    compactNavigation ? sections.slice(0, 4) : sections,
  );
  if (compactNavigation) {
    const more = navigation.getByRole("button", { name: "More", exact: true });
    await more.click();
    const menu = page.getByRole("dialog", { name: "More", exact: true });
    await expect(menu.getByRole("link")).toHaveText(sections.slice(4));
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.screenshot({ path: info.outputPath("mobile-more.png") });
    await page.keyboard.press("Escape");
    await expect(menu).toHaveCount(0);
    await expect(more).toBeFocused();
    await more.click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(menu).toHaveCount(0);
    await expect(navigation.getByRole("link")).toHaveText(sections);
    await page.setViewportSize(initialViewport);
    await expect(more).toBeVisible();
  }
  await openSection(page, "Sleep");
  await expect(
    page.getByRole("heading", { name: "Sleep", exact: true }),
  ).toBeVisible();
  if (compactNavigation) {
    await expect(
      navigation.getByRole("button", { name: "More", exact: true }),
    ).toHaveAttribute("aria-current", "true");
    await navigation.getByRole("button", { name: "More", exact: true }).click();
    await expect(
      page
        .getByRole("dialog", { name: "More", exact: true })
        .getByRole("link", { name: "Sleep", exact: true }),
    ).toHaveAttribute("aria-current", "page");
    await page.keyboard.press("Escape");
  } else
    await expect(
      navigation.getByRole("link", { name: "Sleep", exact: true }),
    ).toHaveAttribute("aria-current", "page");
  await expect(
    page.getByText("Sleep tracking isn’t available yet.", { exact: true }),
  ).toBeVisible();
  expect(await navigation.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
    true,
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({ path: info.outputPath("sleep-section.png") });
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Sleep", exact: true }),
  ).toBeVisible();
  await openSection(page, "Goals");
  if (!compactNavigation)
    await expect(
      navigation.getByRole("link", { name: "Goals", exact: true }),
    ).toHaveAttribute("aria-current", "page");
  await page.getByRole("button", { name: "Add goal", exact: true }).click();
  await page
    .getByRole("dialog")
    .getByLabel("Goal title", { exact: true })
    .fill("Read a book");
  await page.getByRole("button", { name: "Create goal", exact: true }).click();
  const goal = page.getByRole("article").filter({
    has: page.getByRole("heading", { name: "Read a book", exact: true }),
  });
  await expect(goal).toBeVisible();
  await goal.getByRole("button", { name: "Complete", exact: true }).click();
  await page
    .getByRole("group", { name: "Goal status" })
    .getByRole("button", { name: "completed", exact: true })
    .click();
  await goal.getByRole("button", { name: "Reopen", exact: true }).click();
  await page
    .getByRole("group", { name: "Goal status" })
    .getByRole("button", { name: "active", exact: true })
    .click();
  await page.reload();
  await expect(goal).toBeVisible();
  await page.screenshot({ path: info.outputPath("goals-section.png") });
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(await navigation.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
    true,
  );
  if (info.project.name === "phone") {
    await page.goto("/food/meals/new");
    await page
      .getByLabel("Meal name", { exact: true })
      .fill("Retained meal idea");
    await openSection(page, "Goals");
    await page
      .getByRole("button", { name: "Keep editing", exact: true })
      .click();
    await page
      .getByRole("dialog", { name: "More", exact: true })
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
    await expect(page.getByLabel("Meal name", { exact: true })).toHaveValue(
      "Retained meal idea",
    );
    await openSection(page, "Goals");
    await page
      .getByRole("button", { name: "Discard changes", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Goals", exact: true }),
    ).toBeVisible();
  }
  await page.goto("/?date=2026-10-27&view=day");
  await expect(page.locator(".assistant-launcher")).toHaveCount(0);
  await expect(page.locator(".slot-quick-add")).toHaveCount(24);
  await page
    .locator(".calendar-toolbar")
    .getByRole("button", { name: "Actions", exact: true })
    .click();
  await expect(
    page.getByRole("menuitem", { name: "Calendar tools…", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("menuitem", { name: /Quick actions/ }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await navigation.getByRole("link", { name: "Fitness", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "My workouts", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Training programs", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: "Create program", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Exercise library", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("navigation", { name: "Fitness views", exact: true })
    .getByRole("link", { name: "Exercises", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Exercise library", exact: true }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("release-navigation.png"),
    fullPage: true,
  });
  await navigation.getByRole("link", { name: "Food", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Daily nutrition", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Food navigation", exact: true })
      .getByRole("link"),
  ).toHaveText(["Today", "Meals", "Foods", "Groceries", "History"]);
  for (const resource of [
    "foods",
    "food-catalogue?search=oats",
    "nutrition-goals",
    "nutrition/daily?date=2026-10-27",
    "water-entries",
    "weight-entries",
  ])
    expect((await page.request.get(`/api/v1/${resource}`)).status()).toBe(200);
  await navigation.getByRole("link", { name: "Tasks", exact: true }).click();
  await expect(
    page
      .getByRole("navigation", { name: "Tasks views", exact: true })
      .getByRole("link"),
  ).toHaveText(["Tasks", "Projects"]);
  await expect(
    page.getByRole("link", { name: "New task", exact: true }),
  ).toBeVisible();
  for (const resource of [
    "tasks?date=2026-10-27&view=all",
    "goals",
    "routines",
    "task-projects",
    "tasks/day-links?date=2026-10-27",
  ])
    expect((await page.request.get(`/api/v1/${resource}`)).status()).toBe(200);
  for (const path of [
    "/assistant",
    "/unscheduled",
    "/fitness/programs",
    "/fitness/programs/new",
    `/fitness/programs/${randomUUID()}`,
    `/fitness/programs/${randomUUID()}/edit`,
  ]) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: "404", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".assistant-launcher")).toHaveCount(0);
  }
  for (const path of [
    "dashboard",
    "calendar/backlog",
    "calendar/search?kind=unscheduled",
    "cardio-activities",
    "calendar/templates",
    `calendar/templates/${randomUUID()}/preview?targetDate=2026-10-27`,
    "training-programs",
    `training-program-for-session/${randomUUID()}`,
  ]) {
    expect((await page.request.get(`/api/v1/${path}`)).status()).toBe(404);
  }
});

test("My workouts fills responsive rows and paginates a shorter phone list", async ({
  page,
}, info) => {
  test.skip(
    info.config.metadata.releaseScope !== "core",
    "Use the release config.",
  );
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
    name: "Workout layout",
    email: `workout-layout-${randomUUID()}@example.com`,
    password: "Synthetic-layout-password-123",
  });
  const exercise = await post("/api/v1/exercises", {
    name: "Review squat",
    loggingType: "reps",
  });
  for (let index = 0; index < 7; index++)
    await post("/api/v1/strength-plans", {
      title: `Layout workout ${index}`,
      isDraft: index === 6,
      exercises:
        index === 6
          ? []
          : [{ exerciseId: exercise.id, sets: [{ targetReps: 8 }] }],
    });
  await page.goto("/fitness");
  const cards = page.locator("#my-workouts .fitness-workout-card");
  await expect(cards).toHaveCount(
    (page.viewportSize()?.width ?? 1280) <= 900 ? 4 : 6,
  );
  const grid = await page.locator("#my-workouts .fitness-cards").boundingBox();
  const first = await cards.nth(0).boundingBox();
  const second = await cards.nth(1).boundingBox();
  expect(grid).not.toBeNull();
  expect(first).not.toBeNull();
  expect(second).not.toBeNull();
  if (info.project.name === "phone") {
    expect(Math.abs(first!.width - grid!.width)).toBeLessThan(1);
    expect(second!.y).toBeGreaterThan(first!.y);
  } else {
    expect(Math.abs(first!.width - second!.width)).toBeLessThan(1);
    expect(Math.abs(first!.height - second!.height)).toBeLessThan(1);
    expect(Math.abs(first!.y - second!.y)).toBeLessThan(1);
    expect(first!.width).toBeLessThan(340);
    expect(second!.x).toBeGreaterThan(first!.x);
  }
  if (info.project.name === "desktop") {
    for (const width of [1600, 1400, 1280, 1160, 1100, 901, 900, 700]) {
      await page.setViewportSize({ width, height: 900 });
      await expect(cards).toHaveCount(width <= 900 ? 4 : 6);
      const bounds = await page
        .locator("#my-workouts .fitness-cards")
        .boundingBox();
      const boxes = await cards.evaluateAll((elements) =>
        elements.map((element) => {
          const rect = element.getBoundingClientRect();
          return {
            x: rect.x,
            y: rect.y,
            right: rect.right,
            width: rect.width,
            height: rect.height,
          };
        }),
      );
      const row = boxes.filter((box) => Math.abs(box.y - boxes[0]!.y) < 1);
      expect(
        Math.abs(row.at(-1)!.right - bounds!.x - bounds!.width),
      ).toBeLessThan(1);
      expect(
        row.every(
          (box) =>
            Math.abs(box.width - row[0]!.width) < 1 &&
            Math.abs(box.height - row[0]!.height) < 1,
        ),
      ).toBe(true);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    await page.setViewportSize({ width: 1280, height: 900 });
    await expect(cards).toHaveCount(6);
  }
  await page
    .getByRole("button", { name: "Load more workouts", exact: true })
    .click();
  await expect(cards).toHaveCount(7);
  await expect(
    page.getByRole("button", { name: "Load more workouts", exact: true }),
  ).toHaveCount(0);
  await page
    .getByRole("searchbox", { name: "Search workouts", exact: true })
    .fill("Layout workout 0");
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText("Layout workout 0");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("normal Calendar opens task plans and recorded task time through the restored workspace", async ({
  page,
}, info) => {
  test.skip(
    info.config.metadata.releaseScope !== "core",
    "Use the release config.",
  );
  const signup = await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Task Calendar",
      email: `task-calendar-${randomUUID()}@example.com`,
      password: "Synthetic-calendar-password-123",
    },
  });
  expect(signup.ok()).toBe(true);
  const post = async (path: string, data: object, version?: number) => {
    const response = await page.request.post(`/api/v1/${path}`, {
      headers: {
        Origin: "http://localhost:3100",
        "Idempotency-Key": randomUUID(),
        ...(version ? { "If-Match": `"${version}"` } : {}),
      },
      data,
    });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  const task = await post("tasks", {
    title: "Restored task work",
    plannedDate: "2026-10-27",
  });
  await post(
    `tasks/${task.id}/schedules`,
    {
      startsAt: "2026-10-27T12:00:00Z",
      endsAt: "2026-10-27T13:00:00Z",
    },
    task.version,
  );
  const current = await (
    await page.request.get(`/api/v1/tasks/${task.id}`)
  ).json();
  await post(
    `tasks/${task.id}/times`,
    { startsAt: "2026-10-27T12:05:00Z", endsAt: "2026-10-27T12:35:00Z" },
    current.task.version,
  );
  await page.goto("/?date=2026-10-27&view=day");
  const grid = page.getByRole("region", {
    name: "Daily time grid",
    exact: true,
  });
  await grid
    .getByRole("button", { name: /Restored task work.*planned/ })
    .dblclick();
  const plan = page.getByRole("dialog", { name: "Edit plan", exact: true });
  await expect(
    plan.getByRole("link", { name: "Open task", exact: true }),
  ).toBeVisible();
  await plan.getByRole("link", { name: "Open task", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Task details", exact: true }),
  ).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`task=${task.id}`));
  await page.goto("/?date=2026-10-27&view=day");
  await grid
    .getByRole("button", { name: /Restored task work.*recorded/ })
    .click();
  const record = page.getByRole("dialog", {
    name: "Recorded activity",
    exact: true,
  });
  await expect(
    record.getByRole("link", { name: "Open task", exact: true }),
  ).toBeVisible();
  await record.getByRole("link", { name: "Open task", exact: true }).click();
  const detail = page.getByRole("region", {
    name: "Task details",
    exact: true,
  });
  await expect(detail).toContainText("30 minutes");
});
