import type { AdditionalNutrients } from "@168hours/domain-utils";
import {
  pgTable,
  date,
  integer,
  boolean,
  jsonb,
  text,
  uuid,
  doublePrecision,
  index,
  unique,
  foreignKey,
  check,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";
import {
  ownedColumns,
  instant,
} from "../../infrastructure/database/columns.js";
import { catalogueFoods } from "./catalogue.table.js";
import { user } from "../identity/identity.table.js";
import type {
  MealRepeatRule,
  IngredientSnapshot,
  FoodSource,
} from "@168hours/contracts";
export const foods = pgTable(
  "foods",
  {
    ...ownedColumns(),
    name: text("name").notNull(),
    brand: text("brand"),
    restaurant: text("restaurant"),
    source: jsonb("source").$type<FoodSource>(),
    servingAmount: doublePrecision("serving_amount").notNull(),
    servingUnit: text("serving_unit", {
      enum: ["g", "ml", "item", "serving"],
    }).notNull(),
    calories: doublePrecision("calories"),
    additionalNutrients: jsonb("additional_nutrients")
      .$type<AdditionalNutrients>()
      .notNull()
      .default({}),
    favourite: boolean("favourite").notNull().default(false),
    kind: text("kind", { enum: ["food", "meal"] })
      .notNull()
      .default("food"),
    ingredients: jsonb("ingredients")
      .$type<IngredientSnapshot[]>()
      .notNull()
      .default([]),
    yieldServings: doublePrecision("yield_servings").notNull().default(1),
    notes: text("instructions"),
    photo: text("photo"),
    recipe: jsonb("recipe").$type<{
      instructions: string | null;
      steps?: string[];
      stepIngredients?: string[][];
      yieldServings: number;
    }>(),
    proteinG: doublePrecision("protein_g"),
    carbsG: doublePrecision("carbs_g"),
    fatG: doublePrecision("fat_g"),
    fiberG: doublePrecision("fiber_g"),
    archivedAt: instant("archived_at"),
  },
  (t) => [
    check(
      "food_additional_nutrients_valid",
      sql`nutrition_values_valid(${t.additionalNutrients})`,
    ),
    check(
      "food_brand_bounds",
      sql`${t.brand} is null or char_length(btrim(${t.brand})) between 1 and 120`,
    ),
    check(
      "food_restaurant_bounds",
      sql`${t.restaurant} is null or char_length(btrim(${t.restaurant})) between 1 and 120`,
    ),
    check(
      "food_photo_bounds",
      sql`${t.photo} is null or (${t.kind}='meal' and octet_length(${t.photo})<=160000)`,
    ),
    check(
      "food_preparation_bounds",
      sql`${t.kind} in ('food','meal') and ${t.yieldServings} between 1 and 1000 and char_length(${t.notes})<=4000 and jsonb_typeof(${t.ingredients})='array' and jsonb_array_length(${t.ingredients})<=50 and ((${t.kind}='food' and jsonb_array_length(${t.ingredients})=0 and ${t.recipe} is null and ${t.yieldServings}=1) or (${t.kind}='meal' and ${t.servingAmount}=1 and ${t.servingUnit}='serving' and ((${t.recipe} is null and ${t.yieldServings}=1) or (${t.recipe} is not null and jsonb_typeof(${t.recipe})='object' and ${t.recipe} ? 'yieldServings' and jsonb_typeof(${t.recipe}->'yieldServings')='number' and (${t.recipe}->>'yieldServings')::numeric=${t.yieldServings} and ${t.recipe} ? 'instructions' and (${t.recipe}->'instructions'='null'::jsonb or (jsonb_typeof(${t.recipe}->'instructions')='string' and char_length(${t.recipe}->>'instructions')<=4000))))))`,
    ),
    check(
      "foods_revision",
      sql`${t.version}>0 and isfinite(${t.createdAt}) and isfinite(${t.updatedAt})`,
    ),
    check(
      "food_bounds",
      sql`char_length(btrim(${t.name})) between 1 and 160 and ${t.servingUnit} in ('g','ml','item','serving') and ${t.servingAmount}<=100000 and ${t.calories}<=100000 and ${t.proteinG}<=100000 and ${t.carbsG}<=100000 and ${t.fatG}<=100000 and ${t.fiberG}<=100000`,
    ),
    unique("food_owner_id").on(t.userId, t.id),
    index("food_user_created_idx").on(t.userId, t.createdAt, t.id),
    check("food_positive_serving", sql`${t.servingAmount}>0`),
    check(
      "food_nonnegative_nutrients",
      sql`${t.calories}>=0 and ${t.proteinG}>=0 and ${t.carbsG}>=0 and ${t.fatG}>=0 and ${t.fiberG}>=0`,
    ),
  ],
);
export const foodEntries = pgTable(
  "food_entries",
  {
    ...ownedColumns(),
    foodId: uuid("food_id"),
    catalogueId: uuid("catalogue_id").references(() => catalogueFoods.id),
    consumedAt: instant("consumed_at").notNull(),
    quantity: doublePrecision("quantity").notNull(),
    mealType: text("meal_type", {
      enum: ["breakfast", "lunch", "dinner", "snack", "other"],
    }).notNull(),
    nameSnapshot: text("name_snapshot").notNull(),
    brandSnapshot: text("brand_snapshot"),
    restaurantSnapshot: text("restaurant_snapshot"),
    sourceSnapshot: jsonb("source_snapshot").$type<FoodSource>(),
    servingAmountSnapshot: doublePrecision("serving_amount_snapshot").notNull(),
    servingUnitSnapshot: text("serving_unit_snapshot").notNull(),
    caloriesSnapshot: doublePrecision("calories_snapshot"),
    additionalNutrientsSnapshot: jsonb("additional_nutrients_snapshot")
      .$type<AdditionalNutrients>()
      .notNull()
      .default({}),
    kindSnapshot: text("kind_snapshot", { enum: ["food", "meal", "recipe"] })
      .notNull()
      .default("food"),
    ingredientsSnapshot: jsonb("ingredients_snapshot")
      .$type<IngredientSnapshot[]>()
      .notNull()
      .default([]),
    yieldServingsSnapshot: doublePrecision("yield_servings_snapshot")
      .notNull()
      .default(1),
    proteinGSnapshot: doublePrecision("protein_g_snapshot"),
    carbsGSnapshot: doublePrecision("carbs_g_snapshot"),
    fatGSnapshot: doublePrecision("fat_g_snapshot"),
    fiberGSnapshot: doublePrecision("fiber_g_snapshot"),
  },
  (t) => [
    check(
      "food_entry_additional_nutrients_valid",
      sql`nutrition_values_valid(${t.additionalNutrientsSnapshot})`,
    ),
    check(
      "food_reference_exclusive",
      sql`${t.foodId} is null or ${t.catalogueId} is null`,
    ),
    check(
      "food_entry_preparation_bounds",
      sql`${t.kindSnapshot} in ('food','meal','recipe') and ${t.yieldServingsSnapshot} between 1 and 1000 and jsonb_typeof(${t.ingredientsSnapshot})='array' and jsonb_array_length(${t.ingredientsSnapshot})<=50`,
    ),
    check(
      "foodEntries_revision",
      sql`${t.version}>0 and isfinite(${t.createdAt}) and isfinite(${t.updatedAt})`,
    ),
    check(
      "food_entry_bounds",
      sql`${t.quantity}<=1000 and isfinite(${t.consumedAt}) and ${t.mealType} in ('breakfast','lunch','dinner','snack','other')`,
    ),
    check(
      "food_snapshot_bounds",
      sql`char_length(btrim(${t.nameSnapshot})) between 1 and 160 and ${t.servingUnitSnapshot} in ('g','ml','item','serving') and ${t.servingAmountSnapshot}>0 and ${t.servingAmountSnapshot}<=100000 and ${t.caloriesSnapshot} between 0 and 100000 and ${t.proteinGSnapshot} between 0 and 100000 and ${t.carbsGSnapshot} between 0 and 100000 and ${t.fatGSnapshot} between 0 and 100000 and ${t.fiberGSnapshot} between 0 and 100000`,
    ),
    index("food_entry_user_consumed_idx").on(t.userId, t.consumedAt),
    index("food_entry_user_created_idx").on(t.userId, t.createdAt, t.id),
    foreignKey({
      columns: [t.userId, t.foodId],
      foreignColumns: [foods.userId, foods.id],
    }),
    check("food_entry_positive_quantity", sql`${t.quantity}>0`),
  ],
);

export const nutritionGoals = pgTable(
  "nutrition_goals",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => user.id, { onDelete: "cascade" }),
    version: integer("version").notNull().default(2),
    calories: doublePrecision("calories"),
    proteinG: doublePrecision("protein_g"),
    carbsG: doublePrecision("carbs_g"),
    fatG: doublePrecision("fat_g"),
    fiberG: doublePrecision("fiber_g"),
  },
  (t) => [
    check(
      "nutrition_goals_bounds",
      sql`${t.version}>0 and ${t.calories}>0 and ${t.calories}<=100000 and ${t.proteinG}>0 and ${t.proteinG}<=100000 and ${t.carbsG}>0 and ${t.carbsG}<=100000 and ${t.fatG}>0 and ${t.fatG}<=100000 and ${t.fiberG}>0 and ${t.fiberG}<=100000`,
    ),
  ],
);

