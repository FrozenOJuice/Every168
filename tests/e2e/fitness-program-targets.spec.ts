import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";

test("shares selected targets once and carries a completed set's note into a different workout", async ({
  page,
}) => {
  const post = async (path: string, data: object, version?: number) => {
    const response = await page.request.post(path, {
      headers: {
        Origin: "http://localhost:3100",
        "Idempotency-Key": randomUUID(),
        ...(version ? { "If-Match": `"${version}"` } : {}),
      },
      data,
    });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  await post("/api/__test/register", {
    name: "Fitness member",
    email: `targets-${randomUUID()}@example.com`,
    password: "Synthetic-test-password-123",
  });
  const movement = await post("/api/v1/exercises", { name: "Bench press" });
  const create = (title: string) =>
    post("/api/v1/strength-plans", {
      title,
      exercises: [
        {
          exerciseId: movement.id,
          sets: [{ targetReps: 10, targetWeightKg: 60 }],
        },
      ],
    });
  const a = await create("Upper A"),
    b = await create("Upper B");
  await post("/api/v1/training-programs", {
    title: "Upper rotation",
    startDate: "2026-12-01",
    steps: [{ workoutId: a.id }, { workoutId: b.id }],
  });
  await page.goto(`/fitness/workout/${a.id}`);
  const expand = page.getByRole("button", {
    name: "Expand Bench press exercise",
    exact: true,
  });
  await expand.click();
  await page.getByLabel("Target reps", { exact: true }).fill("12");
  await page.getByRole("button", { name: "Save workout", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Update matching workouts?",
  });
  await expect(dialog).toContainText("Upper B");
  await expect(dialog).toContainText("Reps 10 → 12");
  await dialog.getByRole("button", { name: "Update 2 workouts" }).click();
  await expect(page).toHaveURL(/\/fitness$/);
  const begin = async (id: string) => {
    const plan = await (
      await page.request.get("/api/v1/strength-plans/" + id)
    ).json();
    return post(
      `/api/v1/strength-plans/${id}/begin`,
      { startedAt: new Date().toISOString() },
      plan.version,
    );
  };
  const session = await begin(a.id);
  await page.goto("/fitness/session/" + session.id);
  const exerciseNote = page
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: "Exercise note" }) });
  await exerciseNote.locator("summary").click();
  await exerciseNote
    .getByRole("textbox", { name: "Exercise note" })
    .fill("Used the narrow grip");
  await page.getByRole("button", { name: "Complete set", exact: true }).click();
  const note = page
    .locator("details")
    .filter({ has: page.locator("summary", { hasText: "Set 1 note" }) });
  await note.locator("summary").click();
  await note
    .getByRole("textbox", { name: "Set 1 note" })
    .fill("Go slower next time");
  await note.getByRole("checkbox").check();
  await expect
    .poll(
      async () =>
        (
          await (
            await page.request.get("/api/v1/strength-workouts/" + session.id)
          ).json()
        ).exercises[0].sets[0].showNextTime,
    )
    .toBe(true);
  await page
    .getByRole("button", { name: "Finish workout", exact: true })
    .click();
  const review = page.getByRole("region", { name: "Bench press results 1" });
  await review
    .getByRole("button", { name: /Bench press/ })
    .first()
    .click();
  await expect(
    review.getByText("Used the narrow grip", { exact: true }),
  ).toBeVisible();
  await expect(
    review.getByText("Go slower next time", { exact: true }),
  ).toBeVisible();
  const next = await begin(b.id);
  expect(next.exercises[0].sets[0].targetReps).toBe(12);
  await page.goto("/fitness/session/" + next.id);
  const cues = page.getByRole("complementary", {
    name: "Notes from previous workouts",
  });
  await expect(cues).toContainText("Go slower next time");
  await expect(cues).toContainText("Upper A · Set 1");
  await expect(cues).not.toContainText("Used the narrow grip");
  await cues.getByRole("button", { name: "Dismiss cue" }).click();
  await expect(cues).toHaveCount(0);
  await page.reload();
  await expect(
    page.getByRole("button", { name: "Complete set", exact: true }),
  ).toBeVisible();
  await expect(cues).toHaveCount(0);
});
