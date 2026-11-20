import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { foodView } from "./helpers/food-navigation";

test("Food controls retain keyboard access, favourites and nutrition while sharing the visual scale", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  const registration = await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Food controls",
      email: `food-ui-${randomUUID()}@example.com`,
      password: "Synthetic-food-ui-password-123",
    },
  });
  expect(registration.ok()).toBe(true);
  await page.goto("/food?date=2026-11-03");
  await foodView(page, "Foods");
  await page.getByRole("button", { name: "Create food", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Log food", exact: true });
  const name = "Oat and berry breakfast with toasted almonds";
  await editor.getByLabel("Food name", { exact: true }).fill(name);
  const favourite = editor.getByRole("button", {
    name: "Favourite",
    exact: true,
  });
  expect(await favourite.evaluate((e) => getComputedStyle(e).color)).toBe(
    "rgb(25, 107, 87)",
  );
  await editor.getByLabel("Food name", { exact: true }).press("Shift+Tab");
  await expect(favourite).toBeFocused();
  await expect(page.getByRole("tooltip")).toHaveText("Add to favourites");
  await favourite.press("Space");
  await expect(favourite).toHaveAttribute("aria-pressed", "true");
  await expect(favourite.locator("svg")).toHaveAttribute(
    "fill",
    "currentColor",
  );
  const serving = editor.getByRole("button", {
    name: "Measure",
    exact: true,
  });
  await expect(editor.locator("select, input[type=checkbox]")).toHaveCount(0);
  await serving.focus();
  await serving.press("ArrowDown");
  const menu = page.getByRole("menu", { name: "Measure", exact: true });
  await expect(menu).toBeVisible();
  await menu
    .getByRole("menuitemradio", { name: "Grams", exact: true })
    .press("End");
  await page.keyboard.press("Enter");
  await expect(serving).toBeFocused();
  await expect(serving).toHaveText("Items");
  expect((await serving.boundingBox())!.height).toBe(44);
  await editor.getByLabel("Amount", { exact: true }).fill("1");
  await editor.getByLabel("Calories (kcal)", { exact: true }).fill("350");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("food-custom-editor.png"),
    fullPage: false,
  });
  await editor
    .getByRole("button", { name: "Create food", exact: true })
    .click();
  await editor
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  const custom = (
    await (await page.request.get("/api/v1/foods?kind=food")).json()
  ).items[0];
  expect(custom.favourite).toBe(true);
  const mealResponse = await page.request.post("/api/v1/food-preparations", {
    headers: {
      Origin: "http://localhost:3100",
      "Idempotency-Key": randomUUID(),
    },
    data: {
      name,
      kind: "meal",
      favourite: true,
      ingredients: [{ foodId: custom.id, quantity: 1 }],
    },
  });
  expect(mealResponse.ok()).toBe(true);
  await foodView(page, "Meals");
  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await expect(card).toBeVisible();
  expect(await card.evaluate((e) => getComputedStyle(e).padding)).toBe("16px");
  expect(
    await card
      .getByRole("heading")
      .evaluate((e) => getComputedStyle(e).fontSize),
  ).toBe("16px");
  await expect(
    card.getByRole("button", { name: `Favourite ${name}`, exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(card.locator("summary")).toHaveCount(0);
  await expect(card.getByRole("button")).toHaveCount(1);
  await card.getByRole("link", { name, exact: true }).click();
  const details = page.getByRole("region", {
    name: "Meal details",
    exact: true,
  });
  await expect(
    details.getByRole("region", { name: "Meal nutrition" }),
  ).toContainText("ProteinUnknown");
  const logAction = await details
    .getByRole("button", { name: "Log meal", exact: true })
    .boundingBox();
  const scheduleAction = await details
    .getByRole("button", { name: "Schedule meal", exact: true })
    .boundingBox();
  expect(logAction!.width).toBeCloseTo(scheduleAction!.width, 0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("food-library-controls.png"),
    fullPage: false,
  });
  await foodView(page, "Today");
  await page.getByRole("button", { name: "Log food", exact: true }).click();
  const log = page.getByRole("dialog", { name: "Log food", exact: true });
  const search = log.getByRole("searchbox", {
    name: "Find food or meals",
    exact: true,
  });
  await search.fill("Oat and berry");
  await search.focus();
  expect(
    await log
      .locator(".search-field")
      .evaluate((e) => getComputedStyle(e, "::after").borderWidth),
  ).toBe("3px");
  expect((await log.locator(".search-field").boundingBox())!.height).toBe(44);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
