import { randomUUID } from "node:crypto";
import { expect, test, type Locator } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.use({ actionTimeout: 10000 });

async function titleStyle(title: Locator) {
  await expect(title).toBeVisible();
  return title.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      font: style.fontSize,
      weight: style.fontWeight,
      color: style.color,
      lineHeight: style.lineHeight,
    };
  });
}

async function centeredHeader(title: Locator, back: Locator, action?: Locator) {
  const header = title.locator("..");
  const row = (await header.boundingBox())!;
  const text = (await title.boundingBox())!;
  const left = (await back.boundingBox())!;
  await expect(back.locator("svg")).toBeVisible();
  const arrow = (await back.locator("svg").boundingBox())!;
  expect(left.x, "Back target starts at the form/header edge").toBeCloseTo(
    row.x,
    0,
  );
  expect(left.height).toBeGreaterThanOrEqual(44);
  expect(left.width).toBeGreaterThanOrEqual(44);
  expect(
    arrow.x,
    "Arrow aligns to the edge without moving its hit area outside",
  ).toBeCloseTo(left.x, 0);
  expect(arrow.x + arrow.width).toBeLessThanOrEqual(left.x + left.width);
  expect(text.x + text.width / 2).toBeCloseTo(row.x + row.width / 2, 0);
  expect(left.y + left.height / 2).toBeCloseTo(text.y + text.height / 2, 0);
  expect(left.x + left.width).toBeLessThanOrEqual(text.x);
  {
    await back.hover();
    const hovered = (await back.boundingBox())!;
    expect(hovered.x).toBeCloseTo(row.x, 0);
    expect(hovered.x + hovered.width).toBeLessThanOrEqual(row.x + row.width);
    await expect(back).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect
      .poll(() =>
        back.evaluate(
          (element) => getComputedStyle(element, "::before").opacity,
        ),
      )
      .toBe("1");
    expect(
      await back.evaluate(
        (element) => getComputedStyle(element, "::before").backgroundColor,
      ),
    ).toBe("rgb(238, 240, 235)");
    await expect
      .poll(() =>
        back.evaluate(
          (element) => getComputedStyle(element, "::before").insetInlineEnd,
        ),
      )
      .toBe("0px");
    await expect(back.locator("svg")).toHaveCSS("transform", "none");
    const hoverArrow = (await back.locator("svg").boundingBox())!;
    const inset = await back.evaluate((element) =>
      parseFloat(getComputedStyle(element).paddingLeft),
    );
    expect(hoverArrow.x - hovered.x).toBeCloseTo(inset, 0);
    const label = back.locator(".editor-back-label");
    if (await label.isVisible()) {
      const labelBox = (await label.boundingBox())!;
      expect(
        hovered.x + hovered.width - labelBox.x - labelBox.width,
      ).toBeCloseTo(inset, 0);
    } else {
      expect(hoverArrow.x + hoverArrow.width / 2).toBeCloseTo(
        hovered.x + hovered.width / 2,
        0,
      );
    }
    expect(hovered.width).toBeCloseTo(left.width, 0);
    const hoverTitle = (await title.boundingBox())!;
    expect(hoverTitle.x).toBeCloseTo(text.x, 0);
    await expect(back.locator(".editor-back-label")).toHaveCSS(
      "text-decoration-line",
      "none",
    );
    await expect(back).toHaveCSS("box-shadow", "none");
    await header.screenshot({
      path: test
        .info()
        .outputPath(
          `${(await title.innerText()).toLowerCase().replaceAll(" ", "-")}-back-hover.png`,
        ),
    });
    await back.page().emulateMedia({ reducedMotion: "reduce" });
    await expect(back.locator("svg")).toHaveCSS("transform", "none");
    await expect(back.locator("svg")).toHaveCSS("transition-duration", "0s");
    await back.page().emulateMedia({ reducedMotion: null });
    await back.page().mouse.move(0, 0);
    await expect
      .poll(async () => (await back.locator("svg").boundingBox())!.x)
      .toBeCloseTo(left.x, 0);
    await expect
      .poll(() =>
        back.evaluate(
          (element) => getComputedStyle(element, "::before").opacity,
        ),
      )
      .toBe("0");
  }
  if (action) {
    const right = (await action.boundingBox())!;
    expect(right.y + right.height / 2).toBeCloseTo(text.y + text.height / 2, 0);
    expect(right.x).toBeGreaterThanOrEqual(text.x + text.width);
  }
}

