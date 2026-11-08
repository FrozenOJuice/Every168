import {
  and,
  eq,
  ilike,
  asc,
  count,
  sql,
  getTableColumns,
  or,
} from "drizzle-orm";
import type { CatalogueQuery } from "@168hours/contracts";
import type { Database } from "../../infrastructure/database/client.js";
import { databaseFor } from "../../infrastructure/database/transactions.js";
import type { TransactionContext } from "../../shared/transactions.js";
import { staleRevision } from "../../shared/errors/revision.js";
import { catalogueFoods, catalogueFavourites } from "./catalogue.table.js";
export const normalizeFoodSearch = (value: string) =>
  value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export function catalogueRepository(db: Database) {
  return {
    async get(id: string, context?: TransactionContext) {
      const q = databaseFor(db, context)
        .select()
        .from(catalogueFoods)
        .where(eq(catalogueFoods.id, id));
      // Runtime has SELECT-only catalogue access. A single MVCC read captures
      // a coherent source row for the snapshot without a write-privileged lock.
      return (await q)[0];
    },
    async preference(u: string, id: string) {
      const row = (
        await db
          .select()
          .from(catalogueFavourites)
          .where(
            and(
              eq(catalogueFavourites.userId, u),
              eq(catalogueFavourites.catalogueId, id),
            ),
          )
      )[0];
      return {
        favourite: row?.favourite ?? false,
        favouriteVersion: row?.version ?? 1,
      };
    },
    async favourite(
      u: string,
      id: string,
      favourite: boolean,
      version: number,
      context?: TransactionContext,
    ) {
      const scope = databaseFor(db, context);
      const row =
        version === 1
          ? (
              await scope
                .insert(catalogueFavourites)
                .values({ userId: u, catalogueId: id, favourite, version: 2 })
                .onConflictDoNothing()
                .returning()
            )[0]
          : (
              await scope
                .update(catalogueFavourites)
                .set({
                  favourite,
                  version: sql`${catalogueFavourites.version}+1`,
                })
                .where(
                  and(
                    eq(catalogueFavourites.userId, u),
                    eq(catalogueFavourites.catalogueId, id),
                    eq(catalogueFavourites.version, version),
                  ),
                )
                .returning()
            )[0];
      if (!row) throw staleRevision();
      return {
        catalogueId: id,
        favourite: row.favourite,
        version: row.version,
      };
    },
    async search(u: string, q: CatalogueQuery) {
      if (q.search.length < 2 && q.browse !== "true")
        return { items: [], nextOffset: null, total: 0 };
      const where = and(
        q.favourite
          ? eq(
              sql<boolean>`coalesce(${catalogueFavourites.favourite}, false)`,
              q.favourite === "true",
            )
          : undefined,
        ...normalizeFoodSearch(q.search)
          .split(/\s+/)
          .filter(Boolean)
          .map((term) =>
            or(
              ...[
                catalogueFoods.searchText,
                catalogueFoods.brand,
                catalogueFoods.restaurant,
              ].map((column) =>
                ilike(column, "%" + term.replace(/[\\%_]/g, "\\$&") + "%"),
              ),
            ),
          ),
      );
      const preference = and(
        eq(catalogueFavourites.userId, u),
        eq(catalogueFavourites.catalogueId, catalogueFoods.id),
      );
      return db.transaction(
        async (tx) => {
          const items = await tx
            .select({
              ...getTableColumns(catalogueFoods),
              favourite: sql<boolean>`coalesce(${catalogueFavourites.favourite}, false)`,
              favouriteVersion: sql<number>`coalesce(${catalogueFavourites.version}, 1)`,
            })
            .from(catalogueFoods)
            .leftJoin(catalogueFavourites, preference)
            .where(where)
            .orderBy(asc(catalogueFoods.name), asc(catalogueFoods.id))
            .offset(q.offset)
            .limit(q.limit);
          const total = (
            await tx
              .select({ total: count() })
              .from(catalogueFoods)
              .leftJoin(catalogueFavourites, preference)
              .where(where)
          )[0]!.total;
          return {
            items,
            total,
            nextOffset: q.offset + q.limit < total ? q.offset + q.limit : null,
          };
        },
        { isolationLevel: "repeatable read", accessMode: "read only" },
      );
    },
  };
}
