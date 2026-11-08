import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { fillCalendarField, saveCalendarPlan } from "./helpers/calendar-form";

test("Calendar time format persists through Settings and uses exact instants in both editors", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  const headers = () => ({
    Origin: "http://localhost:3100",
    "Idempotency-Key": randomUUID(),
  });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Calendar format",
          email: `clock-${randomUUID()}@example.com`,
          password: "Synthetic-clock-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  const created = await page.request.post("/api/v1/time-blocks", {
    headers: headers(),
    data: {
      title: "Clock preference plan",
      startsAt: "2026-11-10T20:30:00Z",
      endsAt: "2026-11-10T21:30:00Z",
    },
  });
  expect(created.status()).toBe(201);
  const plan = await created.json();
  await page.goto("/settings");
  await expect(page.getByLabel("Calendar time format")).toHaveValue("24h");
  await page.getByLabel("Timezone", { exact: true }).fill("America/Edmonton");
  await page.getByLabel("Calendar time format").selectOption("12h");
  await page
    .getByRole("button", { name: "Save preferences", exact: true })
    .click();
  await expect(
    page.getByText("Preferences saved.", { exact: true }),
  ).toBeVisible();
  await page.goto("/?view=day&date=2026-11-10");
  const axis = page.getByRole("slider", { name: "Hour spacing", exact: true });
  await expect(axis.locator(".hour-axis-start")).toHaveText("12:00 AM");
  await expect(axis.locator(".hour-axis-end")).toHaveText("12:00 AM");
  await expect(axis.getByText("12:00 PM", { exact: true })).toHaveCount(1);
  const grid = page.getByRole("region", {
    name: "Daily time grid",
    exact: true,
  });
  const record = grid.getByRole("button", {
    name: /Clock preference plan.*planned/,
  });
  await expect(record).toHaveAttribute("aria-label", /2:30 PM.*3:30 PM/);
  const labelBounds = await axis
    .getByText("12:00 PM", { exact: true })
    .boundingBox();
  const axisBounds = await axis.boundingBox();
  expect(labelBounds!.x).toBeGreaterThanOrEqual(axisBounds!.x);
  expect(labelBounds!.height).toBeLessThan(20);
  await expect(
    grid.getByRole("button", {
      name: "Select time on 2026-11-10 at 2:00 PM",
      exact: true,
    }),
  ).toHaveCount(1);
  await page.screenshot({
    path: info.outputPath("calendar-12-hour.png"),
    fullPage: false,
  });
  await record.dblclick();
  const editor = page.getByRole("dialog", { name: "Edit plan", exact: true });
  await expect(
    editor.getByRole("button", { name: "Start time", exact: true }),
  ).toHaveText("2:30 PM");
  await editor.getByRole("button", { name: "Start time", exact: true }).click();
  const picker = page.getByRole("dialog", {
    name: "Choose start time",
    exact: true,
  });
  await expect(
    picker.getByRole("listbox", { name: "AM/PM", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await fillCalendarField(editor, "Start", "2026-11-10T00:15");
  await saveCalendarPlan(editor);
  await expect(editor).toHaveCount(0);
  expect(
    (await (await page.request.get(`/api/v1/time-blocks/${plan.id}`)).json())
      .startsAt,
  ).toBe("2026-11-10T06:15:00.000Z");
  await record.dblclick();
  await fillCalendarField(editor, "Start", "2026-11-10T12:00");
  await expect(
    editor.getByRole("button", { name: "Start time", exact: true }),
  ).toHaveText("12:00 PM");
  await expect(page).toHaveTitle("Every168");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await saveCalendarPlan(editor);
  await expect(editor).toHaveCount(0);
  const noon = await (
    await page.request.get(`/api/v1/time-blocks/${plan.id}`)
  ).json();
  expect(noon.startsAt).toBe("2026-11-10T18:00:00.000Z");
  await page.goto("/?view=month&date=2026-11-10");
  if (info.project.name === "phone") {
    await expect(
      page.getByRole("link", {
        name: "Day view for 2026-11-10, 1 more records",
        exact: true,
      }),
    ).toBeVisible();
  } else {
    await expect(
      page
        .getByRole("region", { name: "Monthly calendar", exact: true })
        .getByRole("button", { name: /Clock preference plan.*planned/ }),
    ).toHaveAttribute("aria-label", /12:00 PM/);
  }
  await page.goto("/food?view=day&date=2026-11-10");
  const dayButton = page.getByRole("button", { name: "Day", exact: true });
  if (await dayButton.isVisible()) await dayButton.click();
  await page
    .getByRole("button", { name: "All activities", exact: true })
    .click();
  await expect(
    page
      .getByRole("region", { name: "Day activity", exact: true })
      .getByRole("button", { name: /Clock preference plan.*12:00 PM.*planned/ })
      .first(),
  ).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByLabel("Calendar time format")).toHaveValue("12h");
  await page.getByLabel("Calendar time format").selectOption("24h");
  await page
    .getByRole("button", { name: "Save preferences", exact: true })
    .click();
  await expect(
    page.getByText("Preferences saved.", { exact: true }),
  ).toBeVisible();
  await page.goto("/?view=week&date=2026-11-10");
  await expect(axis.locator(".hour-axis-start")).toHaveText("00:00");
  await expect(axis.locator(".hour-axis-end")).toHaveText("24:00");
  const weekRecord = page
    .getByRole("region", { name: "Weekly time grid", exact: true })
    .getByRole("button", { name: /Clock preference plan.*planned/ });
  await expect(weekRecord).toHaveAttribute("aria-label", /12:00.*13:00/);
  await weekRecord.dblclick();
  await expect(
    editor.getByRole("button", { name: "Start time", exact: true }),
  ).toHaveText("12:00");
  await editor.getByRole("button", { name: "Start time", exact: true }).click();
  await expect(
    picker.getByRole("listbox", { name: "AM/PM", exact: true }),
  ).toHaveCount(0);
  const hour = picker.getByRole("listbox", { name: "Hour", exact: true });
  await expect(hour.getByRole("option")).toHaveCount(24);
  await hour.press("End");
  await picker.getByRole("button", { name: "Set time", exact: true }).click();
  await expect(
    editor.getByRole("button", { name: "Start time", exact: true }),
  ).toHaveText("23:00");
  expect(
    (await (await page.request.get(`/api/v1/time-blocks/${plan.id}`)).json())
      .startsAt,
  ).toBe(noon.startsAt);
  await page.screenshot({
    path: info.outputPath("calendar-time-format.png"),
    fullPage: false,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});
