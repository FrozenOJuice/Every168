import { goalTasks, goalRoutines } from "./goal-work.table.js";
import type { GoalWorkInput } from "@168hours/contracts";
import { count } from "drizzle-orm";
import { changed } from "../../shared/errors/revision.js";
import { databaseFor } from "../../infrastructure/database/transactions.js";
import type { TransactionContext } from "../../shared/transactions.js";
import { and, eq, desc } from "drizzle-orm";
import type { Database } from "../../infrastructure/database/client.js";
import {
  cursorCondition,
  pageResult,
} from "../../infrastructure/database/pagination.js";
import type { GoalInput, GoalsQuery } from "@168hours/contracts";
import { goals } from "./goals.table.js";
export function goalsRepository(db: Database) {
  const owned = (u: string, id: string) =>
    and(eq(goals.userId, u), eq(goals.id, id));
  return {
    async workIds(u: string, goalId: string, kind: GoalWorkInput["kind"]) {
      const table = kind === "task" ? goalTasks : goalRoutines;
      return (
        await db
          .select({ id: table.itemId })
          .from(table)
          .where(and(eq(table.userId, u), eq(table.goalId, goalId)))
      ).map((row) => row.id);
    },
    async setWork(
      u: string,
      goalId: string,
      input: GoalWorkInput,
      linked: boolean,
      ctx: TransactionContext,
    ) {
      const table = input.kind === "task" ? goalTasks : goalRoutines;
      const tx = databaseFor(db, ctx);
      if (linked)
        await tx
          .insert(table)
          .values({ userId: u, goalId, itemId: input.itemId })
          .onConflictDoNothing();
      else
        await tx
          .delete(table)
          .where(
            and(
              eq(table.userId, u),
              eq(table.goalId, goalId),
              eq(table.itemId, input.itemId),
            ),
          );
      return { ok: true };
    },
    async platformUsage() {
      const goalsCount = (await db.select({ total: count() }).from(goals))[0]!
        .total;
      return { goals: goalsCount };
    },
    async get(u: string, id: string, context?: TransactionContext) {
      return (
        await databaseFor(db, context).select().from(goals).where(owned(u, id))
      )[0];
    },
    async list(u: string, q: GoalsQuery) {
      const rows = await db
        .select()
        .from(goals)
        .where(
          and(
            eq(goals.userId, u),
            q.status ? eq(goals.status, q.status) : undefined,
            cursorCondition(q, goals.createdAt, goals.id),
          ),
        )
        .orderBy(desc(goals.createdAt), desc(goals.id))
        .limit(q.limit + 1);
      return pageResult(rows, q.limit);
    },
    async create(
      u: string,
      v: GoalInput,
      completedAt: Date | null,
      context?: TransactionContext,
    ) {
      return (
        await databaseFor(db, context)
          .insert(goals)
          .values({ ...v, userId: u, completedAt })
          .returning()
      )[0]!;
    },
    async update(
      u: string,
      id: string,
      v: GoalInput,
      completedAt: Date | null,
      version: number,
      context?: TransactionContext,
    ) {
      const row = (
        await databaseFor(db, context)
          .update(goals)
          .set({ ...v, completedAt, updatedAt: new Date() })
          .where(and(owned(u, id), eq(goals.version, version)))
          .returning()
      )[0];
      return changed(row, () => this.get(u, id, context));
    },
  };
}
