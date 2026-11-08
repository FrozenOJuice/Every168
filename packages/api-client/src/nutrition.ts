import type {
  MealPlan,
  MealSeries,
  MealPlanScope,
  MealPlanWeek,
  MealPlanLogInput,
  MealPlanInput,
  MealPlanUpdate,
} from "@168hours/contracts";
import type {
  Food,
  CatalogueFood,
  CatalogueFavourite,
  CatalogueQuery,
  CatalogueResult,
  NutritionGoals,
  NutritionGoalsInput,
  PreparationInput,
  QuickFoodInput,
  FoodInput,
  FoodEntry,
  FoodEntryInput,
  FoodEntryUpdate,
  NutritionDaily,
  LibraryQuery,
  Page,
  FoodEntryDetail,
  FoodHistoryQuery,
} from "@168hours/contracts";
import { writeHeaders, body, query, type Http } from "./http";
export function nutritionClient(http: Http) {
  return {
    searchFoodCatalogue: (q: Partial<CatalogueQuery> = {}) =>
      http<CatalogueResult>("/api/v1/food-catalogue" + query(q)),
    getCatalogueFood: (id: string) =>
      http<CatalogueFood>(`/api/v1/food-catalogue/${id}`),
    favouriteCatalogueFood: (
      id: string,
      favourite: boolean,
      version: number,
      key?: string,
    ) =>
      http<CatalogueFavourite>(`/api/v1/food-catalogue/${id}/favourite`, {
        method: "POST",
        headers: writeHeaders(key, version),
        body: body({ favourite }),
      }),
    getNutritionGoals: () => http<NutritionGoals>("/api/v1/nutrition-goals"),
    saveNutritionGoals: (
      v: NutritionGoalsInput,
      version: number,
      key?: string,
    ) =>
      http<NutritionGoals>("/api/v1/nutrition-goals", {
        method: "PUT",
        headers: writeHeaders(key, version),
        body: body(v),
      }),
    getFoodEntry: (id: string) => http<FoodEntry>("/api/v1/food-entries/" + id),
    getFood: (id: string) => http<Food>("/api/v1/foods/" + id),
    savePreparation: (
      v: PreparationInput,
      id?: string,
      version?: number,
      key?: string,
    ) =>
      http<Food>("/api/v1/food-preparations" + (id ? "/" + id : ""), {
        method: id ? "PUT" : "POST",
        headers: writeHeaders(key, version),
        body: body(v),
      }),
    favouriteFood: (
      id: string,
      favourite: boolean,
      version: number,
      key?: string,
    ) =>
      http<Food>(`/api/v1/foods/${id}/favourite`, {
        method: "POST",
        headers: writeHeaders(key, version),
        body: body({ favourite }),
      }),
    quickLogFood: (v: QuickFoodInput, key?: string) =>
      http<FoodEntry>("/api/v1/food-entries/quick", {
        method: "POST",
        headers: writeHeaders(key),
        body: body(v),
      }),
    getFoodHistory: (q: Partial<FoodHistoryQuery> = {}) =>
      http<Page<FoodEntryDetail>>("/api/v1/food-entries" + query(q)),
    restoreFood: (id: string, version: number, key?: string) =>
      http<Food>("/api/v1/foods/" + id + "/restore", {
        method: "POST",
        headers: writeHeaders(key, version),
        body: "{}",
      }),
    getFoods: (q: Partial<LibraryQuery> = {}) =>
      http<Page<Food>>("/api/v1/foods" + query(q)),
    createFood: (v: FoodInput, key?: string) =>
      http<Food>("/api/v1/foods", {
        method: "POST",
        headers: writeHeaders(key),
        body: body(v),
      }),
    updateFood: (id: string, v: FoodInput, version: number, key?: string) =>
      http<Food>("/api/v1/foods/" + id, {
        method: "PUT",
        headers: writeHeaders(key, version),
        body: body(v),
      }),
    archiveFood: (id: string, version: number, key?: string) =>
      http<Food>("/api/v1/foods/" + id + "/archive", {
        method: "POST",
        headers: writeHeaders(key, version),
        body: "{}",
      }),
    logFood: (v: FoodEntryInput, key?: string) =>
      http<FoodEntry>("/api/v1/food-entries", {
        method: "POST",
        headers: writeHeaders(key),
        body: body(v),
      }),
    updateFoodEntry: (
      id: string,
      v: FoodEntryUpdate,
      version: number,
      key?: string,
    ) =>
      http<FoodEntry>("/api/v1/food-entries/" + id, {
        method: "PUT",
        headers: writeHeaders(key, version),
        body: body(v),
      }),
    repeatFoodEntry: (id: string, v: FoodEntryUpdate, key?: string) =>
      http<FoodEntry>("/api/v1/food-entries/" + id + "/repeat", {
        method: "POST",
        headers: writeHeaders(key),
        body: body(v),
      }),
    deleteFoodEntry: (id: string, version: number, key?: string) =>
      http<{ ok: true }>("/api/v1/food-entries/" + id, {
        method: "DELETE",
        headers: writeHeaders(key, version),
      }),
    getMealSeries: (id: string) =>
      http<MealSeries>("/api/v1/meal-series/" + id),
    getMealPlanWeek: (date: string) =>
      http<MealPlanWeek>("/api/v1/meal-plans/week" + query({ date })),
    copyMealPlan: (
      id: string,
      v: MealPlanUpdate,
      version: number,
      key?: string,
    ) =>
      http<MealPlan>("/api/v1/meal-plans/" + id + "/copy", {
        method: "POST",
        headers: writeHeaders(key, version),
        body: body(v),
      }),
    getMealPlans: (date: string) =>
      http<MealPlan[]>("/api/v1/meal-plans" + query({ date })),
    scheduleMeal: (v: MealPlanInput, key?: string) =>
      http<MealPlan>("/api/v1/meal-plans", {
        method: "POST",
        headers: writeHeaders(key),
        body: body(v),
      }),
    rescheduleMeal: (
      id: string,
      v: MealPlanUpdate,
      version: number,
      key?: string,
    ) =>
      http<MealPlan>("/api/v1/meal-plans/" + id, {
        method: "PUT",
        headers: writeHeaders(key, version),
        body: body(v),
      }),
    removeMealPlan: (
      id: string,
      version: number,
      key?: string,
      scope?: MealPlanScope,
    ) =>
      http<{ ok: true }>("/api/v1/meal-plans/" + id, {
        method: "DELETE",
        headers: writeHeaders(key, version),
        body: scope ? body(scope) : undefined,
      }),
    logMealPlan: (
      id: string,
      v: MealPlanLogInput,
      version: number,
      key?: string,
    ) =>
      http<FoodEntry>("/api/v1/meal-plans/" + id + "/log", {
        method: "POST",
        headers: writeHeaders(key, version),
        body: body(v),
      }),
    getNutritionDaily: (date: string) =>
      http<NutritionDaily>("/api/v1/nutrition/daily" + query({ date })),
  };
}
