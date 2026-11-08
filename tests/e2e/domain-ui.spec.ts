import { randomUUID } from "node:crypto";
import { expect, test, type Locator, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function appearance(element: Locator) {
  return element.evaluate((e) => {
    const s = getComputedStyle(e);
    return {
      padding: s.padding,
      fontSize: s.fontSize,
      weight: s.fontWeight,
      color: s.color,
      radius: s.borderRadius,
      minHeight: s.minHeight,
    };
  });
}
async function fits(page: Page) {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
}

test("domains share gutters, form rhythm, Back and Notes controls", async ({
  page,
}, info) => {
  await page.setViewportSize(
    info.project.name === "phone"
      ? { width: 320, height: 844 }
      : info.project.name === "tablet"
        ? { width: 1024, height: 900 }
        : { width: 1440, height: 900 },
  );
  const register = await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Domain UI",
      email: `domain-ui-${randomUUID()}@example.com`,
      password: "Synthetic-ui-standards-password-123",
    },
  });
  expect(register.ok()).toBe(true);
  await page.goto("/fitness");
  await expect(
    page.getByRole("heading", { name: "My workouts", exact: true }),
  ).toBeVisible();
  const headingStyle = await appearance(
    page.getByRole("heading", { name: "My workouts", exact: true }),
  );
  expect(headingStyle.fontSize).toBe("20px");
  expect(headingStyle.weight).toBe("600");
  const workoutSearch = page.getByRole("searchbox", {
    name: "Search workouts",
    exact: true,
  });
  const searchStyle = await appearance(workoutSearch);
  expect(searchStyle.fontSize).toBe(
    info.project.name === "phone" ? "16px" : "14px",
  );
  expect(searchStyle.weight).toBe("400");
  const searchBoxStyle = await appearance(
    page.locator(".fitness-workout-search"),
  );
  expect(
    (await page.locator(".fitness-workout-search").boundingBox())!.height,
  ).toBe(44);
  await page.getByRole("link", { name: "Exercises", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Exercise library", exact: true }),
  ).toBeVisible();
  expect(
    await appearance(
      page.getByRole("heading", { name: "Exercise library", exact: true }),
    ),
  ).toEqual(headingStyle);
  expect(
    await appearance(
      page.getByRole("searchbox", { name: "Find an exercise", exact: true }),
    ),
  ).toEqual(searchStyle);
  expect(
    await appearance(page.locator(".fitness-library-toolbar .fitness-search")),
  ).toEqual(searchBoxStyle);
  const filters = page.getByRole("button", { name: "Filters", exact: true });
  expect((await filters.boundingBox())!.height).toBe(44);
  expect((await appearance(filters)).fontSize).toBe("14px");
  await filters.click();
  const sort = page.getByRole("button", {
    name: "Sort exercises",
    exact: true,
  });
  expect((await sort.boundingBox())!.height).toBe(44);
  expect((await appearance(sort)).padding).toBe("8px 12px");
  await sort.click();
  await page.getByRole("option", { name: "Name Z–A", exact: true }).click();
  await expect(sort).toContainText("Name Z–A");
  const favourite = page.getByRole("button", {
    name: "Favourites",
    exact: true,
  });
  await page
    .getByRole("searchbox", { name: "Find an exercise", exact: true })
    .focus();
  await page.keyboard.press("Tab");
  await expect(favourite).toBeFocused();
  await expect(page.getByRole("tooltip")).toHaveText("Show favourites");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("tooltip")).toHaveCount(0);
  await fits(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("fitness-controls.png"),
    fullPage: false,
  });
  await page.getByRole("link", { name: "Training", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "My workouts", exact: true }),
  ).toBeVisible();
  const gutter = await page
    .locator(".fitness-library-host")
    .evaluate((e) => getComputedStyle(e).paddingLeft);
  expect(gutter).toBe(info.project.name === "phone" ? "12px" : "16px");
  await page.getByRole("link", { name: "Create workout", exact: true }).click();
  const back = page.getByRole("button", {
    name: "Back to Fitness",
    exact: true,
  });
  await expect(back).toBeVisible();
  const backStyle = await appearance(back);
  expect(backStyle.padding).toBe(
    info.project.name === "phone" ? "8px 13px" : "8px 12px",
  );
  expect(backStyle.minHeight).toBe("44px");
  const scroll = page.locator(".fitness-builder-scroll").first();
  expect(await scroll.evaluate((e) => getComputedStyle(e).paddingTop)).toBe(
    gutter,
  );
  const fitnessNotes = page.locator(".notes-editor > summary").first();
  await expect(fitnessNotes).toBeVisible();
  const notesStyle = await appearance(fitnessNotes);
  await fitnessNotes.click();
  const fitnessNoteField = page.locator(".notes-editor textarea").first();
  await fitnessNoteField.focus();
  expect(
    await fitnessNoteField.evaluate(
      (e) =>
        getComputedStyle(e.closest(".notes-editor")!, "::after").borderRadius,
    ),
  ).toBe("11px"); // 8px corner plus the 3px outer focus ring.
  await fits(page);
  await page.screenshot({
    path: info.outputPath("fitness-normalized.png"),
    fullPage: false,
  });
  const workoutWidths = new Map<number, number>();
  const checkWorkoutGeometry = async () => {
    const paneLocator = page.locator(".fitness-primary-pane:visible");
    await expect
      .poll(
        async () => {
          const pane = (await paneLocator.boundingBox())!;
          const field = (await page
            .getByLabel("Workout name", { exact: true })
            .boundingBox())!;
          const gutter = await paneLocator.evaluate((e) =>
            parseFloat(getComputedStyle(e).getPropertyValue("--page-gutter")),
          );
          return Math.max(
            Math.abs(field.x - pane.x - gutter),
            Math.abs(pane.x + pane.width - field.x - field.width - gutter),
          );
        },
        { message: "Workout fields use exactly one page gutter on both sides" },
      )
      .toBeLessThan(1);
    const pane = await paneLocator.boundingBox();
    const field = await page
      .getByLabel("Workout name", { exact: true })
      .boundingBox();
    const actions = page.locator(".fitness-builder-save-actions");
    const footer = await actions.boundingBox();
    expect(
      Math.abs(
        field!.x - pane!.x - (pane!.x + pane!.width - field!.x - field!.width),
      ),
    ).toBeLessThanOrEqual(1);
    expect(Math.abs(footer!.x - field!.x)).toBeLessThan(1);
    expect(Math.abs(footer!.width - field!.width)).toBeLessThan(1);
    const buttons = await actions.locator("button").all();
    expect(buttons).toHaveLength(2);
    const first = await buttons[0]!.boundingBox(),
      second = await buttons[1]!.boundingBox();
    expect(Math.abs(first!.width - second!.width)).toBeLessThan(1);
    expect(first!.width + second!.width + 8).toBeCloseTo(field!.width, 0);
    const inset = await paneLocator.evaluate((e) =>
      parseFloat(getComputedStyle(e).getPropertyValue("--page-gutter")),
    );
    expect(field!.width).toBeCloseTo(pane!.width - 2 * inset, 0);
    workoutWidths.set(page.viewportSize()!.width, field!.width);
  };
  await checkWorkoutGeometry();
  if (info.project.name === "desktop") {
    const alteredScrollbar = await page.addStyleTag({
      content:
        ".fitness-builder-scroll::-webkit-scrollbar, .fitness-builder-footer::-webkit-scrollbar { width: 12px !important; }",
    });
    await checkWorkoutGeometry();
    await alteredScrollbar.evaluate((element) => element.remove());
    await checkWorkoutGeometry();
  }
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ ...viewport, height: 420 });
  await checkWorkoutGeometry();
  await page.setViewportSize(viewport);
  if (info.project.name === "desktop") {
    for (const width of [1280, 1120, 1151]) {
      await page.setViewportSize({ width, height: 900 });
      await checkWorkoutGeometry();
    }
    await page.setViewportSize({ width: 2560, height: 1440 });
    await checkWorkoutGeometry();
    expect(
      (await page.getByLabel("Workout name", { exact: true }).boundingBox())!
        .width,
    ).toBeGreaterThan(760);
    await page.setViewportSize(viewport);
  }
  await back.click();

  await page.goto("/food");
  const nutritionHeading = page.getByRole("heading", {
    name: "Today’s nutrition",
    exact: true,
  });
  await expect(nutritionHeading).toBeVisible();
  expect(await appearance(nutritionHeading)).toEqual(headingStyle);
  await page.goto("/food?view=meals");
  const mealSearch = page.getByRole("searchbox", {
    name: "Search meals",
    exact: true,
  });
  await expect(mealSearch).toBeVisible();
  expect(await appearance(mealSearch)).toEqual(searchStyle);
  expect(
    await appearance(page.locator(".food-library-filters .search-field")),
  ).toEqual(searchBoxStyle);
  await page.getByRole("link", { name: "Create meal", exact: true }).click();
  const meal = page.getByRole("region", { name: "Create meal", exact: true });
  await expect(meal).toBeVisible();
  expect(
    await appearance(
      meal.getByRole("link", { name: "Back to Meals", exact: true }),
    ),
  ).toEqual(backStyle);
  expect(await appearance(meal.locator(".notes-editor > summary"))).toEqual(
    notesStyle,
  );
  expect(
    await meal
      .locator(".form-scroll-body > fieldset")
      .evaluate((e) => getComputedStyle(e).gap),
  ).toBe("16px");
  await meal
    .getByRole("button", { name: "Toggle meal notes", exact: true })
    .click();
  await meal.getByLabel("Meal notes", { exact: true }).focus();
  for (const [width, workoutWidth] of workoutWidths) {
    await page.setViewportSize({ width, height: viewport.height });
    await expect
      .poll(
        async () =>
          (await meal.getByLabel("Meal name", { exact: true }).boundingBox())!
            .width,
      )
      .toBeCloseTo(workoutWidth, 0);
    const mealWidth = (await meal
      .getByLabel("Meal name", { exact: true })
      .boundingBox())!.width;
    expect(mealWidth, `Meal and workout inputs at ${width}px`).toBeCloseTo(
      workoutWidth,
      0,
    );
  }
  await page.setViewportSize(viewport);
  const mealFrame = await page.locator(".food-main").boundingBox();
  const mealRow = await meal
    .getByLabel("Meal name", { exact: true })
    .boundingBox();
  const mealFooter = await meal.locator(".form-footer").boundingBox();
  expect(
    Math.abs(
      mealRow!.x -
        mealFrame!.x -
        (mealFrame!.x + mealFrame!.width - mealRow!.x - mealRow!.width),
    ),
  ).toBeLessThan(1);
  expect(mealFooter!.x).toBeCloseTo(mealRow!.x, 0);
  expect(mealFooter!.width).toBeCloseTo(mealRow!.width, 0);
  const cancel = await meal
    .getByRole("button", { name: "Cancel", exact: true })
    .boundingBox();
  const save = await meal
    .getByRole("button", { name: "Save meal", exact: true })
    .boundingBox();
  expect(cancel!.width).toBeCloseTo(save!.width, 0);
  expect(cancel!.width + save!.width + 8).toBeCloseTo(mealRow!.width, 0);
  await fits(page);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("food-normalized.png"),
    fullPage: info.project.name !== "phone",
  });
  await meal.getByRole("link", { name: "Back to Meals", exact: true }).click();

  for (const [url, content, nav] of [
    ["/food", ".food-content", ".food-nav"],
    ["/tasks", ".tasks-content", ".tasks-nav"],
  ]) {
    await page.goto(url!);
    const element = page.locator(content!);
    await expect(element).toBeVisible();
    expect(await element.evaluate((e) => getComputedStyle(e).paddingLeft)).toBe(
      gutter,
    );
    expect(
      await page.locator(nav!).evaluate((e) => getComputedStyle(e).paddingLeft),
    ).toBe(gutter);
    await fits(page);
    if (url === "/tasks")
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  }
  if (info.project.name === "desktop") {
    await page.setViewportSize({ width: 2560, height: 1440 });
    await page.goto("/food?view=meals");
    const nav = await page.locator(".food-nav").boundingBox();
    const content = await page.locator(".food-content").boundingBox();
    expect(Math.abs(nav!.x - content!.x)).toBeLessThan(1);
    expect(content!.width).toBe(932);
    await fits(page);
  }
});