async function pairedActions(input: Locator, footer: Locator) {
  const field = (await input.boundingBox())!;
  const row = (await footer.boundingBox())!;
  await expect(footer.getByRole("button")).toHaveCount(2);
  const buttons = await footer.getByRole("button").all();
  expect(buttons).toHaveLength(2);
  const first = (await buttons[0]!.boundingBox())!,
    second = (await buttons[1]!.boundingBox())!;
  expect(first.width).toBeCloseTo(second.width, 0);
  expect(first.width + second.width + 8).toBeCloseTo(row.width, 0);
  expect(row.x, "Name and footer start at the same inset").toBeCloseTo(
    field.x,
    0,
  );
  expect(row.width, "Name and footer span the same column").toBeCloseTo(
    field.width,
    0,
  );
  expect(first.height).toBeGreaterThanOrEqual(44);
}

async function footerStyle(footer: Locator) {
  return footer.evaluate((element) => {
    const style = getComputedStyle(element);
    return {
      paddingTop: style.paddingTop,
      paddingBottom: style.paddingBottom,
      marginTop: style.marginTop,
      borderTop: style.borderTop,
      background: style.backgroundColor,
    };
  });
}

test("creators share visible titles, header stars, full-width name fields and paired actions", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/login");
  await expect(page.getByLabel("Email", { exact: true })).toHaveAttribute(
    "autocomplete",
    "email",
  );
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute(
    "autocomplete",
    "current-password",
  );
  await expect(page.locator("form")).toHaveAttribute("autocomplete", "on");
  const registration = await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Creator consistency",
      email: `creator-consistency-${randomUUID()}@example.com`,
      password: "Synthetic-creator-consistency-password-123",
    },
  });
  expect(registration.ok()).toBe(true);
  await page.goto("/fitness/workout/new");
  const baseline = await titleStyle(
    page.getByRole("heading", { name: "Create workout", exact: true }),
  );
  expect(baseline).toMatchObject({ font: "20px", weight: "600" });
  await centeredHeader(
    page.getByRole("heading", { name: "Create workout", exact: true }),
    page.getByRole("button", { name: "Back to Fitness", exact: true }),
  );
  await expect(
    page
      .getByLabel("Workout name", { exact: true })
      .locator("xpath=ancestor::form"),
  ).toHaveAttribute("autocomplete", "off");
  const workoutName = (await page
    .getByLabel("Workout name", { exact: true })
    .boundingBox())!;
  await pairedActions(
    page.getByLabel("Workout name", { exact: true }),
    page.locator(".fitness-builder-save-actions"),
  );
  const workoutActions = (await page
    .locator(".fitness-builder-save-actions")
    .boundingBox())!;
  const workoutActionsBottom = workoutActions.y + workoutActions.height;
  const workoutFooterStyle = await footerStyle(
    page.locator(".fitness-builder-footer"),
  );
  await page.screenshot({
    path: info.outputPath("workout-creator-title.png"),
    fullPage: false,
  });
  await page
    .getByRole("button", { name: "Back to Fitness", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "My workouts", exact: true }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Exercises", exact: true }).click();
  await expect(page).toHaveURL(/\/fitness\/exercises$/);
  await expect(
    page.getByRole("heading", { name: "Exercise library", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".fitness-exercise-grid > *").first(),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Create exercise", exact: true })
    .click();
  const exercise = page.getByRole("region", {
    name: "Create exercise",
    exact: true,
  });
  expect(
    await titleStyle(
      exercise.getByRole("heading", { name: "Create exercise", exact: true }),
    ),
  ).toEqual(baseline);
  const exerciseBack = exercise.getByRole("button", {
    name: "Back to Exercises",
    exact: true,
  });
  const backStyle = await titleStyle(exerciseBack);
  await expect(exerciseBack.locator("svg")).toHaveCount(1);
  await expect
    .poll(
      async () => {
        const frame = (await page
          .locator(".fitness-domain-main")
          .boundingBox())!;
        const input = (await exercise
          .getByLabel("Exercise name", { exact: true })
          .boundingBox())!;
        const gutter = await exercise.evaluate((e) =>
          parseFloat(getComputedStyle(e).getPropertyValue("--page-gutter")),
        );
        return Math.max(
          Math.abs(input.x - frame.x - gutter),
          Math.abs(frame.x + frame.width - input.x - input.width - gutter),
        );
      },
      { message: "Exercise fields use exactly one page gutter" },
    )
    .toBeLessThan(1);
  await expect(
    exercise
      .getByLabel("Exercise name", { exact: true })
      .locator("xpath=ancestor::form"),
  ).toHaveAttribute("autocomplete", "off");
  const exerciseName = (await exercise
    .getByLabel("Exercise name", { exact: true })
    .boundingBox())!;
  expect(exerciseName.x).toBeCloseTo(workoutName.x, 0);
  expect(exerciseName.width).toBeCloseTo(workoutName.width, 0);
  const star = exercise.getByRole("button", { name: "Favourite", exact: true });
  await centeredHeader(
    exercise.getByRole("heading", { name: "Create exercise", exact: true }),
    exerciseBack,
    star,
  );
  if (info.project.name === "phone") {
    await expect(exerciseBack.locator(".editor-back-label")).toBeHidden();
    expect((await exerciseBack.boundingBox())!.width).toBe(44);
  }

  await expect(
    exercise
      .locator(".editor-heading")
      .getByRole("button", { name: "Favourite", exact: true }),
  ).toBeVisible();
  await pairedActions(
    exercise.getByLabel("Exercise name", { exact: true }),
    exercise.locator(".editor-actions"),
  );
  expect(
    await footerStyle(exercise.locator(".fitness-exercise-editor-footer")),
  ).toEqual(workoutFooterStyle);
  const exerciseActions = (await exercise
    .locator(".fitness-exercise-editor-footer")
    .boundingBox())!;
  expect(
    exerciseActions.y + exerciseActions.height,
    "Exercise buttons share the workout bottom edge",
  ).toBeCloseTo(workoutActionsBottom, 0);
  await exercise
    .getByLabel("Exercise name", { exact: true })
    .press("Shift+Tab");
  await expect(star).toBeFocused();
  await expect(page.getByRole("tooltip")).toHaveText("Add to favourites");
  await star.press("Space");
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await exercise
    .getByLabel("Exercise name", { exact: true })
    .fill("Creator exercise");
  await pairedActions(
    exercise.getByLabel("Exercise name", { exact: true }),
    exercise.locator(".editor-actions"),
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("exercise-creator-actions.png"),
    fullPage: false,
  });
  const saved = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/v1/exercises") &&
      response.request().method() === "POST",
  );
  await exercise
    .getByRole("button", { name: "Create exercise", exact: true })
    .click();
  expect(await (await saved).json()).toMatchObject({
    name: "Creator exercise",
    favourite: true,
  });
  await expect(exercise).toHaveCount(0);
  await page.goto("/food/meals/new?date=2026-11-02");
  const meal = page.getByRole("region", { name: "Create meal", exact: true });
  expect(
    await titleStyle(
      meal.getByRole("heading", { name: "Create meal", exact: true }),
    ),
  ).toEqual(baseline);
  expect(
    await titleStyle(
      page.getByRole("link", {
        name: "Back to Meals",
        exact: true,
      }),
    ),
  ).toEqual(backStyle);
  await expect(meal.getByLabel("Meal name", { exact: true })).toHaveAttribute(
    "autocomplete",
    "off",
  );
  await expect(
    meal
      .getByLabel("Meal name", { exact: true })
      .locator("xpath=ancestor::form"),
  ).toHaveAttribute("autocomplete", "off");
  const mealName = (await meal
    .getByLabel("Meal name", { exact: true })
    .boundingBox())!;
  expect(mealName.x).toBeCloseTo(workoutName.x, 0);
  expect(mealName.width).toBeCloseTo(workoutName.width, 0);
  const focusedMealName = meal.getByLabel("Meal name", { exact: true });
  await focusedMealName.focus();
  await expect(focusedMealName).toBeFocused();
  const focusClipping = await focusedMealName.evaluate((input) => {
    const box = input.getBoundingClientRect();
    const ring = parseFloat(
      getComputedStyle(input).getPropertyValue("--field-focus-width"),
    );
    const clipped: string[] = [];
    for (
      let parent = input.parentElement;
      parent;
      parent = parent.parentElement
    ) {
      const style = getComputedStyle(parent);
      const bounds = parent.getBoundingClientRect();
      if (
        /(hidden|clip|auto|scroll)/.test(style.overflowX) &&
        (box.left - ring < bounds.left - 0.5 ||
          box.right + ring > bounds.right + 0.5)
      ) {
        clipped.push(parent.className);
      }
    }
    return clipped;
  });
  expect(
    focusClipping,
    "Meal name's full focus ring fits every clipping ancestor",
  ).toEqual([]);
  expect((await focusedMealName.boundingBox())!.x).toBeCloseTo(mealName.x, 0);
  await page.screenshot({ path: info.outputPath("meal-name-focus.png") });

  const mealStar = meal
    .locator(".editor-heading")
    .getByRole("button", { name: "Favourite", exact: true });
  await expect(mealStar).toBeVisible();
  await centeredHeader(
    meal.getByRole("heading", { name: "Create meal", exact: true }),
    meal.getByRole("link", { name: "Back to Meals", exact: true }),
    mealStar,
  );
  expect(
    await meal
      .getByLabel("Meal name", { exact: true })
      .evaluate(
        (element) => element.parentElement?.querySelector("button") === null,
      ),
  ).toBe(true);
  await pairedActions(
    meal.getByLabel("Meal name", { exact: true }),
    meal.locator(".form-footer"),
  );
  const footer = meal.locator(".form-footer");
  expect(await footerStyle(footer)).toEqual(workoutFooterStyle);
  const mealActions = (await footer.boundingBox())!;
  expect(
    mealActions.y + mealActions.height,
    "Meal buttons share the workout bottom edge",
  ).toBeCloseTo(workoutActionsBottom, 0);
  const initialFooter = (await footer.boundingBox())!;
  for (let index = 1; index <= 7; index++) {
    if (index > 1)
      await meal.getByRole("button", { name: "Add step", exact: true }).click();
    await meal
      .getByLabel(`Step ${index}`, { exact: true })
      .fill(`Preparation step ${index}.`);
  }
  const scrollBody = meal.locator(".form-scroll-body");
  expect(
    await scrollBody.evaluate(
      (element) => element.scrollHeight > element.clientHeight,
    ),
  ).toBe(true);
  const bodyBox = (await scrollBody.boundingBox())!;
  const footerBox = (await footer.boundingBox())!;
  expect(bodyBox.y + bodyBox.height).toBeLessThanOrEqual(footerBox.y);
  expect(footerBox.y).toBeCloseTo(initialFooter.y, 0);
  const lastStep = (await meal
    .getByLabel("Step 7", { exact: true })
    .boundingBox())!;
  expect(lastStep.y + lastStep.height).toBeLessThanOrEqual(
    bodyBox.y + bodyBox.height + 1,
  );
  const bodyVisibleBelowFooter = await scrollBody.evaluate((body, bottom) => {
    const x = body.getBoundingClientRect().left + body.clientWidth / 2;
    return [2, 6, 10].some((offset) =>
      body.contains(document.elementFromPoint(x, bottom + offset)),
    );
  }, footerBox.y + footerBox.height);
  expect(bodyVisibleBelowFooter).toBe(false);
  await scrollBody.evaluate((element) => (element.scrollTop = 0));
  expect((await footer.boundingBox())!.y).toBeCloseTo(initialFooter.y, 0);
  await scrollBody.evaluate(
    (element) => (element.scrollTop = element.scrollHeight),
  );
  await page.screenshot({
    path: info.outputPath("meal-creator-footer.png"),
    fullPage: false,
  });
  await mealStar.click();
  await expect(mealStar).toHaveAttribute("aria-pressed", "true");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("meal-creator-heading.png"),
    fullPage: false,
  });
});

