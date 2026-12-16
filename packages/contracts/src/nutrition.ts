import { additionalNutrientIds } from "@168hours/domain-utils";
import { z } from "zod";
import { seriesInput } from "./calendar";
import {
  recordSchema,
  titleSchema,
  instantSchema,
  idSchema,
  pageQuerySchema,
  dateSchema,
} from "./common";
export const nutrientInput = z
  .number()
  .finite()
  .min(0)
  .max(100000)
  .nullable()
  .default(null);
export const foodSourceSchema = z.object({
  provider: z.string().regex(/^[a-z][a-z0-9-]{0,31}$/),
  release: z.string().trim().min(1).max(40),
  code: z.string().trim().min(1).max(100),
  name: titleSchema,
  modified: z.boolean(),
});
export type FoodSource = z.infer<typeof foodSourceSchema>;
export const catalogueQuery = z
  .object({
    search: z.string().trim().max(100).default(""),
    browse: z.enum(["true", "false"]).optional(),
    favourite: z.enum(["true", "false"]).optional(),
    offset: z.coerce.number().int().min(0).max(10000).default(0),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  })
  .strict();
export type CatalogueQuery = z.infer<typeof catalogueQuery>;
export const additionalNutrientsSchema = z
  .record(
    z
      .string()
      .refine(
        (key) => additionalNutrientIds.has(key),
        "Choose a supported nutrient.",
      ),
    z.number().finite().min(0).max(100000).nullable(),
  )
  .optional();
export const foodInput = z
  .object({
    name: titleSchema,
    brand: z.string().trim().min(1).max(120).nullable().optional(),
    restaurant: z.string().trim().min(1).max(120).nullable().optional(),
    servingAmount: z.number().finite().positive().max(100000),
    servingUnit: z.enum(["g", "ml", "item", "serving"]),
    calories: nutrientInput,
    additionalNutrients: additionalNutrientsSchema,
    favourite: z.boolean().optional(),
    proteinG: nutrientInput,
    carbsG: nutrientInput,
    fatG: nutrientInput,
    fiberG: nutrientInput,
  })
  .strict();
export const foodKind = z.enum(["food", "meal"]);
export const foodQuantity = z.number().finite().positive().max(1000);
export const portionId = z.string().trim().min(1).max(100);
// These distinct wire identifiers are never interchangeable: owned references require owner lookup.
export const ingredientInput = z.union([
  z
    .object({
      foodId: idSchema,
      key: idSchema.optional(),
      catalogueId: z.never().optional(),
      quantity: foodQuantity,
    })
    .strict(),
  z
    .object({
      catalogueId: idSchema,
      key: idSchema.optional(),
      foodId: z.never().optional(),
      quantity: z.number().finite().positive().max(100000),
      portionId: portionId.optional(),
    })
    .strict(),
]);
export const ingredientSnapshotSchema = z.object({
  key: idSchema.optional(),
  ...foodInput.omit({ favourite: true }).shape,
  foodId: idSchema.nullable(),
  catalogueId: idSchema.nullish(),
  source: foodSourceSchema.nullish(),
  quantity: foodQuantity,
});
export type IngredientSnapshot = z.infer<typeof ingredientSnapshotSchema>;
export const mealRecipeSchema = z
  .object({
    instructions: z.string().trim().max(4000).nullable().default(null),
    steps: z.array(z.string().trim().min(1).max(4000)).max(50).optional(),
    stepIngredients: z.array(z.array(idSchema).max(50)).max(50).optional(),
    yieldServings: z.number().finite().min(1).max(1000).default(1),
  })
  .strict()
  .refine((v) => !v.steps || v.steps.join("\n\n").length <= 4000, {
    path: ["instructions"],
    message: "Keep preparation steps within 4,000 characters in total.",
  });
// A bounded JPEG is saved atomically with its meal; omitted keeps the current photo.
export const mealPhotoInput = z
  .string()
  .max(160000)
  .regex(/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/);
