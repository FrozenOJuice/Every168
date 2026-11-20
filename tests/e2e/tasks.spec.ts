import { fillCalendarField } from "./helpers/calendar-form";
import { openSection } from "./helpers/navigation";
import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.use({ actionTimeout: 10000 });
test("Tasks captures, organizes projects, schedules work, logs time and repeats without losing history", async ({
  page,
}, info) => {
  await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Tasks member",
      email: `tasks-${randomUUID()}@example.com`,
      password: "Synthetic-task-password-123",
    },
  });
  const me = await (await page.request.get("/api/v1/me")).json();
  await page.request.put("/api/v1/preferences", {
    headers: {
      Origin: "http://localhost:3100",
      "Idempotency-Key": randomUUID(),
      "If-Match": `"${me.preferences.version}"`,
    },
    data: {
      timezone: "UTC",
      weekStartsOn: 1,
      weightUnit: "kg",
      distanceUnit: "km",
    },
  });
  await page.goto("/tasks?date=2026-10-23");
  await page.getByRole("link", { name: "New task", exact: true }).click();
  const capture = page.getByRole("region", {
    name: "Create task",
    exact: true,
  });
  await capture.getByLabel("Task name", { exact: true }).fill("Book a van");
  await capture
    .getByRole("button", { name: "Create task", exact: true })
    .click();
  await page.getByRole("link", { name: /Book a van/ }).click();
  let dialog = page.getByRole("region", { name: "Task details", exact: true });
  await dialog
    .getByRole("button", { name: "Task actions", exact: true })
    .click();
  await expect(page.getByRole("menuitem", { name: /Inbox/ })).toHaveCount(0);
  await page.keyboard.press("Escape");
  await dialog.locator("..").getByRole("link", { expanded: true }).click();
  await expect(page.getByRole("link", { name: /Book a van/ })).toBeVisible();
  await page.getByRole("link", { name: "Projects", exact: true }).click();
  await page
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  const projectDialog = page.getByRole("dialog", {
    name: "Create project",
    exact: true,
  });
  await projectDialog
    .getByLabel("Project name", { exact: true })
    .fill("Move house");
  await projectDialog
    .getByRole("button", { name: "Add section", exact: true })
    .click();
  await projectDialog
    .getByLabel("Section 1", { exact: true })
    .fill("Preparation");
  await projectDialog
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("link", { name: /Move house/ }).click();
  await expect(
    page.getByRole("heading", { name: "Move house", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "New task", exact: true }).click();
  const editor = page.getByRole("region", { name: "Create task", exact: true });
  await editor.getByLabel("Task name", { exact: true }).fill("Monthly review");
  await expect(editor).toBeVisible();
  await editor.getByRole("button", { name: "Section", exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Preparation", exact: true })
    .click();
  await editor.getByText("More options", { exact: true }).click();
  await fillCalendarField(page, "Planned day", "2026-10-23");
  await fillCalendarField(page, "Due date", "2026-10-25");
  await editor.getByRole("button", { name: "Priority", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "High", exact: true }).click();
  await editor.getByLabel("Tags", { exact: true }).fill("moving, planning");
  await editor
    .getByRole("button", { name: "Add subtask", exact: true })
    .click();
  await editor.getByLabel("Subtask 1", { exact: true }).fill("Check quotes");
  await editor.getByRole("button", { name: "Repeat", exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Monthly", exact: true })
    .click();
  await editor
    .getByRole("button", { name: "Create task", exact: true })
    .click();
  await page.getByRole("link", { name: /Monthly review/ }).click();
  dialog = page.getByRole("region", { name: "Task details", exact: true });
  await dialog
    .getByRole("button", { name: "Schedule work", exact: true })
    .click();
  await fillCalendarField(page, "Start", "2026-10-23T09:00");
  await fillCalendarField(page, "End", "2026-10-23T10:00");
  await dialog
    .getByRole("button", { name: "Schedule work", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Remove scheduled block", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Complete Monthly review", exact: true }),
  ).toBeVisible();
  await dialog
    .getByRole("button", { name: "Log actual time", exact: true })
    .click();
  await fillCalendarField(page, "Start", "2026-10-23T09:05");
  await fillCalendarField(page, "End", "2026-10-23T09:35");
  await dialog
    .getByRole("button", { name: "Save actual time", exact: true })
    .click();
  await expect(dialog.getByText("30 minutes", { exact: true })).toBeVisible();
  await dialog
    .getByRole("button", { name: "Correct time", exact: true })
    .click();
  await fillCalendarField(page, "End", "2026-10-23T09:45");
  await dialog
    .getByRole("button", { name: "Save correction", exact: true })
    .click();
  await expect(dialog.getByText("40 minutes", { exact: true })).toBeVisible();
  await dialog.locator("..").getByRole("link", { expanded: true }).click();
  const nav = page.getByRole("navigation", { name: "Tasks views" });
  await nav.getByRole("link", { name: "Tasks", exact: true }).click();
  if (info.project.name !== "desktop")
    await page.getByRole("button", { name: "Day", exact: true }).click();
  const panel =
    info.project.name === "desktop"
      ? page.getByRole("complementary", { name: "Tasks day panel" })
      : page.getByRole("dialog", { name: "Your day", exact: true });
  await expect(
    panel.getByText("Planned for this day", { exact: true }),
  ).toBeVisible();
  await expect(page).toHaveTitle(/Every168/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("tasks-day.png"),
    fullPage: true,
  });
  await panel
    .getByRole("link", { name: "Open Calendar", exact: false })
    .click();
  await expect(page).toHaveURL(/date=2026-10-23/);
  await expect(
    page.getByRole("heading", { name: "Any time", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("region", { name: "Day activity" })
    .getByRole("link", { name: /Monthly review.*Any time/ })
    .click();
  dialog = page.getByRole("region", { name: "Task details", exact: true });
  await page
    .getByRole("button", { name: "Complete Monthly review", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Reopen Monthly review", exact: true }),
  ).toBeVisible();
  await dialog.locator("..").getByRole("link", { expanded: true }).click();
  await page.getByLabel("Search tasks", { exact: true }).fill("Monthly review");
  await expect(
    page.getByRole("link", { name: /Monthly review.*Nov/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Filter & sort/ }).click();
  await page.getByRole("button", { name: "Task status", exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Completed", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: /Monthly review/ }),
  ).toBeVisible();
  await expect(
    nav.getByRole("link", { name: "Routines", exact: true }),
  ).toHaveCount(0);
  await openSection(page, "Routines");
  await expect(
    page.getByRole("heading", { name: "Routines", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add routine", exact: true }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("Task forms validate, protect drafts, retain stale edits and retry uncertain writes", async ({
  page,
}) => {
  await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Task forms",
      email: `task-forms-${randomUUID()}@example.com`,
      password: "Synthetic-task-password-123",
    },
  });
  await page.goto("/tasks?date=2026-10-23");
  await page.getByRole("link", { name: "New task", exact: true }).click();
  const form = page.getByRole("region", { name: "Create task", exact: true });
  await form.getByRole("button", { name: "Create task", exact: true }).click();
  await expect(form.getByLabel("Task name", { exact: true })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await form.getByLabel("Task name", { exact: true }).fill("Keep this draft");
  await form.getByRole("link", { name: "Back to Tasks", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Discard changes?", exact: true })
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  await expect(form.getByLabel("Task name", { exact: true })).toHaveValue(
    "Keep this draft",
  );
  let dropped = false;
  await page.route("**/api/v1/tasks", async (route) => {
    if (route.request().method() === "POST" && !dropped) {
      dropped = true;
      await route.fetch();
      await route.abort();
    } else await route.continue();
  });
  const beforeFailure = await form.boundingBox();
  await form.getByRole("button", { name: "Create task", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Retry same change", exact: true }),
  ).toBeVisible();
  expect(await form.boundingBox()).toEqual(beforeFailure);
  await expect(page.getByRole("alert", { name: "Save feedback" })).toHaveCount(
    1,
  );
  await expect(page).toHaveTitle(/Every168/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page
    .getByRole("button", { name: "Retry same change", exact: true })
    .click();
  await expect(form).toHaveCount(0);
  await page.getByRole("link", { name: /Keep this draft/ }).click();
  const details = page.getByRole("region", {
    name: "Task details",
    exact: true,
  });
  await details.getByRole("button", { name: "Edit task", exact: true }).click();
  await details
    .getByLabel("Task name", { exact: true })
    .fill("My unsaved edit");
  const list = await (
    await page.request.get("/api/v1/tasks?date=2026-10-23&view=all")
  ).json();
  expect(list.items).toHaveLength(1);
  const task = list.items[0];
  await page.request.put(`/api/v1/tasks/${task.id}/state`, {
    headers: {
      Origin: "http://localhost:3100",
      "Idempotency-Key": randomUUID(),
      "If-Match": `"${task.version}"`,
    },
    data: { status: "in_progress" },
  });
  await details.getByRole("button", { name: "Save task", exact: true }).click();
  await expect(
    page.getByRole("alert", { name: "Save feedback" }),
  ).toContainText("changed since");
  await expect(details.getByLabel("Task name", { exact: true })).toHaveValue(
    "My unsaved edit",
  );
  await page.getByRole("button", { name: "Dismiss", exact: true }).click();
  await expect(page.getByRole("alert", { name: "Save feedback" })).toHaveCount(
    0,
  );
  await expect(details.getByLabel("Task name", { exact: true })).toHaveValue(
    "My unsaved edit",
  );
});

test("Task creation keeps an uncertain save and blocks leaving before retry", async ({
  page,
}) => {
  await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Quick tasks",
      email: `quick-tasks-${randomUUID()}@example.com`,
      password: "Synthetic-task-password-123",
    },
  });
  await page.goto("/tasks?date=2026-10-23");
  let dropped = false;
  await page.route("**/api/v1/tasks", async (route) => {
    if (route.request().method() === "POST" && !dropped) {
      dropped = true;
      await route.fetch();
      await route.abort();
    } else await route.continue();
  });
  await page.getByRole("link", { name: "New task", exact: true }).click();
  const capture = page.getByRole("region", {
    name: "Create task",
    exact: true,
  });
  await capture
    .getByLabel("Task name", { exact: true })
    .fill("Confirm this capture");
  const captureBefore = await capture.boundingBox();
  await capture
    .getByRole("button", { name: "Create task", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Retry same change", exact: true }),
  ).toBeVisible();
  expect(await capture.boundingBox()).toEqual(captureBefore);
  await expect(capture.getByLabel("Task name", { exact: true })).toHaveValue(
    "Confirm this capture",
  );
  await expect(
    capture.getByRole("button", { name: "Cancel", exact: true }),
  ).toBeDisabled();
  await page
    .getByRole("button", { name: "Retry same change", exact: true })
    .click();
  await expect(capture).not.toBeVisible();
  const list = await (
    await page.request.get("/api/v1/tasks?date=2026-10-23&view=all")
  ).json();
  expect(list.items).toHaveLength(1);
  expect(list.items[0]).toMatchObject({
    title: "Confirm this capture",
    plannedDate: null,
  });
});

test("Tasks keeps search visible and checks subtasks directly with guarded exact retries", async ({
  page,
}, info) => {
  const registered = await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Task design",
      email: `task-design-${randomUUID()}@example.com`,
      password: "Synthetic-task-password-123",
    },
  });
  expect(registered.ok()).toBe(true);
  const result = await page.request.post("/api/v1/tasks", {
    headers: {
      Origin: "http://localhost:3100",
      "Idempotency-Key": randomUUID(),
    },
    data: {
      title: "Prepare for the move",
      notes: "Check the collection time",
      dueDate: "2026-11-06",
      plannedDate: "2026-11-07",
      priority: "high",
      subtasks: [
        { id: randomUUID(), title: "Confirm the van", completed: false },
        { id: randomUUID(), title: "Pack the kitchen", completed: false },
      ],
    },
  });
  expect(result.ok()).toBe(true);
  const created = await result.json();
  await page.goto("/tasks?date=2026-11-07");
  await expect(
    page.getByRole("searchbox", { name: "Search tasks", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Tasks views" }).getByRole("link"),
  ).toHaveCount(2);
  await expect(
    page.getByRole("link", { name: /Prepare for the move/ }),
  ).toContainText("Overdue");
  await page.screenshot({
    path: info.outputPath("tasks-list.png"),
    fullPage: true,
  });
  await page.getByRole("link", { name: /Prepare for the move/ }).click();
  const details = page.getByRole("region", {
    name: "Task details",
    exact: true,
  });
  await expect(
    details.getByRole("button", { name: "Delete task", exact: true }),
  ).toHaveCount(0);
  let dropped = false;
  const keys: string[] = [];
  await page.route(`**/api/v1/tasks/${created.id}`, async (route) => {
    if (route.request().method() === "PUT") {
      keys.push(route.request().headers()["idempotency-key"]!);
      if (!dropped) {
        dropped = true;
        await route.fetch();
        await route.abort();
        return;
      }
    }
    await route.continue();
  });
  await details
    .getByRole("button", { name: "Confirm the van", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Retry same change", exact: true }),
  ).toBeVisible();
  await expect(
    details.locator("..").getByRole("link", { expanded: true }),
  ).toHaveAttribute("aria-disabled", "true");
  await page.keyboard.press("Escape");
  await expect(details).toBeVisible();
  await page
    .getByRole("button", { name: "Retry same change", exact: true })
    .click();
  await expect(
    details.getByRole("button", { name: "Confirm the van", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
  const saved = await (
    await page.request.get(`/api/v1/tasks/${created.id}`)
  ).json();
  expect(saved.task.status).toBe("todo");
  expect(saved.task.notes).toBe("Check the collection time");
  expect(
    saved.task.subtasks.map((s: { completed: boolean }) => s.completed),
  ).toEqual([true, false]);
  const more = details.getByRole("button", {
    name: "Task actions",
    exact: true,
  });
  await more.focus();
  await page.keyboard.press("Enter");
  await expect(
    page.getByRole("menuitem", { name: "Archive task", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(more).toBeFocused();
  await expect(page).toHaveTitle(/Every168/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("tasks-detail.png"),
    fullPage: true,
  });
  await details.locator("..").getByRole("link", { expanded: true }).click();
  await page.getByRole("button", { name: /^Filter & sort/ }).click();
  await page
    .getByRole("button", { name: "Priority filter", exact: true })
    .click();
  await page.getByRole("menuitemradio", { name: "Low", exact: true }).click();
  await expect(
    page.getByText("No tasks match your filters.", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Reset filters", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: /Prepare for the move/ }),
  ).toBeVisible();
  await page.getByRole("link", { name: "New task", exact: true }).click();
  const editor = page.getByRole("region", { name: "Create task", exact: true });
  await expect(editor.locator("select")).toHaveCount(0);
  await expect(
    editor.getByRole("button", { name: "Section", exact: true }),
  ).toHaveCount(0);
  await expect(page).toHaveTitle("Create task · Every168");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("tasks-editor.png"),
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("Tasks uses one working list and keeps creation actions beside content headings", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  const headers = () => ({
    Origin: "http://localhost:3100",
    "Idempotency-Key": randomUUID(),
  });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Task navigation",
          email: `task-nav-${randomUUID()}@example.com`,
          password: "Synthetic-task-navigation-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  for (const title of ["Organized task", "Unassigned task"])
    expect(
      (
        await page.request.post("/api/v1/tasks", {
          headers: headers(),
          data: { title },
        })
      ).ok(),
    ).toBe(true);
  await page.goto("/tasks?date=2026-11-08");
  const tools = page.locator(".tasks-main > .domain-workspace-tools");
  await expect(
    tools.getByRole("button", { name: /^(New task|Create project)$/ }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("navigation", { name: "Task lists", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: /Organized task/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Unassigned task/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "New task", exact: true }),
  ).toHaveCount(1);
  await expect(
    page.getByRole("button", { name: "Add task", exact: true }),
  ).toHaveCount(0);
  const allHeading = page.locator(".section-heading").filter({
    has: page.getByRole("heading", { name: "Tasks", level: 2, exact: true }),
  });
  await allHeading.getByRole("link", { name: "New task", exact: true }).click();
  const createTask = page.getByRole("region", {
    name: "Create task",
    exact: true,
  });
  await expect(page).toHaveURL(/\/tasks\/new\?/);
  await expect(
    page.getByRole("dialog", { name: "Create task", exact: true }),
  ).toHaveCount(0);
  await expect(
    createTask.getByRole("link", { name: "Back to Tasks", exact: true }),
  ).toBeVisible();
  const titleBox = await createTask
    .getByLabel("Task name", { exact: true })
    .boundingBox();
  const footerBox = await createTask.locator(".creator-footer").boundingBox();
  expect(footerBox!.width).toBeCloseTo(titleBox!.width, 0);
  expect(footerBox!.y + footerBox!.height).toBeLessThanOrEqual(
    page.viewportSize()!.height,
  );
  await expect(
    createTask.getByLabel("Keep in Inbox for review", { exact: true }),
  ).toHaveCount(0);
  await createTask
    .getByLabel("Task name", { exact: true })
    .fill("Created from All");
  await createTask
    .getByRole("button", { name: "Create task", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: /Created from All/ }),
  ).toBeVisible();
  const nav = page.getByRole("navigation", {
    name: "Tasks views",
    exact: true,
  });
  await nav.getByRole("link", { name: "Tasks", exact: true }).click();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Tasks", level: 2, exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("tasks-all.png"),
    fullPage: true,
    caret: "initial",
  });
  await nav.getByRole("link", { name: "Projects", exact: true }).click();
  const projectsHeading = page.locator(".section-heading").filter({
    has: page.getByRole("heading", { name: "Projects", exact: true }),
  });
  await projectsHeading
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  const createProject = page.getByRole("dialog", {
    name: "Create project",
    exact: true,
  });
  await createProject
    .getByLabel("Project name", { exact: true })
    .fill("Navigation project");
  await createProject
    .getByRole("button", { name: "Create project", exact: true })
    .click();
  await page.getByRole("link", { name: /Navigation project/ }).click();
  const projectHeading = page.locator(".section-heading").filter({
    has: page.getByRole("heading", {
      name: "Navigation project",
      exact: true,
    }),
  });
  await projectHeading
    .getByRole("link", { name: "New task", exact: true })
    .click();
  await expect(
    createTask.getByRole("button", { name: "Project", exact: true }),
  ).toContainText("Navigation project");
  await createTask.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(
    tools.getByRole("button", { name: /^(New task|Create project)$/ }),
  ).toHaveCount(0);
  await expect(page).toHaveTitle(/Every168/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("tasks-project.png"),
    fullPage: true,
    caret: "initial",
  });
});

test("the working list filters projects/deadlines and sorts independently of the Day panel", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  const headers = () => ({
    Origin: "http://localhost:3100",
    "Idempotency-Key": randomUUID(),
  });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Working tasks",
          email: `working-${randomUUID()}@example.com`,
          password: "Synthetic-working-task-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  const project = await (
    await page.request.post("/api/v1/task-projects", {
      headers: headers(),
      data: { name: "Home jobs" },
    })
  ).json();
  for (const data of [
    {
      title: "High later",
      dueDate: "2026-11-20",
      priority: "high",
      projectId: project.id,
    },
    {
      title: "Soon low",
      dueDate: "2026-11-10",
      priority: "low",
      projectId: project.id,
    },
    { title: "Unassigned", priority: "medium" },
  ])
    expect(
      (
        await page.request.post("/api/v1/tasks", { headers: headers(), data })
      ).ok(),
    ).toBe(true);
  await page.goto("/tasks?date=2026-11-08");
  const rows = page.locator(".tasks-row-content strong");
  await expect(rows).toHaveText(["High later", "Soon low", "Unassigned"]);
  await expect(page.getByRole("link", { name: /High later/ })).toContainText(
    "Home jobs",
  );
  await expect(
    page.getByRole("navigation", { name: "Task lists" }),
  ).toHaveCount(0);
  if (info.project.name === "phone")
    await page.getByRole("button", { name: "Day", exact: true }).click();
  await page.getByRole("button", { name: "Next day", exact: true }).click();
  if (info.project.name === "phone")
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
  await expect(rows).toHaveText(["High later", "Soon low", "Unassigned"]);
  await page.getByRole("button", { name: /^Filter & sort/ }).click();
  await page.getByRole("button", { name: "Sort tasks", exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Deadline", exact: true })
    .click();
  await expect(rows).toHaveText(["Soon low", "High later", "Unassigned"]);
  await page.getByRole("button", { name: "Sort tasks", exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Priority", exact: true })
    .click();
  await expect(rows).toHaveText(["High later", "Unassigned", "Soon low"]);
  await page
    .getByRole("button", { name: "Filter by project", exact: true })
    .click();
  await page
    .getByRole("menuitemradio", { name: "Home jobs", exact: true })
    .click();
  await expect(rows).toHaveText(["High later", "Soon low"]);
  await page.getByLabel("Deadline from", { exact: true }).fill("2026-11-09");
  await page.getByLabel("Deadline through", { exact: true }).fill("2026-11-15");
  await expect(rows).toHaveText(["Soon low"]);
  await page.getByLabel("Deadline from", { exact: true }).fill("2026-11-30");
  await expect(page.locator("#tasks-date-error")).toContainText(
    "End date must be on or after start date.",
  );
  await page
    .getByRole("button", { name: "Reset filters", exact: true })
    .click();
  await expect(rows).toHaveText(["High later", "Soon low", "Unassigned"]);
  await page.getByRole("button", { name: "Task status", exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Completed", exact: true })
    .click();
  await expect(rows).toHaveCount(0);
  await page
    .getByRole("button", { name: "Reset filters", exact: true })
    .click();
  await expect(rows).toHaveCount(3);
  await expect(page).toHaveTitle(/Every168/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("tasks-working-filters.png"),
    fullPage: true,
    caret: "initial",
  });
});

test("task creator restores list filters, inherits projects and validates direct entry", async ({
  page,
}) => {
  const headers = () => ({
    Origin: "http://localhost:3100",
    "Idempotency-Key": randomUUID(),
  });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Task creator",
          email: `task-creator-${randomUUID()}@example.com`,
          password: "Synthetic-task-creator-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  const projectResponse = await page.request.post("/api/v1/task-projects", {
    headers: headers(),
    data: { name: "Home project" },
  });
  expect(projectResponse.ok()).toBe(true);
  const project = await projectResponse.json();
  await page.goto(
    `/tasks?date=2026-11-08&q=Prepare&sort=priority&filterProject=${project.id}&status=all&dueFrom=2026-11-01`,
  );
  await expect(
    page.getByRole("searchbox", { name: "Search tasks" }),
  ).toHaveValue("Prepare");
  await page.getByRole("link", { name: "New task", exact: true }).click();
  const creator = page.getByRole("region", {
    name: "Create task",
    exact: true,
  });
  await expect(
    creator.getByRole("button", { name: "Project", exact: true }),
  ).toContainText("Home project");
  await creator.getByLabel("Task name", { exact: true }).fill("Prepare lunch");
  await fillCalendarField(page, "Due date", "2026-11-12");
  await creator
    .getByRole("button", { name: "Create task", exact: true })
    .click();
  await expect(page.getByRole("link", { name: /Prepare lunch/ })).toBeVisible();
  const destination = new URL(page.url());
  expect(destination.pathname).toBe("/tasks");
  expect(destination.searchParams.get("q")).toBe("Prepare");
  expect(destination.searchParams.get("filterProject")).toBe(project.id);
  expect(destination.searchParams.get("sort")).toBe("priority");
  expect(destination.searchParams.get("status")).toBe("all");
  await page.getByRole("button", { name: /^Filter & sort/ }).click();
  await expect(page.getByLabel("Deadline from", { exact: true })).toHaveValue(
    "2026-11-01",
  );
  await page.goto(
    "/tasks/new?date=2026-11-08&returnTo=https%3A%2F%2Fexample.com",
  );
  await expect(
    creator.getByRole("link", { name: "Back to Tasks", exact: true }),
  ).toHaveAttribute("href", "/tasks?date=2026-11-08");
  await page.reload();
  await expect(creator.getByLabel("Task name", { exact: true })).toBeVisible();
  await page.goto("/tasks/new?projectId=invalid");
  await expect(
    page.getByText("Choose a valid project before creating a task.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(page.getByLabel("Task name", { exact: true })).toHaveCount(0);
});

test("task creator hydrates consistently on direct loads, refresh and domain navigation", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /hydrat|server rendered|didn.t match/i.test(message.text())
    )
      errors.push(message.text());
  });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: { Origin: "http://localhost:3100" },
        data: {
          name: "Task hydration",
          email: `task-hydration-${randomUUID()}@example.com`,
          password: "Synthetic-task-hydration-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  const checkCreator = async () => {
    await expect(page).toHaveTitle("Create task · Every168");
    await expect(
      page.locator(".creator-workspace .domain-creator-content"),
    ).toBeVisible();
    await expect(
      page.getByRole("group", { name: "Task fields", exact: true }),
    ).toHaveAttribute("tabindex", "0");
    await expect(page.locator(".domain-day-scope").first()).toBeAttached();
    await expect(page.getByLabel("Task name", { exact: true })).toBeVisible();
    expect(errors).toEqual([]);
  };
  await page.goto("/tasks/new?date=2026-11-08");
  await checkCreator();
  await page.reload();
  await checkCreator();
  await page.getByRole("link", { name: "Back to Tasks", exact: true }).click();
  await page.getByRole("link", { name: "New task", exact: true }).click();
  await checkCreator();
  await page.getByRole("link", { name: "Back to Tasks", exact: true }).click();
  await openSection(page, "Routines");
  await expect(
    page.getByRole("heading", { name: "Routines", exact: true, level: 1 }),
  ).toBeVisible();
  await expect(page.locator(".creator-workspace")).toHaveCount(0);
  await openSection(page, "Tasks");
  await page.getByRole("link", { name: "New task", exact: true }).click();
  await checkCreator();
});

test("task creator uses shared dates and fields, compact optional details and ordered subtasks", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  const headers = () => ({
    Origin: "http://localhost:3100",
    "Idempotency-Key": randomUUID(),
  });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Task creator design",
          email: `task-design-${randomUUID()}@example.com`,
          password: "Synthetic-task-design-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  const response = await page.request.post("/api/v1/task-projects", {
    headers: headers(),
    data: { name: "Personal" },
  });
  expect(response.ok()).toBe(true);
  const project = await response.json();
  await page.goto("/tasks/new?date=2026-11-08");
  const creator = page.getByRole("region", {
    name: "Create task",
    exact: true,
  });
  await expect(page).toHaveTitle("Create task · Every168");
  await expect(
    creator.locator('input[type="date"], select, label button'),
  ).toHaveCount(0);
  await expect(creator.getByLabel("Tags", { exact: true })).toBeHidden();
  await expect(
    creator.getByRole("button", { name: "Priority", exact: true }),
  ).toHaveCount(0);
  await creator
    .getByLabel("Task name", { exact: true })
    .fill("Organize documents");
  expect(
    await creator
      .getByLabel("Task name", { exact: true })
      .evaluate((node) => getComputedStyle(node).fontWeight),
  ).toBe("400");
  await fillCalendarField(page, "Due date", "2026-11-12");
  await expect(
    creator.getByRole("button", { name: "Due date", exact: true }),
  ).toContainText("Nov 12");
  await creator
    .getByRole("button", { name: "Clear due date", exact: true })
    .click();
  await expect(
    creator.getByRole("button", { name: "Due date", exact: true }),
  ).toContainText("Choose date");
  await fillCalendarField(page, "Due date", "2026-11-12");
  await creator.getByRole("button", { name: "Repeat", exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Weekly", exact: true })
    .click();
  await fillCalendarField(page, "Repeat through", "2026-11-30");
  await creator.getByRole("button", { name: "Project", exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "Personal", exact: true })
    .click();
  await expect(
    creator.getByRole("button", { name: "Section", exact: true }),
  ).toHaveCount(0);
  await creator
    .getByRole("button", { name: "Add subtask", exact: true })
    .click();
  await creator.getByLabel("Subtask 1", { exact: true }).fill("Sort files");
  await creator
    .getByRole("button", { name: "Add subtask", exact: true })
    .click();
  await creator
    .getByLabel("Subtask 2", { exact: true })
    .fill("Collect receipts");
  await creator
    .getByRole("button", { name: "Reorder subtask 2", exact: true })
    .press("ArrowUp");
  await expect(creator.getByLabel("Subtask 1", { exact: true })).toHaveValue(
    "Collect receipts",
  );
  await expect(creator.getByRole("checkbox")).toHaveCount(0);
  await creator
    .getByRole("button", { name: "Add subtask", exact: true })
    .click();
  await creator.getByLabel("Subtask 3", { exact: true }).fill("Remove this");
  await creator
    .getByRole("button", { name: "Remove subtask 3", exact: true })
    .click();
  await creator
    .getByRole("button", { name: "Toggle task notes", exact: true })
    .click();
  await creator
    .getByLabel("Task notes", { exact: true })
    .fill("Keep original copies.");
  await creator.getByText("More options", { exact: true }).click();
  await creator.getByRole("button", { name: "Priority", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "High", exact: true }).click();
  await fillCalendarField(page, "Planned day", "2026-11-10");
  await creator.getByLabel("Tags", { exact: true }).fill("home, admin");
  expect(
    await creator
      .getByLabel("Tags", { exact: true })
      .evaluate((node) => getComputedStyle(node).fontWeight),
  ).toBe("400");
  const header = creator.locator(".editor-heading");
  const footer = creator.locator(".creator-footer");
  const headerBefore = await header.boundingBox(),
    footerBefore = await footer.boundingBox();
  const body = creator.getByRole("group", { name: "Task fields", exact: true });
  await body.evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  expect(await header.boundingBox()).toEqual(headerBefore);
  expect(await footer.boundingBox()).toEqual(footerBefore);
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("task-creator-options.png"),
    caret: "initial",
  });
  await creator
    .getByRole("button", { name: "Create task", exact: true })
    .click();
  await expect(
    page.getByRole("link", { name: /Organize documents/ }),
  ).toBeVisible();
  const saved = await (
    await page.request.get("/api/v1/tasks?date=2026-11-08&view=all")
  ).json();
  expect(saved.items[0]).toMatchObject({
    title: "Organize documents",
    dueDate: "2026-11-12",
    plannedDate: "2026-11-10",
    projectId: project.id,
    priority: "high",
    tags: ["home", "admin"],
    notes: "Keep original copies.",
    repeat: { frequency: "weekly", until: "2026-11-30" },
  });
  expect(
    saved.items[0].subtasks.map((item: { title: string }) => item.title),
  ).toEqual(["Collect receipts", "Sort files"]);
});

test("inline task capture saves with Enter, inherits project context and safely retries", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  const headers = () => ({
    Origin: "http://localhost:3100",
    "Idempotency-Key": randomUUID(),
  });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Quick capture",
          email: `quick-${randomUUID()}@example.com`,
          password: "Synthetic-quick-capture-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/tasks?date=2026-11-08");
  const input = page.getByLabel("Quick task name", { exact: true });
  const requests: {
    key: string;
    value: { title: string; projectId: string | null };
  }[] = [];
  let drop = false;
  await page.route("**/api/v1/tasks", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    requests.push({
      key: route.request().headers()["idempotency-key"]!,
      value: route.request().postDataJSON(),
    });
    if (drop) {
      drop = false;
      await route.fetch();
      await route.abort();
    } else await route.continue();
  });
  await input.fill("   ");
  await input.press("Enter");
  expect(requests).toHaveLength(0);
  await input.fill("Book a van");
  await input.dispatchEvent("keydown", { key: "Enter", isComposing: true });
  expect(requests).toHaveLength(0);
  await input.press("Enter");
  await expect(page.getByRole("link", { name: /Book a van/ })).toBeVisible();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  const projectResponse = await page.request.post("/api/v1/task-projects", {
    headers: headers(),
    data: { name: "Moving" },
  });
  expect(projectResponse.ok()).toBe(true);
  const project = await projectResponse.json();
  await page.goto(`/tasks?date=2026-11-08&view=projects&project=${project.id}`);
  await expect(
    page.getByRole("heading", { name: "Moving", exact: true }),
  ).toBeVisible();
  await input.fill("Confirm the truck");
  const capture = page.getByRole("form", {
    name: "Quick add task",
    exact: true,
  });
  const before = await capture.boundingBox();
  drop = true;
  await input.press("Enter");
  await expect(
    page.getByRole("button", { name: "Retry same change", exact: true }),
  ).toBeVisible();
  await expect(input).toBeDisabled();
  expect(await capture.boundingBox()).toEqual(before);
  if (info.project.name === "phone")
    await page.getByRole("button", { name: "Day", exact: true }).click();
  const panel =
    info.project.name === "phone"
      ? page.getByRole("dialog", { name: "Your day", exact: true })
      : page.getByRole("complementary", {
          name: "Tasks day panel",
          exact: true,
        });
  await panel.getByRole("button", { name: "Next day", exact: true }).click();
  await expect(page).toHaveURL(/date=2026-11-09/);
  if (info.project.name === "phone")
    await panel
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
  await openSection(page, "Food");
  await expect(page).toHaveURL(/\/tasks\?/);
  await expect(input).toHaveValue("Confirm the truck");
  await page
    .getByRole("button", { name: "Retry same change", exact: true })
    .click();
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await expect(
    page.getByRole("link", { name: /Confirm the truck/ }),
  ).toBeVisible();
  expect(requests).toHaveLength(3);
  expect(requests[1]).toEqual(requests[2]);
  const saved = await (
    await page.request.get("/api/v1/tasks?date=2026-11-09&view=all")
  ).json();
  expect(saved.items).toHaveLength(2);
  expect(
    saved.items.find((task: { title: string }) => task.title === "Book a van"),
  ).toMatchObject({ projectId: null, dueDate: null, plannedDate: null });
  expect(
    saved.items.find(
      (task: { title: string }) => task.title === "Confirm the truck",
    ),
  ).toMatchObject({ projectId: project.id, dueDate: null, plannedDate: null });
  await input.fill("Unsaved capture");
  await page
    .getByRole("link", { name: "Back to Projects", exact: true })
    .click();
  const discard = page.getByRole("dialog", {
    name: "Discard changes?",
    exact: true,
  });
  await discard
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  await expect(input).toHaveValue("Unsaved capture");
  await page
    .getByRole("link", { name: "Back to Projects", exact: true })
    .click();
  await discard
    .getByRole("button", { name: "Discard changes", exact: true })
    .click();
  await page
    .getByRole("navigation", { name: "Tasks views", exact: true })
    .getByRole("link", { name: "Tasks", exact: true })
    .click();
  await expect(input).toHaveValue("");
  await expect(
    page.getByRole("link", { name: "New task", exact: true }),
  ).toHaveCount(1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("tasks-inline-capture.png"),
    caret: "initial",
  });
});

test("task cards expand inline and completion stays visible until explicitly unchecked", async ({
  page,
}, info) => {
  await page.setViewportSize(
    info.project.name === "phone"
      ? { width: 320, height: 844 }
      : { width: 1440, height: 900 },
  );
  const headers = () => ({
    Origin: "http://localhost:3100",
    "Idempotency-Key": randomUUID(),
  });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Task cards",
          email: `task-cards-${randomUUID()}@example.com`,
          password: "Synthetic-task-cards-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  const records = [];
  for (const data of [
    {
      title: "Review paperwork",
      notes: "Keep the original copies.",
      subtasks: [
        { id: randomUUID(), title: "Check receipts", completed: false },
      ],
    },
    { title: "Call the garage" },
    { title: "Book an appointment" },
  ]) {
    const response = await page.request.post("/api/v1/tasks", {
      headers: headers(),
      data,
    });
    expect(response.ok()).toBe(true);
    records.push(await response.json());
  }
  const task = records[0];
  // Existing links used the old unfinished-only status: completion must stay visible there too.
  await page.goto("/tasks?date=2026-11-08&status=active");
  await expect(page.locator(".tasks-row")).toHaveCount(3);
  const taskCards = page.locator(".tasks-row");
  const originalTitles = await taskCards
    .locator(".tasks-row-summary strong")
    .allTextContents();
  const card = taskCards.filter({
    has: page.getByRole("link", { name: /^Review paperwork/ }),
  });
  const collapsedBounds = await card.boundingBox();
  const secondBounds = await taskCards.nth(1).boundingBox();
  expect(collapsedBounds!.x).toBe(secondBounds!.x);
  expect(collapsedBounds!.width).toBe(secondBounds!.width);
  // Check an ordinary collapsed card in the middle of the list, not just an open detail.
  const middleCard = taskCards.filter({
    has: page.getByRole("link", { name: /^Call the garage/ }),
  });
  await page
    .getByRole("button", { name: "Complete Call the garage", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Reopen Call the garage", exact: true }),
  ).toBeEnabled();
  await expect(taskCards).toHaveCount(3);
  expect(
    await taskCards.locator(".tasks-row-summary strong").allTextContents(),
  ).toEqual(originalTitles);
  const completedMiddleBounds = await middleCard.boundingBox();
  expect(completedMiddleBounds!.y).toBe(secondBounds!.y);
  expect(completedMiddleBounds!.width).toBe(secondBounds!.width);
  await expect(
    middleCard.locator(".tasks-row-title .task-completion-stamp"),
  ).toContainText("Completed");
  await expect(
    middleCard.locator(".task-completion-stamp time"),
  ).toHaveAttribute("datetime", /.+/);
  await page.screenshot({
    path: info.outputPath("task-completed-in-place.png"),
    caret: "initial",
  });
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Reopen Call the garage", exact: true }),
  ).toBeEnabled();
  await expect(taskCards).toHaveCount(3);
  expect(
    await taskCards.locator(".tasks-row-summary strong").allTextContents(),
  ).toEqual(originalTitles);
  await page
    .getByRole("button", { name: "Reopen Call the garage", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Complete Call the garage", exact: true }),
  ).toBeEnabled();
  await expect(middleCard).toHaveAttribute("data-completed", "false");
  // The padding at the card edge opens it, not just its title line.
  await card.click({ position: { x: collapsedBounds!.width - 4, y: 4 } });
  const details = page.getByRole("region", {
    name: "Task details",
    exact: true,
  });
  await expect(details).toContainText("Keep the original copies.");
  const expandedBounds = await card.boundingBox();
  expect(expandedBounds!.x).toBe(collapsedBounds!.x);
  expect(expandedBounds!.width).toBe(collapsedBounds!.width);
  await expect(
    page.getByRole("dialog", { name: "Task details", exact: true }),
  ).toHaveCount(0);
  await expect(
    details.getByText("No time reserved yet.", { exact: true }),
  ).toHaveCount(0);
  await expect(
    details.getByText("No actual time recorded.", { exact: true }),
  ).toHaveCount(0);
  await details
    .getByRole("button", { name: "Check receipts", exact: true })
    .click();
  await expect(
    details.getByRole("button", { name: "Check receipts", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const beforeCompletion = await card.boundingBox();
  await page
    .getByRole("button", { name: "Complete Review paperwork", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Reopen Review paperwork", exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByRole("link", { name: /^Review paperwork/ }),
  ).toBeVisible();
  await expect(card).toHaveAttribute("data-completed", "true");
  await expect(
    card.locator(".tasks-row-title .task-completion-stamp"),
  ).toContainText("Completed");
  await expect(details.locator(".task-completion-stamp")).toHaveCount(0);
  expect(
    await taskCards.locator(".tasks-row-summary strong").allTextContents(),
  ).toEqual(originalTitles);
  const afterCompletion = await card.boundingBox();
  expect(afterCompletion!.x).toBe(beforeCompletion!.x);
  expect(afterCompletion!.y).toBe(beforeCompletion!.y);
  expect(afterCompletion!.width).toBe(beforeCompletion!.width);
  expect(
    await card
      .locator(".tasks-row-content strong")
      .evaluate((node) => getComputedStyle(node).textDecorationLine),
  ).toBe("none");
  const completed = (
    await (await page.request.get(`/api/v1/tasks/${task.id}`)).json()
  ).task;
  const timezone = (await (await page.request.get("/api/v1/me")).json())
    .preferences.timezone;
  const day = new Intl.DateTimeFormat("en-CA", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(completed.completedAt));
  let activity = await (
    await page.request.get(`/api/v1/calendar/activity?from=${day}&to=${day}`)
  ).json();
  expect(
    activity.entries.filter(
      (entry: { source: { type: string; id: string } }) =>
        entry.source.type === "task_completion" && entry.source.id === task.id,
    ),
  ).toHaveLength(1);
  await page
    .getByRole("button", { name: "Reopen Review paperwork", exact: true })
    .click();
  await expect(
    page.getByRole("button", {
      name: "Complete Review paperwork",
      exact: true,
    }),
  ).toBeEnabled();
  activity = await (
    await page.request.get(`/api/v1/calendar/activity?from=${day}&to=${day}`)
  ).json();
  expect(
    activity.entries.filter(
      (entry: { source: { type: string; id: string } }) =>
        entry.source.type === "task_completion" && entry.source.id === task.id,
    ),
  ).toHaveLength(0);
  expect(
    (await (await page.request.get(`/api/v1/tasks/${task.id}`)).json()).task
      .completedAt,
  ).toBeNull();
  await details.getByRole("button", { name: "Edit task", exact: true }).click();
  await expect(
    page.getByRole("button", {
      name: "Complete Review paperwork",
      exact: true,
    }),
  ).toBeDisabled();
  await details
    .getByLabel("Task name", { exact: true })
    .fill("An unsaved rename");
  await page.getByRole("link", { name: /^Review paperwork/ }).click();
  await page
    .getByRole("dialog", { name: "Discard changes?", exact: true })
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  await expect(details.getByLabel("Task name", { exact: true })).toHaveValue(
    "An unsaved rename",
  );
  await details.getByRole("button", { name: "Cancel", exact: true }).click();
  await page
    .getByRole("dialog", { name: "Discard unsaved changes?", exact: true })
    .getByRole("button", { name: "Discard", exact: true })
    .click();
  await expect(
    details.getByRole("button", { name: "Edit task", exact: true }),
  ).toBeVisible();
  await details
    .getByRole("button", { name: "Schedule work", exact: true })
    .click();
  await expect(details.getByLabel("Duration", { exact: true })).toHaveText(
    "60 min",
  );
  await fillCalendarField(page, "End", "2026-11-08T09:00");
  await details
    .getByRole("button", { name: "Schedule work", exact: true })
    .click();
  await expect(
    details.getByText("End must be after start.", { exact: true }),
  ).toBeVisible();
  await expect(
    details.getByRole("button", { name: "End date", exact: true }),
  ).toBeFocused();
  await fillCalendarField(page, "End", "2026-11-08T10:30");
  await expect(details.getByLabel("Duration", { exact: true })).toHaveText(
    "90 min",
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("task-schedule-inline.png"),
    caret: "initial",
  });
  await details
    .getByRole("button", { name: "Back to task", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Discard these time changes?", exact: true })
    .getByRole("button", { name: "Discard", exact: true })
    .click();
  await details
    .getByRole("button", { name: "Log actual time", exact: true })
    .click();
  await expect(
    details.getByRole("heading", { name: "Log actual time", exact: true }),
  ).toBeVisible();
  await details
    .getByRole("button", { name: "Back to task", exact: true })
    .click();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("tasks-inline-cards.png"),
    caret: "initial",
  });
  // Deep links still open inline when the selected task is outside the filtered page.
  await page.goto(`/tasks?task=${task.id}&q=No%20matching%20task`);
  await expect(
    page.getByRole("heading", { name: "Review paperwork", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("dialog", { name: "Task details", exact: true }),
  ).toHaveCount(0);
  await expect(details).toContainText("Keep the original copies.");
});
