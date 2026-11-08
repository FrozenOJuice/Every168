import type { CatalogueFood, Food, FoodEntry } from "@168hours/contracts";

const keys = ["calories", "proteinG", "carbsG", "fatG", "fiberG"] as const;
type Nutrient = (typeof keys)[number];
type Nutrition = Record<Nutrient, number | null>;

/** A display estimate only: the API captures and validates the authoritative snapshot. */
export function logNutritionPreview({
  quantity,
  portionId,
  ingredientQuantities,
  food,
  catalogue,
  entry,
  quickFood,
}: {
  quantity?: number;
  portionId?: string;
  ingredientQuantities?: (number | undefined)[];
  food?: Food;
  catalogue?: CatalogueFood;
  entry?: FoodEntry;
  quickFood?: Partial<Nutrition>;
}): Nutrition | null {
  if (!Number.isFinite(quantity) || quantity! <= 0) return null;
  let multiplier = quantity!;
  if (entry?.catalogueId) multiplier /= entry.servingAmountSnapshot;
  else if (catalogue) {
    const grams =
      portionId === "g"
        ? 1
        : catalogue.portions.find((p) => p.id === portionId)?.grams;
    if (grams === undefined) return null;
    multiplier = (multiplier * grams) / catalogue.servingAmount;
  }
  if (multiplier > 1000) return null;
  const result = {} as Nutrition;
  for (const key of keys) {
    let value: number | null | undefined;
    if (entry) value = entry[`${key}Snapshot`];
    else if (food?.ingredients.length) {
      const quantities =
        ingredientQuantities ?? food.ingredients.map((i) => i.quantity);
      if (
        quantities.length !== food.ingredients.length ||
        quantities.some((q) => !Number.isFinite(q) || q! <= 0 || q! > 1000)
      )
        return null;
      value = food.ingredients.some((i) => i[key] === null)
        ? null
        : food.ingredients.reduce(
            (sum, i, index) => sum + i[key]! * quantities[index]!,
            0,
          ) / food.yieldServings;
    } else value = (catalogue ?? food ?? quickFood)?.[key];
    result[key] =
      value == null || !Number.isFinite(value) || value < 0
        ? null
        : value * multiplier;
  }
  return result;
}
