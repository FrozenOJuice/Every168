import { AppError } from "../../shared/errors/app-error.js";
import { trainingPrograms } from "./training-programs.table.js";
import {
  sql,
  asc,
  and,
  eq,
  desc,
  isNull,
  isNotNull,
  inArray,
  ilike,
} from "drizzle-orm";
import type { Database } from "../../infrastructure/database/client.js";
import { databaseFor } from "../../infrastructure/database/transactions.js";
import {
  cursorCondition,
  pageResult,
} from "../../infrastructure/database/pagination.js";
import type { TransactionContext } from "../../shared/transactions.js";
import type { StrengthPlanQuery } from "@168hours/contracts";
import {
  strengthPlans as plans,
  strengthWorkouts as workouts,
} from "./exercise.table.js";

type Values = typeof plans.$inferInsert;
export function strengthPlansRepository(db: Database) {
  const owned = (u: string, id: string) =>
    and(eq(plans.userId, u), eq(plans.id, id));
  return {
    async programWorkoutIds(
      u: string,
      id: string,
      context?: TransactionContext,
    ) {
      const matches = databaseFor(db, context)
        .select({ steps: trainingPrograms.steps })
        .from(trainingPrograms)
        .where(
          and(
            eq(trainingPrograms.userId, u),
            sql`${trainingPrograms.steps} @> ${JSON.stringify([{ workoutId: id }])}::jsonb`,
          ),
        )
        .orderBy(asc(trainingPrograms.id));
      const rows = await (context ? matches.for("share") : matches);
      return new Set(
        rows.flatMap((row) => row.steps.map((step) => step.workoutId)),
      );
    },
    async reusableByIds(
      u: string,
      ids: string[],
      context?: TransactionContext,
    ) {
      if (!ids.length) return [];
      const query = databaseFor(db, context)
        .select()
        .from(plans)
        .where(
          and(
            eq(plans.userId, u),
            inArray(plans.id, ids),
            eq(plans.kind, "workout"),
            eq(plans.isDraft, false),
          ),
        )
        .orderBy(asc(plans.id));
      return await (context ? query.for("update") : query);
    },
    async linkedBlocks(u: string, ids: string[]) {
      if (!ids.length) return [];
      const rows = await db
        .select({ id: plans.timeBlockId, finishedAt: workouts.endedAt })
        .from(plans)
        .leftJoin(
          workouts,
          and(eq(workouts.userId, u), eq(workouts.id, plans.sessionId)),
        )
        .where(
          and(
            eq(plans.userId, u),
            eq(plans.kind, "scheduled"),
            inArray(plans.timeBlockId, ids),
          ),
        );
      return rows.flatMap((row) =>
        row.id ? [{ id: row.id, completed: !!row.finishedAt }] : [],
      );
    },
    async capturePlanLinks(u: string, id: string, context: TransactionContext) {
      const rows = await databaseFor(db, context)
        .select()
        .from(plans)
        .where(and(eq(plans.userId, u), eq(plans.timeBlockId, id)))
        .for("update");
      return rows.map((row) => ({
        kind: "strength-plan" as const,
        id: row.id,
        version: row.version + 1,
      }));
    },
    async restorePlanLink(
      u: string,
      blockId: string,
      link: { id: string; version: number },
      context: TransactionContext,
    ) {
      const tx = databaseFor(db, context);
      const row = (
        await tx.select().from(plans).where(owned(u, link.id)).for("update")
      )[0];
      if (!row || row.version !== link.version || row.timeBlockId !== null)
        throw new AppError(
          409,
          "UNDO_CONFLICT",
          "Scheduled workout changed since Calendar deletion.",
        );
      await tx
        .update(plans)
        .set({ timeBlockId: blockId })
        .where(owned(u, link.id));
    },
    async unstartedScheduled(u: string, cursor?: string) {
      const q = { cursor, limit: 100 };
      const rows = await db
        .select()
        .from(plans)
        .where(
          and(
            eq(plans.userId, u),
            eq(plans.kind, "scheduled"),
            isNull(plans.sessionId),
            isNotNull(plans.timeBlockId),
            cursorCondition(q, plans.createdAt, plans.id),
          ),
        )
        .orderBy(desc(plans.createdAt), desc(plans.id))
        .limit(101);
      return pageResult(rows, 100);
    },
    async list(u: string, q: StrengthPlanQuery) {
      const rows = await db
        .select()
        .from(plans)
        .where(
          and(
            eq(plans.userId, u),
            eq(plans.kind, q.kind),
            q.readyOnly === "true" ? eq(plans.isDraft, false) : undefined,
            q.favourites === "true" ? eq(plans.favourite, true) : undefined,
            q.search
              ? ilike(
                  plans.title,
                  "%" + q.search.replace(/[\\%_]/g, "\\$&") + "%",
                )
              : undefined,
            cursorCondition(q, plans.createdAt, plans.id),
          ),
        )
        .orderBy(desc(plans.createdAt), desc(plans.id))
        .limit(q.limit + 1);
      return pageResult(rows, q.limit);
    },
    async get(u: string, id: string, context?: TransactionContext) {
      const query = databaseFor(db, context)
        .select()
        .from(plans)
        .where(owned(u, id));
      return (await (context ? query.for("update") : query))[0];
    },
    async forBlock(u: string, id: string) {
      return (
        (
          await db
            .select()
            .from(plans)
            .where(and(eq(plans.userId, u), eq(plans.timeBlockId, id)))
        )[0] ?? null
      );
    },
    async create(
      u: string,
      v: Omit<Values, "userId">,
      context: TransactionContext,
    ) {
      return (
        await databaseFor(db, context)
          .insert(plans)
          .values({ ...v, userId: u })
          .returning()
      )[0]!;
    },
    async update(
      u: string,
      id: string,
      v: Partial<
        Pick<
          Values,
          | "title"
          | "favourite"
          | "notes"
          | "exercises"
          | "sessionId"
          | "isDraft"
          | "timeBlockId"
        >
      >,
      context: TransactionContext,
    ) {
      return (
        await databaseFor(db, context)
          .update(plans)
          .set(v)
          .where(owned(u, id))
          .returning()
      )[0]!;
    },
    async remove(u: string, id: string, context: TransactionContext) {
      return (
        await databaseFor(db, context)
          .delete(plans)
          .where(owned(u, id))
          .returning()
      )[0];
    },
  };
}
