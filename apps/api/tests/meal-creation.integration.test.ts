import { randomUUID } from "node:crypto";
import request from "supertest";
import { expect, it } from "vitest";
import { testApp, origin, commandHeaders } from "./helpers.js";
const { app, signUp } = testApp();
it("saves incomplete meals with unknown nutrition and retains linked steps, private references, revisions and historical snapshots", async () => {
  const a = await signUp(),
    b = await signUp();
  const write = (
    cookie: string,
    path: string,
    data: object,
    method: "post" | "put" = "post",
    version = 1,
    key = randomUUID(),
  ) =>
    request(app)
      [method](`/api/v1/${path}`)
      .set("Cookie", cookie)
      .set("Origin", origin)
      .set({ ...commandHeaders(version), "Idempotency-Key": key })
      .send(data);
  const empty = { name: "Dinner idea", kind: "meal", ingredients: [] };
  const key = randomUUID();
  const meal = (
    await write(a.cookie, "food-preparations", empty, "post", 1, key).expect(
      201,
    )
  ).body;
  expect(meal.calories).toBeNull();
  expect(
    (
      await write(a.cookie, "food-preparations", empty, "post", 1, key).expect(
        201,
      )
    ).body.id,
  ).toBe(meal.id);
  const entry = (
    await write(a.cookie, "food-entries", {
      foodId: meal.id,
      consumedAt: "2026-11-07T12:00:00Z",
      quantity: 1,
    }).expect(201)
  ).body;
  expect(entry.caloriesSnapshot).toBeNull();
  const food = (
    await write(a.cookie, "foods", {
      name: "Rice",
      servingAmount: 100,
      servingUnit: "g",
      calories: 100,
      fatG: 0,
    }).expect(201)
  ).body;
  const ingredientKey = randomUUID();
  const input = {
    ...empty,
    ingredients: [{ key: ingredientKey, foodId: food.id, quantity: 4 }],
    recipe: {
      yieldServings: 2,
      steps: ["Cook rice"],
      stepIngredients: [[ingredientKey]],
    },
  };
  await write(b.cookie, "food-preparations", input).expect(404);
  const saved = (
    await write(
      a.cookie,
      `food-preparations/${meal.id}`,
      input,
      "put",
      meal.version,
    ).expect(200)
  ).body;
  expect(saved.calories).toBe(200);
  expect(saved.fatG).toBe(0);
  expect(saved.proteinG).toBeNull();
  expect(saved.recipe.stepIngredients).toEqual([[ingredientKey]]);
  expect(saved.ingredients[0].key).toBe(ingredientKey);
  await write(
    a.cookie,
    `food-preparations/${meal.id}`,
    input,
    "put",
    meal.version,
  ).expect(409);
  const rescaled = (
    await write(
      a.cookie,
      `food-preparations/${meal.id}`,
      { ...input, recipe: { ...input.recipe, yieldServings: 4 } },
      "put",
      saved.version,
    ).expect(200)
  ).body;
  expect(rescaled.calories).toBe(100);
  expect(rescaled.ingredients[0].quantity).toBe(4);
  const historical = (
    await request(app)
      .get(`/api/v1/food-entries/${entry.id}`)
      .set("Cookie", a.cookie)
      .expect(200)
  ).body;
  expect(historical.caloriesSnapshot).toBeNull();
  await write(
    a.cookie,
    `food-preparations/${meal.id}`,
    {
      ...input,
      recipe: { ...input.recipe, stepIngredients: [[randomUUID()]] },
    },
    "put",
    rescaled.version,
  ).expect(422);
});
