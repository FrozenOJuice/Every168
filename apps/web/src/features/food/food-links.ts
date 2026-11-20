import type { FoodSelection } from "@168hours/contracts";

export type FoodReference = { type: FoodSelection["type"]; id: string };
export function foodDetailsPath(reference: FoodReference) {
  return `/food/${reference.type === "catalogue" ? "catalogue" : "foods"}/${reference.id}`;
}
export function foodLibraryContext(
  date: string,
  params: { get: (key: string) => string | null },
) {
  const query = new URLSearchParams({ date });
  const search = params.get("search")?.slice(0, 100);
  if (search) query.set("search", search);
  const source = params.get("source");
  if (source === "custom" || source === "catalogue")
    query.set("source", source);
  for (const key of ["favourites", "archived"]) {
    if (params.get(key) === "true") query.set(key, "true");
  }
  return query;
}

export function mealLibraryContext(
  date: string,
  params: { get: (key: string) => string | null },
) {
  const query = foodLibraryContext(date, params);
  query.delete("source");
  if (params.get("hasRecipe") === "true") query.set("hasRecipe", "true");
  return query;
}
