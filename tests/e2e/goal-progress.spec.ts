import { expect, test } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("goal milestones and supporting work stay connected to their originals", async ({
  page,
}, info) => {
  const post = (path: string, data: object) =>
    page.request.post(path, {
      headers: {
        Origin: "http://localhost:3100",
        "Idempotency-Key": randomUUID(),
      },
      data,
    });
  expect(
    (
      await post("/api/__test/register", {
        name: "Goal test",
        email: `goal-${randomUUID()}@example.com`,
        password: "Synthetic-goal-password-123",
      })
    ).ok(),
  ).toBeTruthy();
  expect(
    (await post("/api/v1/tasks", { title: "Write outline" })).ok(),
  ).toBeTruthy();
  expect(
    (
      await post("/api/v1/routines", {
        name: "Weekly review",
        steps: ["Read draft"],
      })
    ).ok(),
  ).toBeTruthy();
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 740 });
  await page.goto("/goals");
  await page.getByRole("button", { name: "Add goal" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Goal title").fill("Publish article");
  await dialog.getByRole("button", { name: "Add milestone" }).click();
  await dialog.getByLabel("Milestone 1", { exact: true }).fill("First draft");
  await dialog.getByRole("button", { name: "Create goal" }).click();
  await expect(dialog).toHaveCount(0);
  const card = page.getByRole("article").filter({ hasText: "Publish article" });
  await expect(card).toContainText("Next milestone · First draft");
  await card.getByText("0 of 1 milestones").click();
  await card.getByRole("checkbox", { name: "First draft" }).check();
  await expect(card).toContainText("1 of 1 milestones");
  await card.getByText("Supporting work", { exact: true }).click();
  await card.getByRole("button", { name: "Link task", exact: true }).click();
  await card.getByRole("button", { name: "Link Write outline" }).click();
  await expect(card.getByRole("link", { name: "Write outline" })).toBeVisible();
  await card.getByRole("button", { name: "Link routine", exact: true }).click();
  await card.getByRole("button", { name: "Link Weekly review" }).click();
  await card.getByRole("link", { name: "Weekly review" }).click();
  const routine = page.getByRole("region", { name: "Weekly review" });
  await routine.getByRole("checkbox", { name: "Read draft" }).check();
  await routine.getByRole("button", { name: "Finish routine" }).click();
  await expect(routine).toContainText("Completed 1 time");
  await page.goto("/goals");
  await card.getByText("Supporting work", { exact: true }).click();
  await expect(card).toContainText("1 completed run");
  await card.getByRole("button", { name: "Unlink Weekly review" }).click();
  await expect(card.getByRole("link", { name: "Weekly review" })).toHaveCount(
    0,
  );
  await card.getByRole("link", { name: "Write outline" }).click();
  await expect(page).toHaveURL(/tasks\?task=/);
});
