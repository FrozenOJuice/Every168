import {
  foodMeasureGrams,
  type AdditionalNutrients,
} from "@168hours/domain-utils";
import { AppError } from "../../shared/errors/app-error.js";
import type { NutritionTotals } from "@168hours/contracts";
import { mealType } from "@168hours/contracts";
type Snapshot = {
  quantity: number;
  additionalNutrientsSnapshot?: AdditionalNutrients;
  caloriesSnapshot: number | null;
  proteinGSnapshot: number | null;
  carbsGSnapshot: number | null;
  fatGSnapshot: number | null;
  fiberGSnapshot: number | null;
};
export function nutritionTotals(entries: Snapshot[]): NutritionTotals {
  function total(
    key: Exclude<keyof Snapshot, "quantity" | "additionalNutrientsSnapshot">,
  ) {
    const known = entries.filter((e) => e[key] !== null);
    return {
      value: known.length
        ? known.reduce((n, e) => n + e[key]! * e.quantity, 0)
        : null,
      unknownCount: entries.length - known.length,
    };
  }
  const additional = [
    ...new Set(
      entries.flatMap((e) => Object.keys(e.additionalNutrientsSnapshot ?? {})),
    ),
  ];
  const additionalNutrients = Object.fromEntries(
    additional.map((key) => {
      const known = entries.filter(
        (e) =>
          e.additionalNutrientsSnapshot?.[key as keyof AdditionalNutrients] !=
          null,
      );
      return [
        key,
        {
          value: known.length
            ? known.reduce(
                (sum, e) =>
                  sum +
                  e.additionalNutrientsSnapshot![
                    key as keyof AdditionalNutrients
                  ]! *
                    e.quantity,
                0,
              )
            : null,
          unknownCount: entries.length - known.length,
        },
      ];
    }),
  );
  return {
    ...(additional.length ? { additionalNutrients } : {}),
    calories: total("caloriesSnapshot"),
    proteinG: total("proteinGSnapshot"),
    carbsG: total("carbsGSnapshot"),
    fatG: total("fatGSnapshot"),
    fiberG: total("fiberGSnapshot"),
  };
}
export function entryDetail<T extends Snapshot>(entry: T) {
  return { ...entry, nutrition: nutritionTotals([entry]) };
}
export function mealSummaries(entries: (Snapshot & { mealType: string })[]) {
  return mealType.options.map((meal) => {
    const items = entries.filter((entry) => entry.mealType === meal);
    return {
      mealType: meal,
      count: items.length,
      totals: nutritionTotals(items),
    };
  });
}

export { preparationNutrients } from "@168hours/domain-utils";

/** Convert only documented gram weights; the result is a multiplier of the captured basis. */
export function catalogueQuantity(
  amount: number,
  portionId: string | undefined,
  food: Pick<
    import("@168hours/contracts").CatalogueFood,
    "servingAmount" | "servingUnit" | "portions"
  >,
) {
  let result = amount;
  if (portionId) {
    if (food.servingUnit !== "g")
      throw new AppError(
        422,
        "BUSINESS_RULE",
        "This food does not support gram portions.",
      );
    const grams = foodMeasureGrams(food.portions, portionId);
    if (grams === undefined)
      throw new AppError(
        422,
        "BUSINESS_RULE",
        "Choose an available food measure.",
      );
    result = (amount * grams) / food.servingAmount;
  }
  if (!Number.isFinite(result) || result <= 0 || result > 1000)
    throw new AppError(
      422,
      "BUSINESS_RULE",
      "Choose an amount up to 1,000 reference servings.",
    );
  return result;
}