test("exercise save recovery preserves the creator footer and keyboard access", async ({
  page,
}, info) => {
  await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Exercise retry",
      email: `exercise-retry-${randomUUID()}@example.com`,
      password: "Synthetic-exercise-retry-password-123",
    },
  });
  await page.goto("/fitness/exercises");
  await page
    .getByRole("button", { name: "Create exercise", exact: true })
    .click();
  const editor = page.getByRole("region", {
    name: "Create exercise",
    exact: true,
  });
  await editor
    .getByLabel("Exercise name", { exact: true })
    .fill("Recovered exercise");
  const footer = editor.locator(".fitness-exercise-editor-footer");
  await footer.scrollIntoViewIfNeeded();
  const before = await footer.boundingBox();
  const keys: string[] = [];
  await page.route("**/api/v1/exercises", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    keys.push(route.request().headers()["idempotency-key"]!);
    const response = await route.fetch();
    expect(response.ok()).toBe(true);
    if (keys.length === 1) await route.abort();
    else await route.fulfill({ response });
  });
  await editor
    .getByRole("button", { name: "Create exercise", exact: true })
    .click();
  const retry = page.getByRole("button", {
    name: "Retry same change",
    exact: true,
  });
  await expect(retry).toBeVisible();
  expect(await footer.boundingBox()).toEqual(before);
  await expect(editor.getByLabel("Exercise name", { exact: true })).toHaveValue(
    "Recovered exercise",
  );
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("exercise-save-recovery.png"),
  });
  await retry.click();
  await expect(editor).toHaveCount(0);
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
  await expect(page.locator(".save-feedback-stack")).toHaveCount(0);
});
