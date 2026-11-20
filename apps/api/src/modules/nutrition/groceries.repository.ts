import { and, eq, desc, sql, ilike } from "drizzle-orm";
import type {
  GroceryListInput,
  GroceryListQuery,
  IngredientSnapshot,
} from "@168hours/contracts";
import type { Database } from "../../infrastructure/database/client.js";
import { databaseFor } from "../../infrastructure/database/transactions.js";
import {
  cursorCondition,
  pageResult,
} from "../../infrastructure/database/pagination.js";
import type { TransactionContext } from "../../shared/transactions.js";
import { changed } from "../../shared/errors/revision.js";
import { groceryLists } from "./groceries.table.js";
export function groceriesRepository(db: Database) {
  const own = (u: string, id: string) =>
    and(eq(groceryLists.userId, u), eq(groceryLists.id, id));
  return {
    async plannedSources(
      u: string,
      start: string,
      end: string,
      tx: TransactionContext,
    ) {
      // One MVCC statement captures the schedules and all reachable owned ingredient definitions.
      return (
        await databaseFor(db, tx).execute<{
          plans: { foodId: string; quantity: number }[];
          foods: {
            id: string;
            name: string;
            kind: "food" | "meal";
            ingredients: IngredientSnapshot[];
            yieldServings: number;
          }[];
        }>(sql`with recursive selected_plans as (
        select food_id,quantity from meal_plans where user_id=${u}::uuid and scheduled_at>=${start}::timestamptz and scheduled_at<${end}::timestamptz order by scheduled_at,id limit 1001
      ), needed(id) as (
        select food_id from selected_plans
        union
        select (i->>'foodId')::uuid from needed n join foods f on f.id=n.id and f.user_id=${u}::uuid
        cross join lateral jsonb_array_elements(f.ingredients) i where i->>'foodId' is not null
      ) select
        coalesce((select jsonb_agg(jsonb_build_object('foodId',food_id,'quantity',quantity)) from selected_plans),'[]'::jsonb) as plans,
        coalesce((select jsonb_agg(v) from (select f.id,f.name,f.kind,f.ingredients,f.yield_servings as "yieldServings" from foods f join needed n on n.id=f.id where f.user_id=${u}::uuid limit 1001) v),'[]'::jsonb) as foods`)
      ).rows[0]!;
    },
    async list(u: string, q: GroceryListQuery) {
      return pageResult(
        await db
          .select()
          .from(groceryLists)
          .where(
            and(
              eq(groceryLists.userId, u),
              q.search
                ? ilike(
                    groceryLists.name,
                    "%" + q.search.replace(/[\\%_]/g, "\\$&") + "%",
                  )
                : undefined,
              cursorCondition(q, groceryLists.createdAt, groceryLists.id),
            ),
          )
          .orderBy(desc(groceryLists.createdAt), desc(groceryLists.id))
          .limit(q.limit + 1),
        q.limit,
      );
    },
    async get(u: string, id: string, tx?: TransactionContext) {
      return (
        await databaseFor(db, tx).select().from(groceryLists).where(own(u, id))
      )[0];
    },
    async create(
      u: string,
      v: GroceryListInput & { from?: string; to?: string },
      tx: TransactionContext,
    ) {
      return (
        await databaseFor(db, tx)
          .insert(groceryLists)
          .values({ ...v, userId: u })
          .returning()
      )[0]!;
    },
    async update(
      u: string,
      id: string,
      v: GroceryListInput,
      version: number,
      tx: TransactionContext,
    ) {
      const row = (
        await databaseFor(db, tx)
          .update(groceryLists)
          .set({
            ...v,
            version: sql`${groceryLists.version}+1`,
            updatedAt: new Date(),
          })
          .where(and(own(u, id), eq(groceryLists.version, version)))
          .returning()
      )[0];
      return changed(row, () => this.get(u, id, tx));
    },
    async remove(
      u: string,
      id: string,
      version: number,
      tx: TransactionContext,
    ) {
      const row = (
        await databaseFor(db, tx)
          .delete(groceryLists)
          .where(and(own(u, id), eq(groceryLists.version, version)))
          .returning()
      )[0];
      await changed(row, () => this.get(u, id, tx));
      return { ok: true as const };
    },
  };
}
