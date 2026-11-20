import { and, eq, asc, isNull, isNotNull, inArray } from "drizzle-orm";
import type { Database } from "../../infrastructure/database/client.js";
import { databaseFor } from "../../infrastructure/database/transactions.js";
import type { TransactionContext } from "../../shared/transactions.js";
import { groceryLists, groceryTrips as trips } from "./groceries.table.js";
export function groceryTripsRepository(db: Database) {
  return {
    async lockList(u: string, id: string, tx: TransactionContext) {
      return (
        await databaseFor(db, tx)
          .select()
          .from(groceryLists)
          .where(and(eq(groceryLists.userId, u), eq(groceryLists.id, id)))
          .for("update")
      )[0];
    },
    async getList(u: string, id: string) {
      return (
        await db
          .select()
          .from(groceryLists)
          .where(and(eq(groceryLists.userId, u), eq(groceryLists.id, id)))
      )[0];
    },
    async list(
      u: string,
      options: { listId?: string; blockId?: string; blockIds?: string[] },
      tx?: TransactionContext,
    ) {
      if (options.blockIds && !options.blockIds.length) return [];
      return databaseFor(db, tx)
        .select({ trip: trips, listName: groceryLists.name })
        .from(trips)
        .innerJoin(
          groceryLists,
          and(
            eq(trips.groceryListId, groceryLists.id),
            eq(trips.userId, groceryLists.userId),
          ),
        )
        .where(
          and(
            eq(trips.userId, u),
            isNotNull(trips.timeBlockId),
            options.listId
              ? eq(trips.groceryListId, options.listId)
              : undefined,
            options.blockId
              ? eq(trips.timeBlockId, options.blockId)
              : undefined,
            options.blockIds
              ? inArray(trips.timeBlockId, options.blockIds)
              : undefined,
          ),
        )
        .orderBy(asc(trips.createdAt), asc(trips.id))
        .limit(201);
    },
    async create(
      u: string,
      groceryListId: string,
      timeBlockId: string,
      tx: TransactionContext,
    ) {
      return (
        await databaseFor(db, tx)
          .insert(trips)
          .values({ userId: u, groceryListId, timeBlockId })
          .returning()
      )[0]!;
    },
    async capture(u: string, blockId: string, tx: TransactionContext) {
      const rows = await databaseFor(db, tx)
        .select()
        .from(trips)
        .where(and(eq(trips.userId, u), eq(trips.timeBlockId, blockId)))
        .for("update");
      return rows.map((row) => ({
        kind: "grocery-trip" as const,
        id: row.id,
        version: row.version + 1,
      }));
    },
    async restore(
      u: string,
      blockId: string,
      link: { id: string; version: number },
      tx: TransactionContext,
    ) {
      const row = (
        await databaseFor(db, tx)
          .update(trips)
          .set({ timeBlockId: blockId })
          .where(
            and(
              eq(trips.userId, u),
              eq(trips.id, link.id),
              eq(trips.version, link.version),
              isNull(trips.timeBlockId),
            ),
          )
          .returning()
      )[0];
      return !!row;
    },
  };
}
