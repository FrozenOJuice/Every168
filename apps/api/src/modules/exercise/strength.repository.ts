import {
  trainingPrograms,
  programOccurrences,
} from "./training-programs.table.js";
import { AppError } from "../../shared/errors/app-error.js";
import { CALENDAR_ACTIVITY_LIMIT } from "@168hours/contracts";
import {
  and,
  gte,
  gt,
  lt,
  or,
  eq,
  ne,
  asc,
  desc,
  inArray,
  isNotNull,
  isNull,
  ilike,
  sql,
} from "drizzle-orm";
import type {
  Database,
  Transaction,
} from "../../infrastructure/database/client.js";
import { databaseFor } from "../../infrastructure/database/transactions.js";
import type { TransactionContext } from "../../shared/transactions.js";
import type {
  StrengthProgressQuery,
  WorkoutHistoryQuery,
  WorkoutStartInput,
  WorkoutStartingSetup,
  WorkoutUpdateInput,
} from "@168hours/contracts";
import {
  cursorCondition,
  pageResult,
} from "../../infrastructure/database/pagination.js";
import {
  strengthPlans,
  strengthWorkouts as workouts,
  workoutExercises,
  strengthSets,
} from "./exercise.table.js";
export function strengthRepository(db: Database) {
  const owned = (u: string, id: string) =>
    and(eq(workouts.userId, u), eq(workouts.id, id));
  async function read(
    tx: Database | Transaction,
    u: string,
    id: string,
    lock = false,
  ) {
    const query = tx.select().from(workouts).where(owned(u, id));
    const row = (await (lock ? query.for("update") : query))[0];
    if (!row) return undefined;
    const exercises = await tx
      .select()
      .from(workoutExercises)
      .where(
        and(eq(workoutExercises.userId, u), eq(workoutExercises.workoutId, id)),
      )
      .orderBy(asc(workoutExercises.position));
    const sets = exercises.length
      ? await tx
          .select()
          .from(strengthSets)
          .where(
            and(
              eq(strengthSets.userId, u),
              inArray(
                strengthSets.workoutExerciseId,
                exercises.map((e) => e.id),
              ),
            ),
          )
          .orderBy(asc(strengthSets.position))
      : [];
    return {
      ...row,
      exercises: exercises.map((e) => ({
        ...e,
        sets: sets.filter((s) => s.workoutExerciseId === e.id),
      })),
    };
  }
  function get(
    u: string,
    id: string,
    context?: TransactionContext,
    lock = false,
  ) {
    if (context) return read(databaseFor(db, context), u, id, lock);
    return db.transaction((tx) => read(tx, u, id), {
      isolationLevel: "repeatable read",
      accessMode: "read only",
    });
  }
  return {
    async exerciseCues(u: string, currentId: string, exerciseId: string) {
      const [current] = await db
        .select({ startedAt: workouts.startedAt })
        .from(workouts)
        .where(owned(u, currentId));
      if (!current) return undefined;
      const e = workoutExercises,
        s = strengthSets;
      const source = and(
        eq(workouts.userId, u),
        eq(e.userId, u),
        eq(e.exerciseId, exerciseId),
        ne(workouts.id, currentId),
        lt(workouts.startedAt, current.startedAt),
      );
      const columns = {
        workoutId: sql<string>`${workouts.id}`.as("workout_id"),
        title: workouts.title,
        version: workouts.version,
      };
      const exerciseNotes = db
        .select({
          ...columns,
          subjectId: e.id,
          kind: sql<"exercise" | "set">`'exercise'`.as("kind"),
          setNumber: sql<number | null>`null::integer`.as("set_number"),
          note: sql<string>`${e.liveNote}`.as("note"),
          startedAt: workouts.startedAt,
        })
        .from(e)
        .innerJoin(workouts, eq(e.workoutId, workouts.id))
        .where(and(source, eq(e.showNextTime, true)));
      const setNotes = db
        .select({
          ...columns,
          subjectId: s.id,
          kind: sql<"exercise" | "set">`'set'`.as("kind"),
          setNumber: sql<number | null>`${s.position} + 1`.as("set_number"),
          note: sql<string>`${s.liveNote}`.as("note"),
          startedAt: workouts.startedAt,
        })
        .from(e)
        .innerJoin(workouts, eq(e.workoutId, workouts.id))
        .innerJoin(s, and(eq(s.workoutExerciseId, e.id), eq(s.userId, u)))
        .where(and(source, eq(s.showNextTime, true)));
      const cues = exerciseNotes.unionAll(setNotes).as("cues");
      return db
        .select()
        .from(cues)
        .orderBy(
          desc(cues.startedAt),
          asc(cues.kind),
          asc(cues.setNumber),
          asc(cues.subjectId),
        );
    },
    async clearCue(
      u: string,
      workoutId: string,
      subjectId: string,
      kind: "exercise" | "set",
      context: TransactionContext,
    ) {
      const tx = databaseFor(db, context);
      const belongs = and(
        eq(workoutExercises.userId, u),
        eq(workoutExercises.workoutId, workoutId),
      );
      const changed =
        kind === "exercise"
          ? await tx
              .update(workoutExercises)
              .set({ showNextTime: false })
              .where(and(belongs, eq(workoutExercises.id, subjectId)))
              .returning({ id: workoutExercises.id })
          : await tx
              .update(strengthSets)
              .set({ showNextTime: false })
              .where(
                and(
                  eq(strengthSets.userId, u),
                  eq(strengthSets.id, subjectId),
                  inArray(
                    strengthSets.workoutExerciseId,
                    tx
                      .select({ id: workoutExercises.id })
                      .from(workoutExercises)
                      .where(belongs),
                  ),
                ),
              )
              .returning({ id: strengthSets.id });
      if (changed.length)
        await tx
          .update(workouts)
          .set({ updatedAt: new Date() })
          .where(owned(u, workoutId));
      return changed[0];
    },
    async lockTiming(u: string, id: string, context: TransactionContext) {
      const [row] = await databaseFor(db, context)
        .select({
          version: workouts.version,
          endedAt: workouts.endedAt,
          pauses: workouts.pauses,
        })
        .from(workouts)
        .where(owned(u, id))
        .for("update");
      return row;
    },
    async setPauses(
      u: string,
      id: string,
      pauses: NonNullable<WorkoutUpdateInput["pauses"]>,
      context: TransactionContext,
    ) {
      await databaseFor(db, context)
        .update(workouts)
        .set({ pauses, updatedAt: new Date() })
        .where(owned(u, id));
    },
    async setStartingSetup(
      u: string,
      id: string,
      setup: WorkoutStartingSetup,
      context: TransactionContext,
    ) {
      await databaseFor(db, context)
        .update(workouts)
        .set({ startingSetup: setup })
        .where(owned(u, id));
      return get(u, id, context);
    },
    async capturePlanLinks(u: string, id: string, context: TransactionContext) {
      const rows = await databaseFor(db, context)
        .select({ id: workouts.id, version: workouts.version })
        .from(workouts)
        .where(and(eq(workouts.userId, u), eq(workouts.linkedTimeBlockId, id)))
        .for("update");
      return rows.map((row) => ({
        kind: "strength" as const,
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
        await tx
          .select()
          .from(workouts)
          .where(and(eq(workouts.userId, u), eq(workouts.id, link.id)))
          .for("update")
      )[0];
      if (
        !row ||
        row.version !== link.version ||
        row.linkedTimeBlockId !== null
      )
        throw new AppError(
          409,
          "UNDO_CONFLICT",
          "Linked activity changed since deletion. This block cannot be restored safely.",
        );
      await tx
        .update(workouts)
        .set({ linkedTimeBlockId: blockId })
        .where(and(eq(workouts.userId, u), eq(workouts.id, link.id)));
    },

    activityRange: (u: string, start: string, end: string) =>
      db
        .select()
        .from(workouts)
        .where(
          and(
            eq(workouts.userId, u),
            or(
              gte(workouts.startedAt, new Date(start)),
              gt(workouts.endedAt, new Date(start)),
            ),
            lt(workouts.startedAt, new Date(end)),
          ),
        )
        .orderBy(asc(workouts.startedAt), asc(workouts.id))
        .limit(CALENDAR_ACTIVITY_LIMIT + 1),
    get,
    async start(u: string, v: WorkoutStartInput, context?: TransactionContext) {
      return (
        await databaseFor(db, context)
          .insert(workouts)
          .values({
            ...v,
            userId: u,
            startedAt: new Date(v.startedAt),
            startingSetup: { title: v.title, notes: v.notes, exercises: [] },
          })
          .returning()
      )[0]!;
    },
    async list(u: string, q: WorkoutHistoryQuery) {
      const rows = await db
        .select({
          id: workouts.id,
          version: workouts.version,
          createdAt: workouts.createdAt,
          updatedAt: workouts.updatedAt,
          title: workouts.title,
          notes: workouts.notes,
          startedAt: workouts.startedAt,
          endedAt: workouts.endedAt,
          linkedTimeBlockId: workouts.linkedTimeBlockId,
          pauses: workouts.pauses,
          exerciseCount: sql<number>`(select count(*)::int from strength_workout_exercises e
            where e.workout_id = "strength_workouts"."id" and e.user_id = ${u})`,
          completedSetCount: sql<number>`(select count(*)::int from strength_sets s
            inner join strength_workout_exercises e on e.id = s.workout_exercise_id and e.user_id = ${u}
            where e.workout_id = "strength_workouts"."id" and s.user_id = ${u}
            and s.completed = true and s.skipped = false)`,
        })
        .from(workouts)
        .where(
          and(
            eq(workouts.userId, u),
            q.search
              ? ilike(
                  workouts.title,
                  "%" + q.search.replace(/[\\%_]/g, "\\$&") + "%",
                )
              : undefined,
            q.status === "active"
              ? isNull(workouts.endedAt)
              : q.status === "completed"
                ? isNotNull(workouts.endedAt)
                : undefined,
            cursorCondition(q, workouts.startedAt, workouts.id),
          ),
        )
        .orderBy(desc(workouts.startedAt), desc(workouts.id))
        .limit(q.limit + 1);
      const page = pageResult(
        rows.map((row) => ({ id: row.id, createdAt: row.startedAt })),
        q.limit,
      );
      const items = rows.slice(0, q.limit);
      if (q.status !== "active" || !items.length)
        return { items, nextCursor: page.nextCursor };
      const links = await db
        .select({
          sessionId: strengthPlans.sessionId,
          id: trainingPrograms.id,
          title: trainingPrograms.title,
        })
        .from(strengthPlans)
        .innerJoin(
          programOccurrences,
          and(
            eq(programOccurrences.planId, strengthPlans.id),
            eq(programOccurrences.userId, u),
          ),
        )
        .innerJoin(
          trainingPrograms,
          and(
            eq(trainingPrograms.id, programOccurrences.programId),
            eq(trainingPrograms.userId, u),
          ),
        )
        .where(
          and(
            eq(strengthPlans.userId, u),
            inArray(
              strengthPlans.sessionId,
              items.map((row) => row.id),
            ),
          ),
        );
      const bySession = new Map(
        links.map((link) => [
          link.sessionId,
          { id: link.id, title: link.title },
        ]),
      );
      return {
        items: items.map((row) => ({
          ...row,
          program: bySession.get(row.id) ?? null,
        })),
        nextCursor: page.nextCursor,
      };
    },
    async replace(
      context: TransactionContext,
      u: string,
      id: string,
      v: WorkoutUpdateInput,
      names: string[],
      loggingTypes: import("@168hours/contracts").ExerciseLoggingType[],
      intents: string[][],
      previous: NonNullable<Awaited<ReturnType<typeof get>>>,
    ) {
      const tx = databaseFor(db, context);
      await tx
        .update(workouts)
        .set({
          title: v.title,
          pauses: v.pauses ?? [],
          startedAt: new Date(v.startedAt),
          endedAt: v.endedAt ? new Date(v.endedAt) : null,
          notes: v.notes,
          linkedTimeBlockId: v.linkedTimeBlockId,
          updatedAt: new Date(),
        })
        .where(owned(u, id));
      await tx
        .delete(workoutExercises)
        .where(
          and(
            eq(workoutExercises.userId, u),
            eq(workoutExercises.workoutId, id),
          ),
        );
      for (const [position, e] of v.exercises.entries()) {
        const old = previous.exercises.find((item) => item.id === e.id);
        const row = (
          await tx
            .insert(workoutExercises)
            .values({
              id: e.id,
              createdAt: old?.createdAt,
              version: old ? old.version + 1 : 1,
              userId: u,
              workoutId: id,
              exerciseId: e.exerciseId,
              exerciseNameSnapshot: names[position]!,
              loggingType: loggingTypes[position]!,
              intentTags: intents[position]!,
              position,
              notes: e.notes,
              liveNote: e.liveNote?.trim() ? e.liveNote : null,
              showNextTime: !!e.liveNote?.trim() && !!e.showNextTime,
            })
            .returning()
        )[0]!;
        if (e.sets.length)
          await tx.insert(strengthSets).values(
            e.sets.map((s, position) => {
              const oldSet = old?.sets.find((item) => item.id === s.id);
              return {
                ...s,
                liveNote: s.liveNote?.trim() ? s.liveNote : null,
                showNextTime: !!s.liveNote?.trim() && !!s.showNextTime,
                createdAt: oldSet?.createdAt,
                version: oldSet ? oldSet.version + 1 : 1,
                userId: u,
                workoutExerciseId: row.id,
                position,
              };
            }),
          );
      }
      return get(u, id, context);
    },
    async remove(context: TransactionContext, u: string, id: string) {
      const tx = databaseFor(db, context);
      return (await tx.delete(workouts).where(owned(u, id)).returning())[0];
    },
    async latest(u: string) {
      return (
        (
          await db
            .select()
            .from(workouts)
            .where(and(eq(workouts.userId, u), isNotNull(workouts.endedAt)))
            .orderBy(desc(workouts.startedAt), desc(workouts.id))
            .limit(1)
        )[0] ?? null
      );
    },
    async progress(u: string, exerciseId: string, q: StrengthProgressQuery) {
      return db.transaction(
        async (tx) => {
          const scope = and(
            eq(strengthSets.userId, u),
            eq(workoutExercises.userId, u),
            eq(workouts.userId, u),
            eq(workoutExercises.exerciseId, exerciseId),
            eq(strengthSets.completed, true),
            isNotNull(workouts.endedAt),
            q.excludeWorkoutId
              ? ne(workouts.id, q.excludeWorkoutId)
              : undefined,
          );
          const rows = await tx
            .select({
              id: strengthSets.id,
              createdAt: strengthSets.createdAt,
              workoutId: workouts.id,
              startedAt: workouts.startedAt,
              exerciseNameSnapshot: workoutExercises.exerciseNameSnapshot,
              reps: strengthSets.reps,
              weightKg: strengthSets.weightKg,
              durationSeconds: strengthSets.durationSeconds,
              distanceMeters: strengthSets.distanceMeters,
              laps: strengthSets.laps,
            })
            .from(strengthSets)
            .innerJoin(
              workoutExercises,
              eq(strengthSets.workoutExerciseId, workoutExercises.id),
            )
            .innerJoin(workouts, eq(workoutExercises.workoutId, workouts.id))
            .where(
              and(
                scope,
                cursorCondition(q, strengthSets.createdAt, strengthSets.id),
              ),
            )
            .orderBy(desc(strengthSets.createdAt), desc(strengthSets.id))
            .limit(q.limit + 1);
          const [max] = await tx
            .select({
              weight: sql<number | null>`max(${strengthSets.weightKg})`.mapWith(
                Number,
              ),
            })
            .from(strengthSets)
            .innerJoin(
              workoutExercises,
              eq(strengthSets.workoutExerciseId, workoutExercises.id),
            )
            .innerJoin(workouts, eq(workoutExercises.workoutId, workouts.id))
            .where(scope);
          return {
            maxWeightKg: max?.weight ?? null,
            history: pageResult(rows, q.limit),
          };
        },
        { isolationLevel: "repeatable read", accessMode: "read only" },
      );
    },
  };
}
