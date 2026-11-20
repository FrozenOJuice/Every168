import { CALENDAR_ACTIVITY_LIMIT } from "@168hours/contracts";
import { count, sql, getTableColumns } from "drizzle-orm";
import { changed } from "../../shared/errors/revision.js";
import { databaseFor } from "../../infrastructure/database/transactions.js";
import type { TransactionContext } from "../../shared/transactions.js";
import {
  and,
  or,
  ne,
  eq,
  desc,
  asc,
  gte,
  lt,
  isNull,
  isNotNull,
  ilike,
} from "drizzle-orm";
import type { Database } from "../../infrastructure/database/client.js";
import type {
  FoodEntryUpdate,
  LibraryQuery,
  FoodHistoryQuery,
} from "@168hours/contracts";
import {
  cursorCondition,
  pageResult,
} from "../../infrastructure/database/pagination.js";
import type { NutritionGoalsInput } from "@168hours/contracts";
import { staleRevision } from "../../shared/errors/revision.js";
import {
  foods,
  foodEntries,
  nutritionGoals,
  mealPlans,
  mealSeries,
} from "./nutrition.table.js";
const { photo: photoColumn, ...foodColumns } = getTableColumns(foods);
const foodSelection = {
  ...foodColumns,
  hasPhoto: sql<boolean>`${photoColumn} is not null`,
};
export function nutritionRepository(db: Database) {
  const foodOwner = (u: string, id: string) =>
    and(eq(foods.userId, u), eq(foods.id, id));
  const entryOwner = (u: string, id: string) =>
    and(eq(foodEntries.userId, u), eq(foodEntries.id, id));
  return {
    async lockMealSchedules(u: string, context: TransactionContext) {
      await databaseFor(db, context).execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${"meal-schedules:" + u},0))`,
      );
    },
    async getMealSeries(u: string, id: string, context?: TransactionContext) {
      return (
        await databaseFor(db, context)
          .select()
          .from(mealSeries)
          .where(and(eq(mealSeries.userId, u), eq(mealSeries.id, id)))
      )[0];
    },
    async createMealSeries(
      u: string,
      v: Omit<typeof mealSeries.$inferInsert, "userId">,
      context: TransactionContext,
    ) {
      return (
        await databaseFor(db, context)
          .insert(mealSeries)
          .values({ ...v, userId: u })
          .returning()
      )[0]!;
    },
    async updateMealSeries(
      u: string,
      id: string,
      v: Partial<
        Pick<
          typeof mealSeries.$inferInsert,
          "rule" | "quantity" | "excludedDates"
        >
      >,
      context: TransactionContext,
    ) {
      return (
        await databaseFor(db, context)
          .update(mealSeries)
          .set({
            ...v,
            version: sql`${mealSeries.version}+1`,
            updatedAt: new Date(),
          })
          .where(and(eq(mealSeries.userId, u), eq(mealSeries.id, id)))
          .returning()
      )[0]!;
    },
    seriesMealPlans(u: string, id: string, context: TransactionContext) {
      return databaseFor(db, context)
        .select()
        .from(mealPlans)
        .where(and(eq(mealPlans.userId, u), eq(mealPlans.seriesId, id)))
        .orderBy(asc(mealPlans.occurrenceDate));
    },
    async getMealPlan(u: string, id: string, context?: TransactionContext) {
      const q = databaseFor(db, context)
        .select()
        .from(mealPlans)
        .where(and(eq(mealPlans.userId, u), eq(mealPlans.id, id)));
      return (await (context ? q.for("update") : q))[0];
    },
    mealPlansInRange: (
      u: string,
      start: string,
      end: string,
      limit?: number,
    ) => {
      const query = db
        .select()
        .from(mealPlans)
        .where(
          and(
            eq(mealPlans.userId, u),
            gte(mealPlans.scheduledAt, new Date(start)),
            lt(mealPlans.scheduledAt, new Date(end)),
          ),
        )
        .orderBy(asc(mealPlans.scheduledAt), asc(mealPlans.id));
      return limit === undefined ? query : query.limit(limit);
    },
    mealPlanNutritionInRange: (u: string, start: string, end: string) =>
      db
        .select({
          plan: mealPlans,
          archivedAt: foods.archivedAt,
          caloriesSnapshot: foods.calories,
          additionalNutrientsSnapshot: foods.additionalNutrients,
          proteinGSnapshot: foods.proteinG,
          carbsGSnapshot: foods.carbsG,
          fatGSnapshot: foods.fatG,
          fiberGSnapshot: foods.fiberG,
        })
        .from(mealPlans)
        .innerJoin(
          foods,
          and(
            eq(foods.id, mealPlans.foodId),
            eq(foods.userId, mealPlans.userId),
          ),
        )
        .where(
          and(
            eq(mealPlans.userId, u),
            gte(mealPlans.scheduledAt, new Date(start)),
            lt(mealPlans.scheduledAt, new Date(end)),
          ),
        )
        .orderBy(asc(mealPlans.scheduledAt), asc(mealPlans.id)),
    async createMealPlan(
      u: string,
      v: Omit<typeof mealPlans.$inferInsert, "userId">,
      context?: TransactionContext,
    ) {
      return (
        await databaseFor(db, context)
          .insert(mealPlans)
          .values({ ...v, userId: u })
          .returning()
      )[0]!;
    },
    async updateMealPlan(
      u: string,
      id: string,
      v: Partial<
        Pick<
          typeof mealPlans.$inferInsert,
          | "scheduledAt"
          | "quantity"
          | "seriesId"
          | "occurrenceDate"
          | "isException"
        >
      >,
      version: number,
      context?: TransactionContext,
    ) {
      const row = (
        await databaseFor(db, context)
          .update(mealPlans)
          .set({
            ...v,
            version: sql`${mealPlans.version}+1`,
            updatedAt: new Date(),
          })
          .where(
            and(
              eq(mealPlans.userId, u),
              eq(mealPlans.id, id),
              eq(mealPlans.version, version),
            ),
          )
          .returning()
      )[0];
      return changed(row, () => this.getMealPlan(u, id, context));
    },
    async deleteMealPlan(
      u: string,
      id: string,
      version: number,
      context?: TransactionContext,
    ) {
      const row = (
        await databaseFor(db, context)
          .delete(mealPlans)
          .where(
            and(
              eq(mealPlans.userId, u),
              eq(mealPlans.id, id),
              eq(mealPlans.version, version),
            ),
          )
          .returning()
      )[0];
      return changed(row, () => this.getMealPlan(u, id, context));
    },
    async getGoals(u: string, context?: TransactionContext) {
      return (
        (
          await databaseFor(db, context)
            .select()
            .from(nutritionGoals)
            .where(eq(nutritionGoals.userId, u))
        )[0] ?? {
          version: 1,
          calories: null,
          proteinG: null,
          carbsG: null,
          fatG: null,
          fiberG: null,
        }
      );
    },
    async saveGoals(
      u: string,
      values: NutritionGoalsInput,
      version: number,
      context?: TransactionContext,
    ) {
      const scope = databaseFor(db, context);
      const row =
        version === 1
          ? (
              await scope
                .insert(nutritionGoals)
                .values({ ...values, userId: u, version: 2 })
                .onConflictDoNothing()
                .returning()
            )[0]
          : (
              await scope
                .update(nutritionGoals)
                .set({ ...values, version: sql`${nutritionGoals.version}+1` })
                .where(
                  and(
                    eq(nutritionGoals.userId, u),
                    eq(nutritionGoals.version, version),
                  ),
                )
                .returning()
            )[0];
      if (!row) throw staleRevision();
      return row;
    },
    activityRange: (u: string, start: string, end: string) =>
      db
        .select()
        .from(foodEntries)
        .where(
          and(
            eq(foodEntries.userId, u),
            gte(foodEntries.consumedAt, new Date(start)),
            lt(foodEntries.consumedAt, new Date(end)),
          ),
        )
        .orderBy(asc(foodEntries.consumedAt), asc(foodEntries.id))
        .limit(CALENDAR_ACTIVITY_LIMIT + 1),
    async platformUsage() {
      const foodEntriesCount = (
        await db.select({ total: count() }).from(foodEntries)
      )[0]!.total;
      return { foodEntries: foodEntriesCount };
    },
    async listFoods(u: string, q: LibraryQuery) {
      const rows = await db
        .select(foodSelection)
        .from(foods)
        .where(
          and(
            eq(foods.userId, u),
            q.kind ? eq(foods.kind, q.kind) : undefined,
            q.excludeId ? ne(foods.id, q.excludeId) : undefined,
            q.hasRecipe === "true"
              ? isNotNull(foods.recipe)
              : q.hasRecipe === "false"
                ? isNull(foods.recipe)
                : undefined,
            q.collection === "preparations"
              ? eq(foods.kind, "meal")
              : undefined,
            q.favourite
              ? eq(foods.favourite, q.favourite === "true")
              : undefined,
            q.archived === "true"
              ? isNotNull(foods.archivedAt)
              : isNull(foods.archivedAt),
            q.search
              ? or(
                  ...[foods.name, foods.brand, foods.restaurant].map((column) =>
                    ilike(
                      column,
                      "%" + q.search.replace(/[\\%_]/g, "\\$&") + "%",
                    ),
                  ),
                )
              : undefined,
            cursorCondition(q, foods.createdAt, foods.id),
          ),
        )
        .orderBy(desc(foods.createdAt), desc(foods.id))
        .limit(q.limit + 1);
      return pageResult(rows, q.limit);
    },
    async getPhoto(u: string, id: string) {
      return (
        (
          await db
            .select({ photo: foods.photo })
            .from(foods)
            .where(foodOwner(u, id))
        )[0]?.photo ?? undefined
      );
    },
    async getFood(u: string, id: string, context?: TransactionContext) {
      const query = databaseFor(db, context)
        .select(foodSelection)
        .from(foods)
        .where(foodOwner(u, id));
      return (await (context ? query.for("share") : query))[0];
    },
    async createFood(
      u: string,
      v: Omit<typeof foods.$inferInsert, "userId">,
      context?: TransactionContext,
    ) {
      return (
        await databaseFor(db, context)
          .insert(foods)
          .values({ ...v, userId: u })
          .returning(foodSelection)
      )[0]!;
    },
    async updateFood(
      u: string,
      id: string,
      v: Partial<Omit<typeof foods.$inferInsert, "userId">>,
      version: number,
      context?: TransactionContext,
    ) {
      const row = (
        await databaseFor(db, context)
          .update(foods)
          .set({ ...v, updatedAt: new Date() })
          .where(and(foodOwner(u, id), eq(foods.version, version)))
          .returning(foodSelection)
      )[0];
      return changed(row, () => this.getFood(u, id, context));
    },
    async getEntry(u: string, id: string, context?: TransactionContext) {
      return (
        await databaseFor(db, context)
          .select()
          .from(foodEntries)
          .where(entryOwner(u, id))
      )[0];
    },
    async listEntries(
      u: string,
      q: FoodHistoryQuery,
      range?: { startsAt: string; endsAt: string },
    ) {
      const rows = await db
        .select()
        .from(foodEntries)
        .where(
          and(
            eq(foodEntries.userId, u),
            q.search
              ? ilike(
                  foodEntries.nameSnapshot,
                  "%" + q.search.replace(/[\\%_]/g, "\\$&") + "%",
                )
              : undefined,
            range
              ? gte(foodEntries.consumedAt, new Date(range.startsAt))
              : undefined,
            range
              ? lt(foodEntries.consumedAt, new Date(range.endsAt))
              : undefined,
            cursorCondition(q, foodEntries.createdAt, foodEntries.id),
          ),
        )
        .orderBy(desc(foodEntries.createdAt), desc(foodEntries.id))
        .limit(q.limit + 1);
      return pageResult(rows, q.limit);
    },
    async createEntry(
      u: string,
      v: Omit<typeof foodEntries.$inferInsert, "userId">,
      context?: TransactionContext,
    ) {
      return (
        await databaseFor(db, context)
          .insert(foodEntries)
          .values({ ...v, userId: u })
          .returning()
      )[0]!;
    },
    async updateEntry(
      u: string,
      id: string,
      v: FoodEntryUpdate,
      version: number,
      context?: TransactionContext,
    ) {
      const row = (
        await databaseFor(db, context)
          .update(foodEntries)
          .set({
            ...v,
            consumedAt: new Date(v.consumedAt),
            updatedAt: new Date(),
          })
          .where(and(entryOwner(u, id), eq(foodEntries.version, version)))
          .returning()
      )[0];
      return changed(row, () => this.getEntry(u, id, context));
    },
    async deleteEntry(
      u: string,
      id: string,
      version: number,
      context?: TransactionContext,
    ) {
      const row = (
        await databaseFor(db, context)
          .delete(foodEntries)
          .where(and(entryOwner(u, id), eq(foodEntries.version, version)))
          .returning()
      )[0];
      return changed(row, () => this.getEntry(u, id, context));
    },
    entriesInRange: (u: string, start: string, end: string) =>
      db
        .select()
        .from(foodEntries)
        .where(
          and(
            eq(foodEntries.userId, u),
            gte(foodEntries.consumedAt, new Date(start)),
            lt(foodEntries.consumedAt, new Date(end)),
          ),
        )
        .orderBy(asc(foodEntries.consumedAt), asc(foodEntries.id)),
  };
}
