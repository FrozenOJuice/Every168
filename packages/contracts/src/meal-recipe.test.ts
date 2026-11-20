import { expect, it } from "vitest";
import { preparationInput } from "./nutrition";
const key = "10000000-0000-4000-8000-000000000001";
const other = "10000000-0000-4000-8000-000000000002";
const ingredient = { key, foodId: other, quantity: 1 };
it("accepts name-only meals and optional steps", () => {
  expect(
    preparationInput.safeParse({
      name: "Dinner",
      kind: "meal",
      ingredients: [],
    }).success,
  ).toBe(true);
});
it("links steps to unique ingredient identities, not array positions", () => {
  const input = {
    name: "Dinner",
    kind: "meal",
    ingredients: [ingredient],
    recipe: { yieldServings: 2, steps: ["Cook"], stepIngredients: [[key]] },
  };
  expect(preparationInput.safeParse(input).success).toBe(true);
  for (const stepIngredients of [[[other]], [[key, key]], [], [[key], []]])
    expect(
      preparationInput.safeParse({
        ...input,
        recipe: { ...input.recipe, stepIngredients },
      }).success,
    ).toBe(false);
  expect(
    preparationInput.safeParse({
      ...input,
      ingredients: [ingredient, ingredient],
    }).success,
  ).toBe(false);
});
