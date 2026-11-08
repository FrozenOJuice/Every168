import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test("workout stars persist, filter, recover exact writes and work in editors and drafts", async ({
  page,
}, info) => {
  if (info.project.name === "phone")
    await page.setViewportSize({ width: 320, height: 844 });
  const headers = () => ({
    Origin: "http://localhost:3100",
    "Idempotency-Key": randomUUID(),
  });
  expect(
    (
      await page.request.post("/api/__test/register", {
        headers: headers(),
        data: {
          name: "Workout stars",
          email: `workout-stars-${randomUUID()}@example.com`,
          password: "Synthetic-workout-stars-password-123",
        },
      })
    ).ok(),
  ).toBe(true);
  const exercise = await (
    await page.request.post("/api/v1/exercises", {
      headers: headers(),
      data: { name: "Star press" },
    })
  ).json();
  const input = {
    title: "Upper body",
    exercises: [{ exerciseId: exercise.id, sets: [{ targetReps: 8 }] }],
  };
  const upper = await (
    await page.request.post("/api/v1/strength-plans", {
      headers: headers(),
      data: input,
    })
  ).json();
  await page.request.post("/api/v1/strength-plans", {
    headers: headers(),
    data: { ...input, title: "Leg day" },
  });
  await page.request.post("/api/v1/strength-plans", {
    headers: headers(),
    data: {
      title: "Quick draft",
      isDraft: true,
      favourite: true,
      exercises: [],
    },
  });
  const card = (name: string) =>
    page
      .locator(".fitness-workout-card")
      .filter({ has: page.getByRole("heading", { name, exact: true }) });
  await page.goto("/fitness");
  await expect(card("Upper body")).toBeVisible();
  const controlsBox = (await page
    .locator(".fitness-workout-filters")
    .boundingBox())!;
  const cardsBox = (await page.locator(".fitness-cards").boundingBox())!;
  expect(cardsBox.y - controlsBox.y - controlsBox.height).toBeCloseTo(16, 0);
  await card("Upper body")
    .getByRole("button", { name: "Favourite Upper body", exact: true })
    .click();
  await expect(
    card("Upper body").getByRole("button", {
      name: "Unfavourite Upper body",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  const filter = page.getByRole("button", { name: "Favourites", exact: true });
  await filter.click();
  await expect(card("Upper body")).toBeVisible();
  await expect(card("Leg day")).toHaveCount(0);
  await expect(card("Quick draft")).toBeVisible();
  const search = page.getByRole("searchbox", {
    name: "Search workouts",
    exact: true,
  });
  await search.fill("Upper");
  await expect(card("Quick draft")).toHaveCount(0);
  await search.fill("");
  await expect(card("Quick draft")).toBeVisible();
  const attempts: { key: string; version: string; body: string }[] = [];
  await page.route(
    `**/api/v1/strength-plans/${upper.id}/favourite`,
    async (route) => {
      const req = route.request();
      attempts.push({
        key: req.headers()["idempotency-key"]!,
        version: req.headers()["if-match"]!,
        body: req.postData()!,
      });
      if (attempts.length === 1) {
        await route.fetch();
        await route.abort("failed");
      } else await route.continue();
    },
  );
  await card("Upper body")
    .getByRole("button", { name: "Unfavourite Upper body", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Retry same change", exact: true }),
  ).toBeVisible();
  await expect(filter).toBeDisabled();
  const written = await (
    await page.request.get(`/api/v1/strength-plans/${upper.id}`)
  ).json();
  expect(written.favourite).toBe(false);
  await page.reload();
  await page
    .getByRole("button", { name: "Retry same change", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Retry same change", exact: true }),
  ).toHaveCount(0);
  expect(attempts).toHaveLength(2);
  expect(attempts[1]).toEqual(attempts[0]);
  expect(
    (
      await (
        await page.request.get(`/api/v1/strength-plans/${upper.id}`)
      ).json()
    ).version,
  ).toBe(written.version);
  await card("Upper body")
    .getByRole("link", { name: "Edit", exact: true })
    .click();
  const editorStar = page
    .locator(".editor-heading")
    .getByRole("button", { name: "Favourite", exact: true });
  await expect(editorStar).toHaveAttribute("aria-pressed", "false");
  await editorStar.click();
  await page.reload();
  await expect(editorStar).toHaveAttribute("aria-pressed", "true");
  const title = page.getByRole("heading", {
    name: "Edit workout",
    exact: true,
  });
  const titleBox = (await title.boundingBox())!,
    starBox = (await editorStar.boundingBox())!;
  expect(titleBox.x + titleBox.width).toBeLessThanOrEqual(starBox.x);
  await expect(
    page.getByRole("button", { name: "Workout actions", exact: true }),
  ).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: info.outputPath("workout-editor-favourite.png"),
    fullPage: false,
  });
  await page.getByRole("button", { name: "Save workout", exact: true }).click();
  await expect(
    card("Upper body").getByRole("button", {
      name: "Unfavourite Upper body",
      exact: true,
    }),
  ).toBeVisible();
  await page.getByRole("link", { name: "Create workout", exact: true }).click();
  await editorStar.click();
  await page
    .getByLabel("Workout name", { exact: true })
    .fill("My favourite draft");
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  const draft = card("My favourite draft");
  await expect(
    draft.getByRole("button", {
      name: "Unfavourite My favourite draft",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "true");
  await draft
    .getByRole("link", { name: "Continue editing", exact: true })
    .click();
  await editorStar.click();
  await page
    .getByRole("button", { name: "Back to Fitness", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Save your changes?", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Keep editing", exact: true }).click();
  await page.getByRole("button", { name: "Save draft", exact: true }).click();
  await expect(
    draft.getByRole("button", {
      name: "Favourite My favourite draft",
      exact: true,
    }),
  ).toHaveAttribute("aria-pressed", "false");
  await filter.click();
  await search.fill("My favourite draft");
  await expect(
    page.getByText("No workouts match your search.", { exact: true }),
  ).toBeVisible();
  await search.fill("");
  await expect(card("Upper body")).toBeVisible();
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await page.screenshot({
    path: info.outputPath("workout-favourites-filter.png"),
    fullPage: false,
  });
});
