import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const headers = () => ({
  Origin: "http://localhost:3100",
  "Idempotency-Key": randomUUID(),
});
test("shopping trips schedule once, appear in Food's Day panel and link from Calendar to their list", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Grocery planner",
          email: `trip-${randomUUID()}@example.com`,
          password: "Synthetic-trip-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  const list = await (
    await page.request.post("/api/v1/grocery-lists", {
      headers: headers(),
      data: { name: "Weekend groceries", items: [] },
    })
  ).json();
  await page.goto(`/food?view=groceries&date=2026-11-06&groceryId=${list.id}`);
  await page
    .getByRole("region", { name: "Grocery list", exact: true })
    .getByRole("button", { name: "Schedule shopping", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Schedule shopping",
    exact: true,
  });
  await dialog.getByLabel("Start", { exact: true }).fill("2026-11-07T10:00");
  await dialog.getByLabel("End", { exact: true }).fill("2026-11-07T11:00");
  let lost = true;
  await page.route("**/api/v1/grocery-lists/*/trips", async (route) => {
    if (route.request().method() === "POST" && lost) {
      lost = false;
      await route.fetch();
      await route.abort("failed");
    } else await route.continue();
  });
  await dialog
    .getByRole("button", { name: "Schedule shopping", exact: true })
    .click();
  await expect(
    dialog.getByRole("button", { name: "Retry save", exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Retry saved change", exact: true })
    .click();
  await expect(page).toHaveURL(/date=2026-11-07/);
  const trips = await (
    await page.request.get(`/api/v1/grocery-lists/${list.id}/trips`)
  ).json();
  expect(trips).toHaveLength(1);
  await expect(
    page.getByRole("region", { name: "Shopping trips", exact: true }),
  ).toContainText("Nov 7, 2026");
  if (info.project.name === "phone")
    await page.getByRole("button", { name: "Day", exact: true }).click();
  await expect(
    page
      .locator(`[data-calendar-record="${trips[0].timeBlockId}"]:visible`)
      .first(),
  ).toBeVisible();
  if (info.project.name === "phone")
    await page
      .getByRole("button", { name: "Close dialog", exact: true })
      .click();
  await page
    .getByRole("region", { name: "Shopping trips", exact: true })
    .getByRole("link")
    .click();
  await expect(page).toHaveURL(/\/\?date=2026-11-07&view=day/);
  await expect(
    page.getByRole("button", { name: "Add", exact: true }),
  ).toBeVisible();
  await page
    .locator(`[data-calendar-record="${trips[0].timeBlockId}"]:visible`)
    .first()
    .press("Enter");
  const open = page.getByRole("link", {
    name: "Open grocery list",
    exact: true,
  });
  await expect(open).toHaveAttribute(
    "href",
    new RegExp(`groceryId=${list.id}`),
  );
  await open.click();
  await expect(
    page.getByRole("heading", { name: list.name, exact: true }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("scheduled-groceries.png"),
    fullPage: true,
  });
  // The same domain adapter is available in Calendar's Add menu.
  await page.goto("/?view=day&date=2026-11-08");
  await page.getByRole("button", { name: "Add", exact: true }).click();
  await page
    .getByRole("menuitem", { name: "Schedule shopping", exact: true })
    .click();
  await page
    .getByRole("dialog", { name: "Schedule shopping", exact: true })
    .getByRole("searchbox", { name: "Search grocery lists", exact: true })
    .fill("Weekend");
  await page
    .getByRole("dialog", { name: "Schedule shopping", exact: true })
    .getByRole("button", { name: /^Weekend groceries/ })
    .click();
  const scheduler = page.getByRole("dialog", {
    name: "Schedule shopping",
    exact: true,
  });
  await scheduler.getByLabel("Start", { exact: true }).fill("2026-11-08T13:00");
  await scheduler.getByLabel("End", { exact: true }).fill("2026-11-08T14:00");
  await scheduler
    .getByRole("button", { name: "Schedule shopping", exact: true })
    .click();
  await expect(scheduler).toHaveCount(0);
  const saved = await (
    await page.request.get(`/api/v1/grocery-lists/${list.id}/trips`)
  ).json();
  expect(saved).toHaveLength(2);
});

test("Calendar retries a failed grocery lookup from the plan details", async ({
  page,
}) => {
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Calendar member",
          email: `lookup-${randomUUID()}@example.com`,
          password: "Synthetic-trip-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  const created = await page.request.post("/api/v1/grocery-lists", {
    headers: headers(),
    data: { name: "Weekend groceries", items: [] },
  });
  expect(created.status()).toBe(201);
  const list = await created.json();
  const scheduled = await page.request.post(
    `/api/v1/grocery-lists/${list.id}/trips`,
    {
      headers: { ...headers(), "If-Match": `"${list.version}"` },
      data: {
        startsAt: "2026-11-07T17:00:00Z",
        endsAt: "2026-11-07T18:00:00Z",
        notes: null,
      },
    },
  );
  expect(scheduled.status()).toBe(201);
  const { timeBlockId } = await scheduled.json();
  const lookup = `**/grocery-trips/for-block/${timeBlockId}`;
  await page.route(lookup, (r) =>
    r.fulfill({ status: 503, body: "Unavailable" }),
  );
  await page.goto("/?date=2026-11-07&view=day");
  await page
    .locator(`[data-calendar-record="${timeBlockId}"]:visible`)
    .first()
    .press("Enter");
  const editor = page.getByRole("dialog", { name: "Edit plan", exact: true });
  const retry = editor.getByRole("button", { name: "Retry grocery link" });
  await expect(retry).toBeVisible();
  await page.unroute(lookup);
  await retry.click();
  await expect(
    editor.getByRole("link", { name: "Open grocery list" }),
  ).toHaveAttribute("href", new RegExp(`groceryId=${list.id}`));
  await expect(retry).toHaveCount(0);
});
