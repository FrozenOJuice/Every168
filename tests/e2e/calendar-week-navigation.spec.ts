import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { openCalendarPlan } from "./helpers/calendar-form";

test("Week follows the chosen date and saves an open-ended yearly plan", async ({
  page,
}, info) => {
  const signup = await page.request.post("/api/__test/register", {
    headers: {
      Origin: "http://localhost:3100",
      "Idempotency-Key": randomUUID(),
    },
    data: {
      name: "Calendar member",
      email: `week-${randomUUID()}@example.com`,
      password: "Synthetic-calendar-password-123",
    },
  });
  expect(signup.ok()).toBe(true);
  await page.goto("/?date=2026-12-31&view=week");
  await expect(
    page.getByRole("button", {
      name: "Jump to date, December 28, 2026-January 3, 2027",
    }),
  ).toHaveText("December 28-January 3");
  const day = page.locator('.grid-day-heading[data-date="2026-12-31"]');
  if (info.project.name === "phone") {
    await expect(day).toBeInViewport({ ratio: 0.95 });
    await day.tap();
    await expect(
      page.getByRole("region", { name: "Daily time grid", exact: true }),
    ).toBeVisible();
    await page.getByRole("link", { name: "Week", exact: true }).click();
    await expect(day).toBeInViewport({ ratio: 0.95 });
  }
  if (info.project.name === "phone") {
    await page
      .locator(".calendar-scroll")
      .evaluate((grid) => (grid.scrollLeft = 0));
  }
  await openCalendarPlan(page);
  const editor = page.getByRole("dialog");
  await editor
    .getByRole("textbox", { name: "Title", exact: true })
    .fill("Year-end review");
  await editor.getByRole("button", { name: "Repeat", exact: true }).click();
  await editor
    .getByRole("menuitemradio", { name: "Yearly", exact: true })
    .click();
  await expect(editor.getByText("No end date", { exact: true })).toBeVisible();
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor).toHaveCount(0);
  if (info.project.name === "phone") {
    await expect(day).toBeInViewport({ ratio: 0.95 });
    await page.getByRole("link", { name: "Today", exact: true }).click();
    await expect(page.locator(".grid-day-heading.is-today")).toBeInViewport({
      ratio: 0.95,
    });
  }
  await page.goto("/?date=2032-12-31&view=day");
  await expect(
    page
      .getByRole("region", { name: "Daily time grid", exact: true })
      .getByRole("button", { name: /Year-end review/ }),
  ).toBeVisible();
});

test("Calendar groups date navigation and recovers from partial and combined read failures", async ({
  page,
}, info) => {
  const signup = await page.request.post("/api/__test/register", {
    headers: {
      Origin: "http://localhost:3100",
      "Idempotency-Key": randomUUID(),
    },
    data: {
      name: "Calendar member",
      email: `notice-${randomUUID()}@example.com`,
      password: "Synthetic-calendar-password-123",
    },
  });
  expect(signup.ok()).toBe(true);
  let failPlans = true;
  let failActivity = true;
  let planReads = 0;
  await page.route("**/api/v1/calendar/items?*", (route) => {
    planReads++;
    return failPlans
      ? route.fulfill({ status: 503, body: "Unavailable" })
      : route.continue();
  });
  await page.route("**/api/v1/calendar/activity?*", (route) =>
    failActivity
      ? route.fulfill({ status: 503, body: "Unavailable" })
      : route.continue(),
  );
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/?date=2026-11-16&view=week");
  const dates = page.getByRole("navigation", { name: "Calendar dates" });
  await expect(
    page.getByRole("link", { name: "Today", exact: true }),
  ).toBeVisible();
  const label = dates.getByRole("button", { name: /Jump to date/ });
  await expect(label).toHaveText("November 16-22");
  await expect(dates).toBeInViewport({ ratio: 1 });
  const notice = page
    .getByRole("alert")
    .filter({ has: page.getByRole("button", { name: "Retry", exact: true }) });
  await expect(notice).toHaveText(/Couldn’t refresh the calendar/);
  expect((await notice.boundingBox())!.height).toBeLessThan(80);
  failPlans = false;
  await notice.getByRole("button").click();
  await expect(
    page.getByRole("region", { name: "Weekly time grid" }),
  ).toBeVisible();
  await expect(notice).toHaveText(/Couldn’t refresh activity/);
  const successfulReadCount = planReads;
  failActivity = false;
  await notice.getByRole("button").click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByText("Loading activity…")).toHaveCount(0);
  expect(planReads).toBe(successfulReadCount);
});
