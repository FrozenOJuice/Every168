import { describe, expect, it } from "vitest";
import type { CatalogueFood, Food, FoodEntry } from "@168hours/contracts";
import { logNutritionPreview } from "./food-log-preview";

const nutrition = {
  calories: 204,
  proteinG: 12,
  carbsG: null,
  fatG: 0,
  fiberG: null,
};
const catalogue = {
  ...nutrition,
  servingAmount: 100,
  portions: [{ id: "cup", label: "Cup", grams: 250 }],
} as CatalogueFood;

describe("logging nutrition preview", () => {
  it("scales documented grams and portions while distinguishing zero and unknown", () => {
    expect(
      logNutritionPreview({ catalogue, quantity: 50, portionId: "g" }),
    ).toEqual({
      calories: 102,
      proteinG: 6,
      carbsG: null,
      fatG: 0,
      fiberG: null,
    });
    expect(
      logNutritionPreview({ catalogue, quantity: 2, portionId: "cup" })
        ?.calories,
    ).toBe(1020);
  });
  it("uses recorded snapshots for corrections and repeats, not current definitions", () => {
    const entry = {
      catalogueId: "source",
      servingAmountSnapshot: 100,
      caloriesSnapshot: 100,
      proteinGSnapshot: null,
      carbsGSnapshot: 0,
      fatGSnapshot: 1,
      fiberGSnapshot: null,
    } as FoodEntry;
    expect(
      logNutritionPreview({ catalogue, entry, quantity: 0.75 })?.calories,
    ).toBe(75);
    expect(logNutritionPreview({ entry, quantity: 0.75 })?.carbsG).toBe(0);
  });
  it("calculates edited ingredient quantities across the full recipe yield", () => {
    const food = {
      ...nutrition,
      yieldServings: 4,
      ingredients: [
        { ...nutrition, quantity: 2 },
        { ...nutrition, quantity: 1 },
      ],
    } as Food;
    expect(
      logNutritionPreview({ food, quantity: 2, ingredientQuantities: [1, 3] }),
    ).toEqual({
      calories: 408,
      proteinG: 24,
      carbsG: null,
      fatG: 0,
      fiberG: null,
    });
    expect(
      logNutritionPreview({
        food,
        quantity: 1,
        ingredientQuantities: [NaN, 1],
      }),
    ).toBeNull();
  });
  it("does not display misleading totals for missing or invalid amounts and units", () => {
    for (const quantity of [undefined, NaN, 0, -1, Infinity, 100001]) {
      expect(
        logNutritionPreview({ catalogue, quantity, portionId: "g" }),
      ).toBeNull();
    }
    expect(
      logNutritionPreview({ catalogue, quantity: 1, portionId: "missing" }),
    ).toBeNull();
  });
  it("scales quick entries and preserves blank nutrients as unknown", () => {
    expect(
      logNutritionPreview({
        quantity: 2,
        quickFood: { calories: 80, proteinG: 0 },
      }),
    ).toEqual({
      calories: 160,
      proteinG: 0,
      carbsG: null,
      fatG: null,
      fiberG: null,
    });
  });
});