export const preparationInput = z
  .object({
    name: titleSchema,
    kind: z.literal("meal"),
    photo: mealPhotoInput.nullable().optional(),
    ingredients: z.array(ingredientInput).max(50),
    notes: z.string().trim().max(4000).nullable().default(null),
    recipe: mealRecipeSchema.nullable().default(null),
    favourite: z.boolean().default(false),
  })
  .strict()
  .superRefine((v, ctx) => {
    const keys = v.ingredients.flatMap((i) => (i.key ? [i.key] : []));
    if (new Set(keys).size !== keys.length)
      ctx.addIssue({
        code: "custom",
        path: ["ingredients"],
        message: "Ingredient identities must be unique.",
      });
    const links = v.recipe?.stepIngredients;
    if (!links) return;
    if (
      links.length !== (v.recipe?.steps?.length ?? 0) ||
      links.some(
        (refs) =>
          new Set(refs).size !== refs.length ||
          refs.some((key) => !keys.includes(key)),
      )
    )
      ctx.addIssue({
        code: "custom",
        path: ["recipe", "instructions"],
        message: "Review the foods linked to your preparation steps.",
      });
  });
export type PreparationInput = z.infer<typeof preparationInput>;
export const foodFavouriteInput = z.object({ favourite: z.boolean() }).strict();
export const foodSchema = recordSchema.extend({
  ...foodInput.shape,
  source: foodSourceSchema.nullish(),
  hasPhoto: z.boolean(),
  archivedAt: instantSchema.nullable(),
  favourite: z.boolean(),
  kind: foodKind,
  ingredients: z.array(ingredientSnapshotSchema),
  yieldServings: z.number(),
  notes: z.string().nullable(),
  recipe: mealRecipeSchema.nullable(),
});
export const libraryQuery = pageQuerySchema.extend({
  collection: z.literal("preparations").optional(),
  kind: foodKind.optional(),
  hasRecipe: z.enum(["true", "false"]).optional(),
  excludeId: idSchema.optional(),
  favourite: z.enum(["true", "false"]).optional(),
  archived: z.enum(["true", "false"]).default("false"),
  search: z.string().trim().max(100).default(""),
});
export const foodHistoryQuery = pageQuerySchema
  .extend({
    date: dateSchema.optional(),
    search: z.string().trim().max(100).default(""),
  })
  .strict();
export const mealType = z.enum([
  "breakfast",
  "lunch",
  "dinner",
  "snack",
  "other",
]);
export const foodEntryUpdate = z
  .object({
    consumedAt: instantSchema,
    quantity: z.number().finite().positive().max(1000),
    mealType: mealType.default("other"),
  })
  .strict();
export const foodEntryInput = z.union([
  foodEntryUpdate
    .extend({
      foodId: idSchema,
      catalogueId: z.never().optional(),
      foodVersion: z.number().int().positive().optional(),
      ingredientQuantities: z.array(foodQuantity).min(1).max(50).optional(),
    })
    .strict()
    .refine((v) => !v.ingredientQuantities || v.foodVersion !== undefined, {
      path: ["foodVersion"],
      message:
        "Review the saved preparation before changing ingredient quantities.",
    }),
  foodEntryUpdate
    .extend({
      catalogueId: idSchema,
      foodId: z.never().optional(),
      quantity: z.number().finite().positive().max(100000),
      portionId: portionId.optional(),
      foodVersion: z.number().int().positive().optional(),
    })
    .strict(),
]);
export const quickFoodInput = foodEntryUpdate
  .extend({ food: foodInput.omit({ favourite: true }) })
  .strict();
export type QuickFoodInput = z.infer<typeof quickFoodInput>;

