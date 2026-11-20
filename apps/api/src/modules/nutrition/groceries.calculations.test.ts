import { expect, it } from "vitest";
import { ingredientSnapshotSchema } from "@168hours/contracts";
import { groceryIngredients } from "./groceries.calculations.js";
const ingredient = (
  name: string,
  quantity: number,
  unit: "g" | "ml" | "serving" = "g",
  foodId: string | null = "00000000-0000-4000-8000-000000000001",
) =>
  ingredientSnapshotSchema.parse({
    name,
    quantity,
    servingAmount: 100,
    servingUnit: unit,
    foodId,
  });
it("scales batches and nested meals, combines matching sources, and keeps incompatible units separate", () => {
  const nested = "00000000-0000-4000-8000-000000000002";
  const foods = [
    {
      id: "main",
      name: "Main",
      kind: "meal" as const,
      yieldServings: 4,
      ingredients: [
        ingredient("Rice", 2),
        { ...ingredient("Sauce", 2, "serving", nested), servingAmount: 1 },
        ingredient("Rice", 1, "ml"),
      ],
    },
    {
      id: nested,
      name: "Sauce",
      kind: "meal" as const,
      yieldServings: 2,
      ingredients: [ingredient("Rice", 1)],
    },
  ];
  let next = 0;
  const items = groceryIngredients(
    [
      { foodId: "main", quantity: 2 },
      { foodId: "main", quantity: 2 },
    ],
    foods,
    () => String(++next),
  );
  expect(items.map((i) => [i.name, i.quantity, i.unit])).toEqual([
    ["Rice", 300, "g"],
    ["Rice", 100, "ml"],
  ]);
  expect(items.every((i) => !i.checked)).toBe(true);
});
it("does not merge different foods with the same name or different sources", () => {
  const first = ingredient("Rice", 1),
    second = { ...first, foodId: "00000000-0000-4000-8000-000000000003" };
  expect(
    groceryIngredients(
      [{ foodId: "meal", quantity: 1 }],
      [
        {
          id: "meal",
          name: "Meal",
          kind: "meal",
          yieldServings: 1,
          ingredients: [
            first,
            second,
            { ...first, foodId: null, catalogueId: second.foodId },
          ],
        },
      ],
      () => "id",
    ),
  ).toHaveLength(3);
});
it("rejects cycles and oversized work instead of returning an incomplete list", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  expect(() =>
    groceryIngredients(
      [{ foodId: id, quantity: 1 }],
      [
        {
          id,
          name: "Loop",
          kind: "meal",
          yieldServings: 1,
          ingredients: [ingredient("Loop", 1, "serving", id)],
        },
      ],
      () => "id",
    ),
  ).toThrow(/circular/);
  expect(() =>
    groceryIngredients(
      Array.from({ length: 1001 }, () => ({ foodId: id, quantity: 1 })),
      [],
      () => "id",
    ),
  ).toThrow(/smaller/);
});

it("does not silently omit a meal whose ingredients have not been entered", () => {
  expect(() =>
    groceryIngredients(
      [{ foodId: "empty", quantity: 1 }],
      [
        {
          id: "empty",
          name: "Dinner idea",
          kind: "meal",
          ingredients: [],
          yieldServings: 1,
        },
      ],
      () => "item",
    ),
  ).toThrow("no foods yet");
});
