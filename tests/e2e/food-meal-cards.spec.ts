import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test("meal previews stay compact and details preserve logging, editing and archive flows", async ({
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
      name: "Meal cards",
      email: `meal-cards-${randomUUID()}@example.com`,
      password: "Synthetic-meal-cards-password-123",
    },
  });
  expect(register.ok()).toBe(true);
  const write = async (path: string, data: object) => {
    const r = await page.request.post(`/api/v1/${path}`, {
      headers: headers(),
      data,
    });
    expect(r.ok()).toBe(true);
    return r.json();
  };
  const rice = await write("foods", {
    name: "Rice",
    servingAmount: 100,
    servingUnit: "g",
    calories: 100,
  });
  await write("food-preparations", {
    kind: "meal",
    name: "Weeknight curry",
    ingredients: [{ foodId: rice.id, quantity: 4 }],
    recipe: {
      yieldServings: 4,
      instructions: "Cook the rice.\n\nServe warm.",
      steps: ["Cook the rice.", "Serve warm."],
    },
    favourite: true,
  });
  await write("food-preparations", {
    kind: "meal",
    name: "One portion recipe",
    ingredients: [{ foodId: rice.id, quantity: 1 }],
    recipe: { yieldServings: 1, instructions: "Mix." },
  });
  await write("food-preparations", {
    kind: "meal",
    name: "Simple bowl",
    ingredients: [{ foodId: rice.id, quantity: 1 }],
  });
  await page.goto("/food?view=meals&date=2026-11-04");
  const cards = page.locator(".food-library-grid > article");
  await expect(cards).toHaveCount(3);
  for (const card of await cards.all()) {
    await expect(card.getByRole("button")).toHaveCount(1);
    await expect(card.getByRole("link")).toHaveCount(1);
    await expect(card.locator("summary")).toHaveCount(0);
  }
  const batch = page.getByRole("article", {
    name: "Weeknight curry",
    exact: true,
  });
  await expect(batch).toContainText("Makes 4 portions");
  await expect(batch).toContainText("100 kcalper portion");
  await expect(
    page.getByRole("article", { name: "One portion recipe", exact: true }),
  ).not.toContainText("Makes 1");
  await expect(page.locator(".food-library-grid")).not.toContainText(
    "portions per batch",
  );
  const simple = page.getByRole("article", {
    name: "Simple bowl",
    exact: true,
  });
  await simple
    .getByRole("button", { name: "Favourite Simple bowl", exact: true })
    .click();
  await expect(simple.getByRole("button")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page).toHaveURL(/view=meals/);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("meal-previews.png"),
    fullPage: true,
  });
  await page.getByLabel("Search meals", { exact: true }).fill("curry");
  await page.getByRole("button", { name: "Favourites", exact: true }).click();
  await expect(cards).toHaveCount(1);
  await batch
    .getByRole("link", { name: "Weeknight curry", exact: true })
    .click();
  const details = page.getByRole("region", {
    name: "Meal details",
    exact: true,
  });
  await expect(
    details.getByRole("heading", { name: "Weeknight curry", exact: true }),
  ).toBeVisible();
  await expect(
    details.getByRole("region", { name: "Meal ingredients" }),
  ).toContainText("Rice · 400 g");
  await expect(
    details
      .getByRole("region", { name: "Meal preparation" })
      .getByRole("listitem"),
  ).toHaveCount(2);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("meal-details.png"),
    fullPage: true,
  });
  await page.reload();
  await expect(
    details.getByRole("heading", { name: "Weeknight curry", exact: true }),
  ).toBeVisible();
  await details
    .getByRole("link", { name: "Back to Meals", exact: true })
    .click();
  await expect(page.getByLabel("Search meals", { exact: true })).toHaveValue(
    "curry",
  );
  await expect(
    page.getByRole("button", { name: "Favourites", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await batch.getByRole("link").click();
  await details.getByRole("link", { name: "Edit meal", exact: true }).click();
  await expect(
    page.getByRole("link", { name: "Back to meal", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(details).toBeVisible();
  await details
    .getByRole("button", { name: "Archive meal", exact: true })
    .click();
  await expect(
    details.getByRole("button", { name: "Restore meal", exact: true }),
  ).toBeVisible();
  await expect(
    details.getByRole("button", { name: "Log meal", exact: true }),
  ).toBeDisabled();
  await expect(
    details.getByRole("button", { name: "Schedule meal", exact: true }),
  ).toBeDisabled();
  await details
    .getByRole("link", { name: "Back to Meals", exact: true })
    .click();
  await expect(cards).toHaveCount(0);
  await page.getByLabel("Search meals", { exact: true }).fill("");
  await page.getByRole("button", { name: "Favourites", exact: true }).click();
  await page.getByRole("button", { name: "Archived", exact: true }).click();
  await batch.getByRole("link").click();
  await details
    .getByRole("button", { name: "Restore meal", exact: true })
    .click();
  await expect(
    details.getByRole("button", { name: "Log meal", exact: true }),
  ).toBeEnabled();
  await details
    .getByRole("button", { name: "Schedule meal", exact: true })
    .click();
  const schedule = page.getByRole("dialog", {
    name: "Schedule meal",
    exact: true,
  });
  await expect(
    schedule.getByLabel("Date and time", { exact: true }),
  ).toHaveValue("2026-11-04T18:00");
  await schedule
    .getByRole("button", { name: "Schedule meal", exact: true })
    .click();
  await expect(page).toHaveURL(/view=day&date=2026-11-04/);
  await expect(
    page.getByRole("region", { name: "Planned meals", exact: true }),
  ).toContainText("Weeknight curry");
});
