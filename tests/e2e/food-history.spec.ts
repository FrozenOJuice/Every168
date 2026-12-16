import { randomUUID } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const headers = () => ({
  Origin: "http://localhost:3100",
  "Idempotency-Key": randomUUID(),
});
async function setup(page: Page) {
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Food history",
          email: `food-history-${randomUUID()}@example.com`,
          password: "Synthetic-food-history-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  await page.request.get("/api/v1/me");
  expect(
    (
      await page.request.put("/api/v1/preferences", {
        headers: { ...headers(), "If-Match": '\"1\"' },
        data: {
          timezone: "America/Edmonton",
          weekStartsOn: 1,
          weightUnit: "kg",
          distanceUnit: "km",
        },
      })
    ).ok(),
  ).toBe(true);
}
test("History replaces Planner, reviews daily nutrition and corrects recorded entries", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  await setup(page);
  expect(
    (
      await page.request.post("/api/v1/food-entries/quick", {
        headers: headers(),
        data: {
          quantity: 1,
          consumedAt: "2026-11-02T18:00:00Z",
          food: {
            name: "Historic oats",
            servingAmount: 100,
            servingUnit: "g",
            calories: 200,
          },
        },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/food?date=2026-11-02");
  const nav = page.getByRole("navigation", { name: "Food navigation" });
  await expect(nav.getByRole("link")).toHaveText([
    "Diary",
    "Meals",
    "Foods",
    "Groceries",
    "History",
  ]);
  await nav.getByRole("link", { name: "History", exact: true }).click();
  await expect(
    nav.getByRole("link", { name: "History", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  await expect(
    nav.getByRole("link", { name: "Diary", exact: true }),
  ).not.toHaveAttribute("aria-current", "page");
  await expect(
    page.getByRole("region", {
      name: "Nutrition for selected day",
      exact: true,
    }),
  ).toContainText("200");
  await page
    .getByRole("searchbox", { name: "Search recorded foods", exact: true })
    .fill("Historic oats");
  await page.getByRole("button", { name: "Edit entry", exact: true }).click();
  const editor = page.getByRole("dialog", {
    name: "Edit food entry",
    exact: true,
  });
  await editor.getByLabel("Amount", { exact: true }).fill("200");
  await editor.getByRole("button", { name: "Save entry", exact: true }).click();
  await nav.getByRole("link", { name: "History", exact: true }).click();
  await expect(
    page.getByRole("region", {
      name: "Nutrition for selected day",
      exact: true,
    }),
  ).toContainText("400");
  if (info.project.name === "phone")
    await page.getByRole("button", { name: "Day", exact: true }).click();
  await page.getByRole("button", { name: "Next day", exact: true }).click();
  if (info.project.name === "phone")
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
  await expect(
    page.getByRole("region", {
      name: "Nutrition for selected day",
      exact: true,
    }),
  ).toContainText("November 3, 2026");
  await expect(
    page.getByRole("region", { name: "Daily nutrition", exact: true }),
  ).toContainText("0");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("food-history.png"),
    fullPage: true,
  });
});
test("repeating meals remain schedulable and editable from Today with exact recovery", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  await setup(page);
  const food = await (
    await page.request.post("/api/v1/foods", {
      headers: headers(),
      data: {
        name: "Rice",
        servingAmount: 100,
        servingUnit: "g",
        calories: 200,
      },
    })
  ).json();
  expect(
    (
      await page.request.post("/api/v1/food-preparations", {
        headers: headers(),
        data: {
          kind: "meal",
          name: "Rice bowl",
          ingredients: [{ foodId: food.id, quantity: 1 }],
        },
      })
    ).ok(),
  ).toBe(true);
  await page.goto("/food?date=2026-11-02");
  const planned = page.getByRole("region", {
    name: "Planned meals",
    exact: true,
  });
  await planned
    .getByRole("button", { name: "Schedule meal", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Schedule meal",
    exact: true,
  });
  await dialog.getByRole("button", { name: "Rice bowl", exact: true }).click();
  await dialog.getByRole("button", { name: "Repeat", exact: true }).click();
  await page.getByRole("menuitemradio", { name: "Daily", exact: true }).click();
  await dialog.getByLabel("Repeat through", { exact: true }).fill("2026-11-08");
  let lost = true;
  await page.route("**/api/v1/meal-plans", async (route) => {
    if (route.request().method() === "POST" && lost) {
      lost = false;
      await route.fetch();
      await route.abort("failed");
    } else await route.continue();
  });
  await dialog
    .getByRole("button", { name: "Schedule meal", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Retry save", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Retry saved change", exact: true })
    .click();
  await expect(planned).toContainText("Rice bowl");
  await page.goto("/food?date=2026-11-04");
  await planned.getByText("More actions", { exact: true }).click();
  await planned
    .getByRole("button", { name: "Reschedule", exact: true })
    .click();
  const edit = page.getByRole("dialog", {
    name: "Reschedule meal",
    exact: true,
  });
  await edit.getByLabel("Portions", { exact: true }).fill("2");
  await edit
    .getByRole("button", { name: "Apply changes to", exact: true })
    .click();
  await page
    .getByRole("menuitemradio", {
      name: "This and following occurrences",
      exact: true,
    })
    .click();
  await edit.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(planned).toContainText("2 portions");
  await page.goto("/food?date=2026-11-02");
  await expect(planned).toContainText("1 portion");
  await planned.getByText("More actions", { exact: true }).click();
  await planned.getByRole("button", { name: "Copy meal", exact: true }).click();
  const copy = page.getByRole("dialog", {
    name: "Copy planned meal",
    exact: true,
  });
  await copy.getByRole("button", { name: "Copy meal", exact: true }).click();
  await expect(
    planned.getByRole("heading", { name: "Rice bowl", exact: true }),
  ).toHaveCount(2);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
});
