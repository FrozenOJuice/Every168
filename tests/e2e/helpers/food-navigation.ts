import { expect, type Page } from "@playwright/test";

/** Food search is reached from logging; meals with recipes share the Meals collection. */
export async function foodView(page: Page, name: string) {
  const open = page.getByRole("dialog");
  if (await open.count()) {
    const close = open.getByRole("button", {
      name: "Close dialog",
      exact: true,
    });
    await expect
      .poll(async () => !(await open.count()) || (await close.isEnabled()))
      .toBe(true);
    if (await open.count()) await close.click();
  }
  const nav = page.getByRole("navigation", {
    name: "Food navigation",
    exact: true,
  });
  if (["Foods", "Foods & drinks"].includes(name)) {
    await nav.getByRole("link", { name: "Diary", exact: true }).click();
    await page.getByRole("button", { name: "Log food", exact: true }).click();
    await expect(
      page.getByRole("searchbox", { name: "Find food or meals", exact: true }),
    ).toBeVisible();
  } else if (name === "History") {
    await nav.getByRole("link", { name: "History", exact: true }).click();
  } else if (
    [
      "Meals",
      "Recipes",
      "Saved Meals",
      "Saved meals",
      "My foods",
      "Library",
      "Meals & recipes",
      "All",
    ].includes(name)
  ) {
    await nav.getByRole("link", { name: "Meals", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Meals", exact: true }),
    ).toBeVisible();
    const recipe = page.getByRole("button", {
      name: "Has recipe",
      exact: true,
    });
    if (
      ((await recipe.getAttribute("aria-pressed")) === "true") !==
      (name === "Recipes")
    )
      await recipe.click();
  } else
    await nav
      .getByRole("link", {
        name: ["Daily log", "Today"].includes(name) ? "Diary" : name,
        exact: true,
      })
      .click();
}

export async function openCustomFood(
  page: Page,
  name: string,
  archived = false,
) {
  await page
    .getByRole("navigation", { name: "Food navigation" })
    .getByRole("link", { name: "Foods", exact: true })
    .click();
  await page.getByLabel("Food source", { exact: true }).click();
  await page
    .getByRole("menuitemradio", { name: "My foods", exact: true })
    .click();
  await page.getByLabel("Search foods", { exact: true }).fill(name);
  const filter = page.getByRole("button", { name: "Archived", exact: true });
  if (((await filter.getAttribute("aria-pressed")) === "true") !== archived)
    await filter.click();
  await page.getByRole("link", { name, exact: true }).click();
  return page.getByRole("region", { name: "Food details", exact: true });
}
