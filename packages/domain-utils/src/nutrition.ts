import {
  preparationAdditionalNutrients,
  type AdditionalNutrients,
} from "./nutrient-definitions";
/** A missing ingredient or nutrient is unknown, never a zero-calorie meal. */
export function preparationNutrients(
  ingredients: {
    quantity: number;
    additionalNutrients?: AdditionalNutrients;
    calories: number | null;
    proteinG: number | null;
    carbsG: number | null;
    fatG: number | null;
    fiberG: number | null;
  }[],
  yieldServings: number,
) {
  const total = (
    key: "calories" | "proteinG" | "carbsG" | "fatG" | "fiberG",
  ) =>
    !ingredients.length ||
    !Number.isFinite(yieldServings) ||
    yieldServings <= 0 ||
    ingredients.some(
      (i) => i[key] === null || !Number.isFinite(i.quantity) || i.quantity <= 0,
    )
      ? null
      : ingredients.reduce((sum, i) => sum + i[key]! * i.quantity, 0) /
        yieldServings;
  const additionalNutrients = preparationAdditionalNutrients(
    ingredients,
    yieldServings,
  );
  return {
    ...(Object.keys(additionalNutrients).length ? { additionalNutrients } : {}),
    calories: total("calories"),
    proteinG: total("proteinG"),
    carbsG: total("carbsG"),
    fatG: total("fatG"),
    fiberG: total("fiberG"),
  };
}
