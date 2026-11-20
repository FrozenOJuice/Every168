import { expect, it } from "vitest";
import { taskInput, tasksQuery, taskStateInput } from "./tasks";
it("captures a standalone task without an Inbox or organization requirement", () => {
  const task = taskInput.parse({ title: "Remember this" });
  expect(task).toMatchObject({
    projectId: null,
    sectionId: null,
    plannedDate: null,
    dueDate: null,
  });
  expect(task).not.toHaveProperty("inbox");
  expect(taskInput.safeParse({ title: "Old input", inbox: true }).success).toBe(
    false,
  );
  expect(taskStateInput.safeParse({ inbox: false }).success).toBe(false);
});
it("defaults task queries to All and rejects the retired Inbox scope", () => {
  expect(tasksQuery.parse({ date: "2026-11-08" }).view).toBe("all");
  expect(
    tasksQuery.safeParse({ date: "2026-11-08", view: "inbox" }).success,
  ).toBe(false);
  for (const view of ["today", "upcoming"])
    expect(tasksQuery.parse({ date: "2026-11-08", view }).view).toBe(view);
});

it("validates optional deadline filters and sort modes without requiring a date on tasks", () => {
  expect(tasksQuery.parse({ date: "2026-11-08" }).sort).toBe("manual");
  expect(
    tasksQuery.parse({
      date: "2026-11-08",
      sort: "due",
      dueFrom: "2026-11-01",
      dueTo: "2026-11-30",
    }),
  ).toMatchObject({ sort: "due", dueFrom: "2026-11-01", dueTo: "2026-11-30" });
  expect(
    tasksQuery.safeParse({
      date: "2026-11-08",
      dueFrom: "2026-11-30",
      dueTo: "2026-11-01",
    }).success,
  ).toBe(false);
  expect(
    tasksQuery.safeParse({ date: "2026-11-08", sort: "random" }).success,
  ).toBe(false);
});