export const foodEntrySchema = recordSchema.extend({
  ...foodEntryUpdate.shape,
  foodId: idSchema.nullable(),
  catalogueId: idSchema.nullish(),
  sourceSnapshot: foodSourceSchema.nullish(),
  nameSnapshot: z.string(),
  brandSnapshot: z.string().nullable().optional(),
  restaurantSnapshot: z.string().nullable().optional(),
  servingAmountSnapshot: z.number(),
  servingUnitSnapshot: z.string(),
  caloriesSnapshot: z.number().nullable(),
  additionalNutrientsSnapshot: additionalNutrientsSchema,
  // Historical snapshots retain their original recorded kind.
  kindSnapshot: z.enum(["food", "meal", "recipe"]),
  ingredientsSnapshot: z.array(ingredientSnapshotSchema),
  yieldServingsSnapshot: z.number(),
  proteinGSnapshot: z.number().nullable(),
  carbsGSnapshot: z.number().nullable(),
  fatGSnapshot: z.number().nullable(),
  fiberGSnapshot: z.number().nullable(),
});
export const knownTotal = z.object({
  value: z.number().nullable(),
  unknownCount: z.number(),
});
export const nutritionTotalsSchema = z.object({
  additionalNutrients: z
    .record(
      z.string().refine((key) => additionalNutrientIds.has(key)),
      knownTotal,
    )
    .optional(),
  calories: knownTotal,
  proteinG: knownTotal,
  carbsG: knownTotal,
  fatG: knownTotal,
  fiberG: knownTotal,
});
export const foodEntryDetailSchema = foodEntrySchema.extend({
  nutrition: nutritionTotalsSchema,
});
export const mealSummarySchema = z.object({
  mealType,
  count: z.number().int().nonnegative(),
  totals: nutritionTotalsSchema,
});
export const nutritionDailySchema = z.object({
  date: dateSchema,
  count: z.number(),
  totals: nutritionTotalsSchema,
  entries: z.array(foodEntryDetailSchema),
  meals: z.array(mealSummarySchema),
});
export type FoodInput = z.infer<typeof foodInput>;
export type Food = z.infer<typeof foodSchema>;
export type LibraryQuery = z.infer<typeof libraryQuery>;
export type FoodHistoryQuery = z.infer<typeof foodHistoryQuery>;
export type FoodEntryDetail = z.infer<typeof foodEntryDetailSchema>;
export type FoodEntryInput = z.infer<typeof foodEntryInput>;
export type FoodEntryUpdate = z.infer<typeof foodEntryUpdate>;
export type FoodEntry = z.infer<typeof foodEntrySchema>;
export type NutritionDaily = z.infer<typeof nutritionDailySchema>;
export type NutritionTotals = z.infer<typeof nutritionTotalsSchema>;

export const cataloguePortion = z.object({
  id: portionId,
  label: z.string().min(1).max(300),
  grams: z.number().finite().positive().max(100000),
});
export const foodMeasureSchema = z.object({
  id: portionId,
  kind: z.enum(["weight", "volume", "portion"]),
  label: z.string().min(1).max(400),
  grams: z.number().finite().positive(),
  sourcePortionIds: z.array(portionId),
});
export type FoodMeasure = z.infer<typeof foodMeasureSchema>;
export const catalogueFoodSchema = foodInput.omit({ favourite: true }).extend({
  id: idSchema,
  version: z.number().int().positive(),
  provider: foodSourceSchema.shape.provider,
  code: z.string().min(1).max(100),
  release: foodSourceSchema.shape.release,
  nameFr: z.string(),
  updatedAt: z.string(),
  portions: z.array(cataloguePortion),
  measures: z.array(foodMeasureSchema),
  favourite: z.boolean().default(false),
  favouriteVersion: z.number().int().positive().default(1),
});
export const catalogueFavouriteSchema = z.object({
  catalogueId: idSchema,
  favourite: z.boolean(),
  version: z.number().int().positive(),
});
export type CatalogueFavourite = z.infer<typeof catalogueFavouriteSchema>;
export type CatalogueFood = z.infer<typeof catalogueFoodSchema>;
export type FoodSelection =
  { type: "owned"; food: Food } | { type: "catalogue"; food: CatalogueFood };
export const catalogueResultSchema = z.object({
  items: z.array(catalogueFoodSchema),
  nextOffset: z.number().int().nullable(),
  total: z.number().int(),
});
export type CatalogueResult = z.infer<typeof catalogueResultSchema>;
export const nutritionGoalsInput = z
  .object({
    calories: z
      .number()
      .finite()
      .positive()
      .max(100000)
      .nullable()
      .default(null),
    proteinG: z
      .number()
      .finite()
      .positive()
      .max(100000)
      .nullable()
      .default(null),
    carbsG: z.number().finite().positive().max(100000).nullable().default(null),
    fatG: z.number().finite().positive().max(100000).nullable().default(null),
    fiberG: z.number().finite().positive().max(100000).nullable().default(null),
  })
  .strict();
