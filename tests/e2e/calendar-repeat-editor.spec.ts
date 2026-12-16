import { randomUUID } from "node:crypto";
import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import {
  selectCalendarScope,
  selectCalendarRepeat,
} from "./helpers/calendar-form";

test("repeat controls are inline, uncluttered and use a keyboard-accessible custom scope dropdown", async ({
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
          name: "Inline repeat",
          email: `inline-${randomUUID()}@example.com`,
          password: "Synthetic-repeat-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  const result = await page.request.post("/api/v1/calendar/series", {
    headers: headers(),
    data: {
      title: "Tuesday plan",
      timezone: "UTC",
      startDate: "2026-11-03",
      untilDate: "2026-12-22",
      startMinute: 870,
      durationMinutes: 60,
      frequency: "weekly",
      interval: 1,
      weekdays: [2],
    },
  });
  expect(result.status()).toBe(201);
  const initial = (await result.json()).series;
  await page.goto("/?date=2026-11-10&view=day");
  const plan = page
    .getByRole("region", { name: "Daily time grid", exact: true })
    .getByRole("button", { name: /Tuesday plan.*planned/ });
  await expect(plan).not.toContainText(/Repeats|Exception/);
  const launcher = page.getByRole("button", {
    name: "Ask Assistant",
    exact: true,
  });
  await expect(launcher).toBeVisible();
  const lookup = page.waitForResponse((r) =>
    r.url().includes("/grocery-trips/for-block/"),
  );
  await plan.dblclick();
  expect(await (await lookup).json()).toBeNull();
  await expect(launcher).toBeHidden();
  const editor = page.getByRole("dialog", { name: "Edit plan", exact: true });
  await expect(
    editor.getByRole("textbox", { name: "Title", exact: true }),
  ).toBeFocused();
  await expect(
    editor.getByRole("button", { name: "Repeat", exact: true }),
  ).toHaveText("Weekly");
  await expect(
    editor.getByRole("button", { name: "Repeat through", exact: true }),
  ).toContainText("Dec 22, 2026");
  await expect(
    editor.getByRole("button", { name: "Edit repeating rule", exact: true }),
  ).toHaveCount(0);
  await expect(
    editor.getByText(
      /Every week on|First dates:|Time zone settings|Deleted occurrences stay excluded/,
    ),
  ).toHaveCount(0);
  await expect(
    editor.getByRole("button", { name: "Retry grocery link" }),
  ).toHaveCount(0);
  await expect(editor.locator("select")).toHaveCount(0);
  await expect(
    editor.getByRole("heading", { name: "Details", exact: true }),
  ).toHaveCount(0);
  await expect(
    editor.getByRole("textbox", { name: "Notes (optional)", exact: true }),
  ).not.toBeVisible();
  await expect(
    editor
      .getByRole("region", { name: "Date & time", exact: true })
      .getByRole("button", { name: "Start time", exact: true }),
  ).toBeVisible();
  await expect(
    editor
      .locator(".form-footer")
      .getByRole("button", { name: "Apply changes to", exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: info.outputPath("editor-sections.png"),
    fullPage: false,
  });

  await selectCalendarRepeat(editor, "daily");
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(editor.getByRole("alert")).toContainText(
    "Choose this and following occurrences or entire series",
  );
  expect(
    (
      await (
        await page.request.get(`/api/v1/calendar/series/${initial.id}`)
      ).json()
    ).version,
  ).toBe(initial.version);
  const trigger = editor.getByRole("button", {
    name: "Apply changes to",
    exact: true,
  });
  await trigger.click();
  await expect(
    editor.getByRole("menuitemradio", { name: "This occurrence", exact: true }),
  ).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(trigger).toBeFocused();
  await expect(editor).toBeVisible();
  await trigger.press("ArrowDown");
  await page.keyboard.press("End");
  await page.keyboard.press("Enter");
  await expect(trigger).toHaveText("Entire series");
  await trigger.click();
  const options = editor.getByRole("menuitemradio");
  await expect(options).toHaveCount(3);
  let lastBottom = 0;
  for (const option of await options.all()) {
    const bounds = (await option.boundingBox())!;
    expect(bounds.width).toBeGreaterThan(250);
    expect(bounds.height).toBeGreaterThanOrEqual(
      info.project.name === "phone" ? 44 : 32,
    );
    expect(bounds.y).toBeGreaterThanOrEqual(lastBottom);
    lastBottom = bounds.y + bounds.height;
  }
  await expect(page).toHaveTitle("Every168");
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("inline-repeat-editor.png"),
    fullPage: false,
  });
  await page.keyboard.press("Escape");
  const keys: string[] = [],
    versions: string[] = [];
  await page.route(`**/api/v1/calendar/series/${initial.id}`, async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    keys.push(route.request().headers()["idempotency-key"]!);
    versions.push(route.request().headers()["if-match"]!);
    if (keys.length === 1) {
      expect((await route.fetch()).status()).toBe(200);
      await route.abort("failed");
    } else await route.continue();
  });
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  await expect(trigger).toBeDisabled();
  await expect(
    editor.getByRole("button", { name: "Close dialog", exact: true }),
  ).toBeDisabled();
  await editor.getByRole("button", { name: "Retry save", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(launcher).toBeVisible();
  await expect(page).toHaveURL(/date=2026-11-10/);
  expect(keys).toHaveLength(2);
  expect(keys[0]).toBe(keys[1]);
  expect(versions[0]).toBe(versions[1]);
  await page.unroute(`**/api/v1/calendar/series/${initial.id}`);
  expect(
    (
      await (
        await page.request.get(`/api/v1/calendar/series/${initial.id}`)
      ).json()
    ).frequency,
  ).toBe("daily");
  await expect(page.locator(".calendar-interactions")).toHaveAttribute(
    "aria-busy",
    "false",
  );
  await page.keyboard.press("Meta+z");
  await expect
    .poll(
      async () =>
        (
          await (
            await page.request.get(`/api/v1/calendar/series/${initial.id}`)
          ).json()
        ).frequency,
    )
    .toBe("weekly");
  await expect(page.locator(".calendar-interactions")).toHaveAttribute(
    "aria-busy",
    "false",
  );
  await plan.dblclick();
  await selectCalendarScope(editor, "following");
  await expect(trigger).toHaveText("This and following occurrences");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("inline rule drafts keep their opened revision through a background refresh", async ({
  page,
}) => {
  const headers = () => ({
    Origin: "http://localhost:3100",
    "Idempotency-Key": randomUUID(),
  });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Repeat conflict",
          email: `repeat-conflict-${randomUUID()}@example.com`,
          password: "Synthetic-repeat-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  const input = {
    title: "Revision plan",
    timezone: "UTC",
    startDate: "2026-11-03",
    untilDate: "2026-12-22",
    startMinute: 870,
    durationMinutes: 60,
    frequency: "weekly",
    interval: 1,
    weekdays: [2],
  };
  const created = await page.request.post("/api/v1/calendar/series", {
    headers: headers(),
    data: input,
  });
  expect(created.status()).toBe(201);
  const original = (await created.json()).series;
  await page.goto("/?date=2026-11-10&view=day");
  await page
    .getByRole("region", { name: "Daily time grid", exact: true })
    .getByRole("button", { name: /Revision plan.*planned/ })
    .dblclick();
  const editor = page.getByRole("dialog", { name: "Edit plan", exact: true });
  await selectCalendarRepeat(editor, "daily");
  await selectCalendarScope(editor, "all");
  const url = `/api/v1/calendar/series/${original.id}`;
  const outside = await page.request.put(url, {
    headers: { ...headers(), "If-Match": `"${original.version}"` },
    data: { ...input, notes: "Saved elsewhere", scope: "all" },
  });
  expect(outside.status()).toBe(200);
  const updated = (await outside.json()).series;
  await page.clock.install();
  await page.clock.fastForward(31000);
  const refreshed = page.waitForResponse(
    (r) => r.url().endsWith(url) && r.request().method() === "GET",
  );
  await page.evaluate(() =>
    window.dispatchEvent(new Event("visibilitychange")),
  );
  expect((await (await refreshed).json()).version).toBe(updated.version);
  await expect(
    editor.getByRole("button", { name: "Repeat", exact: true }),
  ).toHaveText("Daily");
  const saved = page.waitForResponse(
    (r) => r.url().endsWith(url) && r.request().method() === "PUT",
  );
  await editor.getByRole("button", { name: "Save", exact: true }).click();
  const rejected = await saved;
  expect(rejected.status()).toBe(409);
  expect(rejected.request().headers()["if-match"]).toBe(
    `"${original.version}"`,
  );
  await expect(
    editor.getByRole("button", {
      name: "Reload latest (discard edits)",
      exact: true,
    }),
  ).toBeVisible();
  expect(await (await page.request.get(url)).json()).toMatchObject({
    notes: "Saved elsewhere",
    frequency: "weekly",
  });
});

test("one-time editors stay compact and add repetition to the original timed or all-day plan", async ({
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
          name: "Simple plans",
          email: `simple-${randomUUID()}@example.com`,
          password: "Synthetic-simple-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  for (const allDay of [false, true]) {
    const title = allDay ? "Simple date plan" : "Simple timed plan";
    const created = await page.request.post(
      allDay ? "/api/v1/calendar/items" : "/api/v1/time-blocks",
      {
        headers: headers(),
        data: allDay
          ? {
              title,
              kind: "all_day",
              date: "2026-11-10",
              endDate: "2026-11-10",
            }
          : {
              title,
              startsAt: "2026-11-10T09:00:00Z",
              endsAt: "2026-11-10T10:00:00Z",
            },
      },
    );
    expect(created.status()).toBe(201);
    const source = await created.json();
    await page.goto("/?date=2026-11-10&view=day");
    const grid = page.getByRole("region", {
      name: "Daily time grid",
      exact: true,
    });
    await grid
      .getByRole("button", {
        name: new RegExp(title + (allDay ? ", all day" : ".*planned")),
      })
      .dblclick();
    const editor = page.getByRole("dialog", { name: "Edit plan", exact: true });
    await expect(
      editor.getByRole("button", { name: "Repeat", exact: true }),
    ).toHaveText("Doesn’t repeat");
    await expect(
      editor.getByRole("button", { name: "Repeat through", exact: true }),
    ).toHaveCount(0);
    await expect(editor.getByLabel("Notes (optional)")).not.toBeVisible();
    await expect(
      editor.getByRole("heading", { name: "Details", exact: true }),
    ).toHaveCount(0);
    await page.screenshot({
      path: info.outputPath(allDay ? "simple-all-day.png" : "simple-timed.png"),
      fullPage: false,
    });
    await selectCalendarRepeat(editor, "daily");
    const { fillCalendarField } = await import("./helpers/calendar-form");
    await fillCalendarField(editor, "Repeat through", "2026-11-12");
    await editor.getByRole("button", { name: "Save", exact: true }).click();
    await expect(editor).toHaveCount(0);
    const read = async () =>
      allDay
        ? await (
            await page.request.get(
              "/api/v1/calendar/items?from=2026-11-09&to=2026-11-15",
            )
          ).json()
        : (await (await page.request.get("/api/v1/weeks/2026-11-09")).json())
            .blocks;
    const occurrences = (await read()).filter(
      (item: { title: string }) => item.title === title,
    );
    expect(occurrences).toHaveLength(3);
    expect(
      occurrences.find((item: { id: string }) => item.id === source.id)
        .seriesId,
    ).toBeTruthy();
    await expect(page.locator(".calendar-interactions")).toHaveAttribute(
      "aria-busy",
      "false",
    );
    await page.keyboard.press("Meta+z");
    await expect
      .poll(
        async () =>
          (await read()).filter(
            (item: { title: string }) => item.title === title,
          ).length,
      )
      .toBe(1);
    expect(
      (await read()).find((item: { id: string }) => item.id === source.id)
        .seriesId,
    ).toBeNull();
  }
});
