import type { GroceryItem, IngredientSnapshot } from "@168hours/contracts";
import { AppError } from "../../shared/errors/app-error.js";
type Definition = {
  id: string;
  name: string;
  kind: "food" | "meal";
  ingredients: IngredientSnapshot[];
  yieldServings: number;
};
export function groceryIngredients(
  plans: { foodId: string; quantity: number }[],
  foods: Definition[],
  newId: () => string,
): GroceryItem[] {
  if (plans.length > 1000 || foods.length > 1000)
    throw new AppError(
      422,
      "GROCERY_LIMIT",
      "Choose a smaller meal-planning range.",
    );
  const definitions = new Map(foods.map((f) => [f.id, f])),
    items = new Map<string, GroceryItem>();
  let visits = 0;
  function meal(id: string, portions: number, path: string[]) {
    if (path.includes(id) || path.length >= 10)
      throw new AppError(
        422,
        "GROCERY_RECIPE",
        "A saved meal contains circular or overly nested ingredients. Review its ingredients first.",
      );
    const definition = definitions.get(id);
    if (!definition || definition.kind !== "meal")
      throw new AppError(
        422,
        "GROCERY_RECIPE",
        "A scheduled meal is unavailable. Review the meal before generating groceries.",
      );
    if (!definition.ingredients.length)
      throw new AppError(
        422,
        "GROCERY_RECIPE",
        "A scheduled meal has no foods yet. Add its foods before generating groceries, or create a manual list.",
      );
    for (const ingredient of definition.ingredients) {
      if (++visits > 10000)
        throw new AppError(
          422,
          "GROCERY_LIMIT",
          "Choose a smaller meal-planning range.",
        );
      const amount =
        (ingredient.quantity * portions) / definition.yieldServings;
      if (
        ingredient.foodId &&
        definitions.get(ingredient.foodId)?.kind === "meal"
      ) {
        meal(ingredient.foodId, amount, [...path, id]);
        continue;
      }
      const quantity = amount * ingredient.servingAmount;
      const name = [ingredient.name, ingredient.brand ?? ingredient.restaurant]
        .filter(Boolean)
        .join(" · ");
      const key = JSON.stringify([
        ingredient.catalogueId ? "catalogue" : "owned",
        ingredient.catalogueId ?? ingredient.foodId,
        name,
        ingredient.servingUnit,
      ]);
      const previous = items.get(key);
      const total = (previous?.quantity ?? 0) + quantity;
      if (!Number.isFinite(total) || total <= 0 || total > 1e12)
        throw new AppError(
          422,
          "GROCERY_AMOUNT",
          "An ingredient quantity is too large. Review the scheduled portions.",
        );
      items.set(key, {
        id: previous?.id ?? newId(),
        name: name.slice(0, 160),
        quantity: Number(total.toPrecision(12)),
        unit: ingredient.servingUnit,
        checked: false,
      });
      if (items.size > 200)
        throw new AppError(
          422,
          "GROCERY_LIMIT",
          "A list supports up to 200 items. Choose a smaller range.",
        );
    }
  }
  for (const plan of plans) meal(plan.foodId, plan.quantity, []);
  return [...items.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.unit.localeCompare(b.unit),
  );
}