export const nutritionGoalsSchema = nutritionGoalsInput.extend({
  version: z.number().int().positive(),
});
export type NutritionGoalsInput = z.infer<typeof nutritionGoalsInput>;
export type NutritionGoals = z.infer<typeof nutritionGoalsSchema>;

export const mealRepeatRule = z
  .object({
    timezone: seriesInput.shape.timezone,
    startDate: dateSchema,
    untilDate: dateSchema,
    startMinute: seriesInput.shape.startMinute,
    frequency: z.enum(["daily", "weekly"]),
    interval: seriesInput.shape.interval,
    weekdays: seriesInput.shape.weekdays,
  })
  .strict()
  .refine(
    (v) =>
      v.untilDate >= v.startDate &&
      Date.parse(v.untilDate) - Date.parse(v.startDate) < 366 * 86400000,
    {
      path: ["untilDate"],
      message: "Choose an end date within one year of the first day.",
    },
  );
export type MealRepeatRule = z.infer<typeof mealRepeatRule>;
export const mealSeriesSchema = recordSchema.extend({
  foodId: idSchema,
  quantity: foodQuantity,
  rule: mealRepeatRule,
  excludedDates: z.array(dateSchema),
});
export type MealSeries = z.infer<typeof mealSeriesSchema>;
export const mealPlanCopyInput = z
  .object({ scheduledAt: instantSchema, quantity: foodQuantity })
  .strict();
export const mealPlanInput = mealPlanCopyInput
  .extend({ foodId: idSchema, repeat: mealRepeatRule.optional() })
  .strict();
export const mealPlanScope = z
  .object({
    scope: z.enum(["this", "following", "all"]).optional(),
    seriesVersion: z.number().int().positive().optional(),
  })
  .strict()
  .refine(
    (v) => !v.scope || v.scope === "this" || v.seriesVersion !== undefined,
    {
      path: ["seriesVersion"],
      message: "Review the repeating schedule before changing the series.",
    },
  );
export const mealPlanUpdate = mealPlanCopyInput
  .extend({
    ...mealPlanScope.shape,
    repeat: mealRepeatRule.nullable().optional(),
    preserveExceptions: z.boolean().optional(),
  })
  .strict()
  .refine(
    (v) => !v.scope || v.scope === "this" || v.seriesVersion !== undefined,
    {
      path: ["seriesVersion"],
      message: "Review the repeating schedule before changing the series.",
    },
  );
export type MealPlanScope = z.infer<typeof mealPlanScope>;
export const mealPlanSchema = recordSchema.extend({
  ...mealPlanCopyInput.shape,
  foodId: idSchema,
  name: titleSchema,
  seriesId: idSchema.nullable().default(null),
  occurrenceDate: dateSchema.nullable().default(null),
  isException: z.boolean().default(false),
});
export type MealPlan = z.infer<typeof mealPlanSchema>;
export type MealPlanInput = z.infer<typeof mealPlanInput>;
export type MealPlanUpdate = z.infer<typeof mealPlanUpdate>;

export const mealPlanLogInput = foodEntryUpdate
  .extend({
    foodVersion: z.number().int().positive().optional(),
    ingredientQuantities: z.array(foodQuantity).min(1).max(50).optional(),
  })
  .strict()
  .refine((v) => !v.ingredientQuantities || v.foodVersion !== undefined, {
    path: ["foodVersion"],
    message: "Review the saved meal before changing ingredient quantities.",
  });
export type MealPlanLogInput = z.infer<typeof mealPlanLogInput>;

export const plannedMealDetailSchema = mealPlanSchema.extend({
  nutrition: nutritionTotalsSchema,
  archived: z.boolean(),
});
export const mealPlanWeekSchema = z.object({
  weekStart: dateSchema,
  timezone: z.string(),
  totals: nutritionTotalsSchema,
  days: z.array(
    z.object({
      date: dateSchema,
      totals: nutritionTotalsSchema,
      plans: z.array(plannedMealDetailSchema),
    }),
  ),
});
export type MealPlanWeek = z.infer<typeof mealPlanWeekSchema>;
