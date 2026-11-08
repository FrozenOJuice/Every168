import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("Day panel geometry is identical across Fitness, Food and Tasks", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 600 });
  const response = await page.request.post("/api/__test/register", {
    headers: { Origin: "http://localhost:3100" },
    data: {
      name: "Panel geometry",
      email: `panel-${randomUUID()}@example.com`,
      password: "Synthetic-panel-password-123",
    },
  });
  expect(response.ok()).toBe(true);
  const headers = () => ({
    Origin: "http://localhost:3100",
    "Idempotency-Key": randomUUID(),
  });
  const exercise = await page.request.post("/api/v1/exercises", {
    headers: headers(),
    data: { name: "Panel exercise" },
  });
  const { id } = await exercise.json();
  for (let n = 0; n < 6; n++) {
    const result = await page.request.post("/api/v1/strength-plans", {
      headers: headers(),
      data: {
        title: `Panel workout ${n}`,
        exercises: [{ exerciseId: id, sets: [{ targetReps: 8 }] }],
      },
    });
    expect(result.ok()).toBe(true);
  }
  const boxes = [];
  for (const path of ["/fitness", "/food", "/tasks"]) {
    await page.goto(path);
    const panel = page.locator(".domain-calendar-rail");
    await expect(panel).toBeVisible();
    const geometry = await panel.evaluate((e) => {
      const r = e.getBoundingClientRect();
      const s = getComputedStyle(e);
      return {
        x: r.x,
        y: r.y,
        width: r.width,
        height: r.height,
        grid: getComputedStyle(e.parentElement!).gridTemplateColumns,
        font: s.fontSize,
        gutter: getComputedStyle(document.documentElement).scrollbarGutter,
      };
    });

    boxes.push(geometry);
  }
  expect(boxes[0]?.gutter).toBe("stable");
  expect(boxes[0]?.width).toBe(350);
  expect(boxes[1]).toEqual(boxes[0]);
  expect(boxes[2]).toEqual(boxes[0]);
});
