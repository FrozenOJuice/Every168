import { openSection } from "./helpers/navigation";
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
  await page.getByRole("link", { name: "Workouts", exact: true }).click();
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

test("Routines, Sleep and Goals share the full Day rail and responsive drawer", async ({
  page,
}, info) => {
  await page.setViewportSize(
    info.project.name === "phone"
      ? { width: 320, height: 844 }
      : info.project.name === "tablet"
        ? { width: 1024, height: 900 }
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
          name: "Shared day member",
          email: `shared-day-${randomUUID()}@example.com`,
          password: "Synthetic-shared-day-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  for (const day of ["08", "09"])
    expect(
      (
        await page.request.post("/api/v1/time-blocks", {
          headers: headers(),
          data: {
            title: `Shared daily plan ${day}`,
            startsAt: `2026-11-${day}T18:00:00Z`,
            endsAt: `2026-11-${day}T19:00:00Z`,
          },
        })
      ).ok(),
    ).toBe(true);
  await page.goto("/tasks?date=2026-11-08");
  const desktop = info.project.name === "desktop";
  const referenceWidth = desktop
    ? (await page
        .getByRole("complementary", { name: "Tasks day panel" })
        .boundingBox())!.width
    : null;
  for (const domain of ["Routines", "Sleep", "Goals"]) {
    await openSection(page, domain);
    await expect(
      page.getByRole("heading", { name: domain, exact: true, level: 1 }),
    ).toBeVisible();
    const rail = page.getByRole("complementary", {
      name: `${domain} day panel`,
    });
    if (desktop) {
      await expect(rail).toBeVisible();
      expect((await rail.boundingBox())!.width).toBe(referenceWidth);
      await expect(
        page.getByRole("button", { name: "Day", exact: true }),
      ).not.toBeVisible();
    } else {
      await expect(rail).not.toBeVisible();
      await page.getByRole("button", { name: "Day", exact: true }).click();
    }
    const panel = desktop
      ? rail
      : page.getByRole("dialog", { name: "Your day", exact: true });
    await expect(
      panel.getByRole("button", { name: "November 8, 2026", exact: true }),
    ).toBeVisible();
    await expect(panel).toContainText("Shared daily plan 08");
    await expect(
      panel.getByRole("group", { name: "Day activity filter" }),
    ).toHaveCount(0);
    await panel.getByRole("button", { name: "Next day", exact: true }).click();
    await expect(page).toHaveURL(/date=2026-11-09/);
    await expect(panel).toContainText("Shared daily plan 09");
    await expect(panel).not.toContainText("Shared daily plan 08");
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await fits(page);
    await panel
      .getByRole("link", { name: "Open Calendar", exact: true })
      .click();
    await expect(page).toHaveURL(/\/\?date=2026-11-09&view=day/);
    await openSection(page, domain);
    if (!desktop)
      await page.getByRole("button", { name: "Day", exact: true }).click();
    await expect(
      panel.getByRole("button", { name: "November 9, 2026", exact: true }),
    ).toBeVisible();
    if (!desktop) await page.keyboard.press("Escape");
    await page.goto(`/${domain.toLowerCase()}?date=2026-11-08`);
  }
});

test("every domain uses identical Day panel geometry at desktop widths", async ({
  page,
}) => {
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: { Origin: "http://localhost:3100" },
        data: {
          name: "Panel geometry",
          email: `panel-${randomUUID()}@example.com`,
          password: "Synthetic-panel-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  for (const width of [1151, 1280, 1440, 1920, 2560]) {
    await page.setViewportSize({ width, height: 900 });
    const measurements = [];
    for (const [path, domain] of [
      ["fitness", "Fitness"],
      ["food", "Food"],
      ["tasks", "Tasks"],
      ["routines", "Routines"],
      ["sleep", "Sleep"],
      ["goals", "Goals"],
    ]) {
      await page.goto(`/${path}?date=2026-11-08`);
      const rail = page.getByRole("complementary", {
        name: `${domain} day panel`,
      });
      await expect(rail).toBeVisible();
      const metrics = await rail.evaluate((node) => {
        const rect = node.getBoundingClientRect();
        const panel = node
          .querySelector(".domain-day-panel")!
          .getBoundingClientRect();
        return {
          width: rect.width,
          right: rect.right,
          x: rect.x,
          panelWidth: panel.width,
          clientWidth: document.documentElement.clientWidth,
          pageOverflow: getComputedStyle(document.documentElement).overflowY,
        };
      });
      measurements.push({ domain, ...metrics });
    }
    for (const metric of measurements) {
      expect(
        metric.pageOverflow,
        `${metric.domain} scrollbar space at ${width}px`,
      ).toBe("clip");
      expect(metric.width, `${metric.domain} rail at ${width}px`).toBe(350);
      expect(metric.panelWidth, `${metric.domain} panel at ${width}px`).toBe(
        349,
      );
      expect(metric.right, `${metric.domain} right edge at ${width}px`).toBe(
        measurements[0].right,
      );
    }
    await page.goto("/?date=2026-12-31&view=week");
    const period = page.getByRole("navigation", { name: "Calendar dates" });
    await expect(period).toBeVisible();
    const bounds = (await period.boundingBox())!;
    expect(bounds.width).toBe(350);
    expect(bounds.x + bounds.width).toBe(measurements[0].right);
    const controls = period.locator(".calendar-date-controls");
    await expect(controls).toHaveCSS("width", "296px");
    const range = controls.getByRole("button", { name: /Jump to date/ });
    await expect(range).toHaveText("December 28-January 3");
    expect(await range.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
      true,
    );
  }
});

test("workspace content and Day activity scroll independently without document scrolling", async ({
  page,
}, info) => {
  await page.setViewportSize(
    info.project.name === "phone"
      ? { width: 320, height: 844 }
      : info.project.name === "tablet"
        ? { width: 1024, height: 900 }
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
          name: "Scroll test",
          email: `scroll-${randomUUID()}@example.com`,
          password: "Synthetic-scroll-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  for (let i = 0; i < 14; i++)
    expect(
      (
        await page.request.post("/api/v1/time-blocks", {
          headers: headers(),
          data: {
            title: `Scroll plan ${i}`,
            startsAt: "2026-11-08T18:00:00Z",
            endsAt: "2026-11-08T19:00:00Z",
          },
        })
      ).ok(),
    ).toBe(true);
  for (const domain of [
    "Fitness",
    "Food",
    "Tasks",
    "Routines",
    "Sleep",
    "Goals",
  ]) {
    await page.goto(`/${domain.toLowerCase()}?date=2026-11-08`);
    const main = page.getByRole("region", {
      name: `${domain} content`,
      exact: true,
    });
    await expect(main).toBeVisible();
    // Stress the scroll boundary independently of each domain's record/page limits.
    await main.evaluate((node) => {
      const spacer = document.createElement("div");
      spacer.style.height = "2000px";
      spacer.setAttribute("aria-hidden", "true");
      node.appendChild(spacer);
    });
    const desktop = info.project.name === "desktop";
    const rail = page.getByRole("complementary", {
      name: `${domain} day panel`,
      exact: true,
    });
    const railBefore = desktop ? await rail.boundingBox() : null;
    await main.hover({ position: { x: 30, y: 200 } });
    await page.mouse.wheel(0, 500);
    await expect
      .poll(() => main.evaluate((node) => node.scrollTop))
      .toBeGreaterThan(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    if (desktop) expect(await rail.boundingBox()).toEqual(railBefore);
    else await page.getByRole("button", { name: "Day", exact: true }).click();
    const panel = desktop
      ? rail
      : page.getByRole("dialog", { name: "Your day", exact: true });
    const all = panel.getByRole("button", {
      name: "All activities",
      exact: true,
    });
    if (await all.count()) await all.click();
    const feed = panel.getByRole("group", {
      name: "Day activity list",
      exact: true,
    });
    await expect(feed).toContainText("Scroll plan 13");
    const mainTop = await main.evaluate((node) => node.scrollTop);
    const footerBefore = await panel
      .locator(".domain-day-footer")
      .boundingBox();
    await feed.hover();
    await page.mouse.wheel(0, 500);
    await expect
      .poll(() => feed.evaluate((node) => node.scrollTop))
      .toBeGreaterThan(0);
    expect(await main.evaluate((node) => node.scrollTop)).toBe(mainTop);
    expect(await panel.locator(".domain-day-footer").boundingBox()).toEqual(
      footerBefore,
    );
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    await fits(page);
    if (!desktop) await page.keyboard.press("Escape");
  }
});

test("creators have one field scroller, fixed actions and no page or Day rail movement", async ({
  page,
}, info) => {
  await page.setViewportSize(
    info.project.name === "phone"
      ? { width: 320, height: 844 }
      : info.project.name === "tablet"
        ? { width: 1024, height: 900 }
        : { width: 1440, height: 900 },
  );
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: { Origin: "http://localhost:3100" },
        data: {
          name: "Creator scroll",
          email: `creator-scroll-${randomUUID()}@example.com`,
          password: "Synthetic-creator-scroll-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  for (const [url, selector, footer] of [
    [
      "/food/meals/new?date=2026-11-08",
      ".food-page-editor .form-scroll-body",
      ".food-page-editor .form-footer",
    ],
    [
      "/food/foods/new?date=2026-11-08",
      ".food-page-editor .form-scroll-body",
      ".food-page-editor .form-footer",
    ],
    ["/tasks/new?date=2026-11-08", ".creator-form-body", ".creator-footer"],
    [
      "/fitness/workout/new",
      ".fitness-builder-scroll",
      ".fitness-builder-footer",
    ],
  ]) {
    await page.goto(url!);
    const scroll = page.locator(selector!).first();
    const actions = page.locator(footer!).first();
    await expect(scroll).toBeVisible();
    await expect(actions).toBeVisible();
    const footerBefore = await actions.boundingBox();
    await scroll.evaluate((node) => {
      const spacer = document.createElement("div");
      spacer.style.height = "2000px";
      spacer.setAttribute("aria-hidden", "true");
      // Extend actual form content, preserving the sticky header's containing block.
      const content =
        node.querySelector(":scope > .editor-column, :scope > fieldset") ??
        node;
      content.appendChild(spacer);
    });
    const rail = page.locator(".domain-calendar-rail");
    const railBefore =
      info.project.name === "desktop" && (await rail.count())
        ? await rail.boundingBox()
        : null;
    await scroll.hover({ position: { x: 30, y: 100 } });
    await page.mouse.wheel(0, 600);
    await expect
      .poll(() => scroll.evaluate((node) => node.scrollTop))
      .toBeGreaterThan(0);
    expect(await actions.boundingBox()).toEqual(footerBefore);
    const heading = page.locator(".editor-heading").first();
    await expect(heading).toBeVisible();
    const headingBox = await heading.boundingBox();
    expect(headingBox!.y).toBeGreaterThanOrEqual(0);
    expect(headingBox!.y + headingBox!.height).toBeLessThan(footerBefore!.y);
    if (railBefore) expect(await rail.boundingBox()).toEqual(railBefore);
    expect(
      await page.locator(".domain-main").evaluate((node) => node.scrollTop),
    ).toBe(0);
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight <= innerHeight + 1,
      ),
    ).toBe(true);
    await fits(page);
  }
});