export const mealSeries = pgTable(
  "meal_series",
  {
    ...ownedColumns(),
    foodId: uuid("food_id").notNull(),
    quantity: doublePrecision("quantity").notNull(),
    rule: jsonb("rule").$type<MealRepeatRule>().notNull(),
    excludedDates: jsonb("excluded_dates")
      .$type<string[]>()
      .notNull()
      .default([]),
  },
  (t) => [
    unique("meal_series_owner_id").on(t.userId, t.id),
    foreignKey({
      columns: [t.userId, t.foodId],
      foreignColumns: [foods.userId, foods.id],
    }),
    check(
      "meal_series_bounds",
      sql`${t.version}>0 and ${t.quantity}>0 and ${t.quantity}<=1000 and jsonb_typeof(${t.rule})='object' and jsonb_typeof(${t.excludedDates})='array'`,
    ),
  ],
);

export const mealPlans = pgTable(
  "meal_plans",
  {
    ...ownedColumns(),
    seriesId: uuid("series_id"),
    occurrenceDate: date("occurrence_date"),
    isException: boolean("is_exception").notNull().default(false),
    foodId: uuid("food_id").notNull(),
    name: text("name").notNull(),
    scheduledAt: instant("scheduled_at").notNull(),
    quantity: doublePrecision("quantity").notNull(),
  },
  (t) => [
    foreignKey({
      columns: [t.userId, t.foodId],
      foreignColumns: [foods.userId, foods.id],
    }),
    foreignKey({
      columns: [t.userId, t.seriesId],
      foreignColumns: [mealSeries.userId, mealSeries.id],
    }),
    unique("meal_plan_series_date").on(t.seriesId, t.occurrenceDate),
    check(
      "meal_plan_series_reference",
      sql`(${t.seriesId} is null and ${t.occurrenceDate} is null and not ${t.isException}) or (${t.seriesId} is not null and ${t.occurrenceDate} is not null)`,
    ),
    index("meal_plan_owner_date").on(t.userId, t.scheduledAt),
    check(
      "meal_plan_bounds",
      sql`${t.quantity}>0 and ${t.quantity}<=1000 and isfinite(${t.scheduledAt}) and ${t.version}>0 and char_length(btrim(${t.name})) between 1 and 160`,
    ),
  ],
);
