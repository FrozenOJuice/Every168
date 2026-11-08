import {
  mealRepeatRule,
  type MealPlanInput,
  type MealPlanUpdate,
  type MealPlanScope,
  type MealRepeatRule,
} from "@168hours/contracts";
import {
  addDays,
  daysBetween,
  expandPlannedSeries,
  instantToLocalInput,
  localDate,
  plannedInstant,
} from "@168hours/domain-utils";
import type { nutritionRepository } from "./nutrition.repository.js";
import type { IdentityService } from "../identity/identity.service.js";
import type {
  RunInTransaction,
  TransactionContext,
} from "../../shared/transactions.js";
import { found, AppError } from "../../shared/errors/app-error.js";
import { assertRevision } from "../../shared/errors/revision.js";

type Repo = ReturnType<typeof nutritionRepository>;
type Plan = NonNullable<Awaited<ReturnType<Repo["getMealPlan"]>>>;
type Series = NonNullable<Awaited<ReturnType<Repo["getMealSeries"]>>>;
const expand = (rule: MealRepeatRule, excluded: string[] = []) =>
  expandPlannedSeries({ ...rule, durationMinutes: 1 }, excluded);
const invalid = (message: string): never => {
  throw new AppError(422, "MEAL_REPEAT_RULE", message);
};
export function mealSchedulingService(
  repo: Repo,
  identity: IdentityService,
  run: RunInTransaction,
) {
  const transaction = <T>(
    u: string,
    work: (tx: TransactionContext) => Promise<T>,
    context?: TransactionContext,
  ) =>
    run(async (tx) => {
      // One lock order for every schedule mutation, including consume/copy and series regeneration.
      await repo.lockMealSchedules(u, tx);
      return work(tx);
    }, context);
  async function materialize(
    u: string,
    series: Series,
    name: string,
    preserve: boolean,
    tx: TransactionContext,
  ) {
    const expected = expand(series.rule, series.excludedDates).occurrences;
    const previous = await repo.seriesMealPlans(u, series.id, tx);
    const keep = (p: Plan) =>
      preserve &&
      p.isException &&
      p.occurrenceDate! >= series.rule.startDate &&
      p.occurrenceDate! <= series.rule.untilDate;
    for (const p of previous)
      if (!expected.some((o) => o.date === p.occurrenceDate) && !keep(p))
        await repo.deleteMealPlan(u, p.id, p.version, tx);
    for (const o of expected) {
      const old = previous.find((p) => p.occurrenceDate === o.date);
      if (old && keep(old)) continue;
      const value = {
        scheduledAt: new Date(o.startsAt),
        quantity: series.quantity,
        isException: false,
      };
      if (old) await repo.updateMealPlan(u, old.id, value, old.version, tx);
      else
        await repo.createMealPlan(
          u,
          {
            ...value,
            foodId: series.foodId,
            name,
            seriesId: series.id,
            occurrenceDate: o.date,
          },
          tx,
        );
    }
    return (await repo.seriesMealPlans(u, series.id, tx))[0];
  }
  async function exclude(u: string, p: Plan, tx: TransactionContext) {
    if (!p.seriesId) return;
    const s = found(await repo.getMealSeries(u, p.seriesId, tx));
    await repo.updateMealSeries(
      u,
      s.id,
      { excludedDates: [...new Set([...s.excludedDates, p.occurrenceDate!])] },
      tx,
    );
  }
  async function create(
    u: string,
    v: MealPlanInput,
    tx: TransactionContext,
    source?: Plan,
  ) {
    const meal = found(await repo.getFood(u, v.foodId, tx));
    if (meal.kind !== "meal" || meal.archivedAt)
      invalid("Choose an active saved meal.");
    if (!v.repeat)
      return repo.createMealPlan(
        u,
        {
          foodId: v.foodId,
          name: meal.name,
          scheduledAt: new Date(v.scheduledAt),
          quantity: v.quantity,
        },
        tx,
      );
    const rule = mealRepeatRule.parse(v.repeat);
    if (rule.timezone !== (await identity.getPreferences(u, tx)).timezone)
      invalid("Your timezone changed. Reopen the schedule before saving.");
    const first = expand(rule).occurrences.find(
      (o) => o.date === rule.startDate,
    );
    if (!first || Date.parse(first.startsAt) !== Date.parse(v.scheduledAt))
      invalid("Choose a first day and time included in the repeating rule.");
    const series = await repo.createMealSeries(
      u,
      { foodId: v.foodId, quantity: v.quantity, rule },
      tx,
    );
    if (source)
      await repo.updateMealPlan(
        u,
        source.id,
        {
          seriesId: series.id,
          occurrenceDate: rule.startDate,
          isException: false,
        },
        source.version,
        tx,
      );
    return found(await materialize(u, series, meal.name, false, tx));
  }
  return {
    getSeries: async (u: string, id: string) =>
      found(await repo.getMealSeries(u, id)),
    schedule: (u: string, v: MealPlanInput, ctx?: TransactionContext) =>
      transaction(u, (tx) => create(u, v, tx), ctx),
    copy: (
      u: string,
      id: string,
      v: { scheduledAt: string; quantity: number },
      version: number,
      ctx?: TransactionContext,
    ) =>
      transaction(
        u,
        async (tx) => {
          const p = assertRevision(await repo.getMealPlan(u, id, tx), version);
          return create(u, { ...v, foodId: p.foodId }, tx);
        },
        ctx,
      ),
    update: (
      u: string,
      id: string,
      v: MealPlanUpdate,
      version: number,
      ctx?: TransactionContext,
    ) =>
      transaction(
        u,
        async (tx) => {
          const p = assertRevision(await repo.getMealPlan(u, id, tx), version);
          const scope = v.scope ?? "this";
          if (!p.seriesId) {
            if (scope !== "this")
              invalid("Choose a repeating meal before changing a series.");
            if (v.repeat)
              return create(
                u,
                {
                  foodId: p.foodId,
                  scheduledAt: v.scheduledAt,
                  quantity: v.quantity,
                  repeat: v.repeat,
                },
                tx,
                p,
              );
            return repo.updateMealPlan(
              u,
              id,
              { scheduledAt: new Date(v.scheduledAt), quantity: v.quantity },
              version,
              tx,
            );
          }
          let s = found(await repo.getMealSeries(u, p.seriesId, tx));
          if (scope === "this") {
            if (v.repeat)
              invalid(
                "Choose this and following occurrences or the entire series to edit the repeat rule.",
              );
            if (v.repeat === null) await exclude(u, p, tx);
            else await repo.updateMealSeries(u, s.id, {}, tx);
            return repo.updateMealPlan(
              u,
              id,
              {
                scheduledAt: new Date(v.scheduledAt),
                quantity: v.quantity,
                ...(v.repeat === null
                  ? { seriesId: null, occurrenceDate: null, isException: false }
                  : { isException: true }),
              },
              version,
              tx,
            );
          }
          assertRevision(s, v.seriesVersion ?? 0);
          if (v.repeat === undefined)
            invalid("Include the reviewed repeat rule when editing a series.");
          const cut = p.occurrenceDate!;
          if (scope === "following" && cut > s.rule.startDate) {
            const old = s;
            s = await repo.createMealSeries(
              u,
              {
                foodId: old.foodId,
                quantity: old.quantity,
                rule: { ...old.rule, startDate: cut },
                excludedDates: old.excludedDates.filter((d) => d >= cut),
              },
              tx,
            );
            for (const row of await repo.seriesMealPlans(u, old.id, tx))
              if (row.occurrenceDate! >= cut)
                await repo.updateMealPlan(
                  u,
                  row.id,
                  { seriesId: s.id },
                  row.version,
                  tx,
                );
            await repo.updateMealSeries(
              u,
              old.id,
              {
                rule: { ...old.rule, untilDate: addDays(cut, -1) },
                excludedDates: old.excludedDates.filter((d) => d < cut),
              },
              tx,
            );
          }
          if (v.repeat === null) {
            const before = instantToLocalInput(p.scheduledAt, s.rule.timezone),
              after = instantToLocalInput(v.scheduledAt, s.rule.timezone);
            const delta = daysBetween(before.slice(0, 10), after.slice(0, 10));
            const minute =
              Number(after.slice(11, 13)) * 60 + Number(after.slice(14, 16));
            const rows = await repo.seriesMealPlans(u, s.id, tx);
            for (const row of rows) {
              const original = instantToLocalInput(
                row.scheduledAt,
                s.rule.timezone,
              );
              const changedTime = before.slice(11, 16) !== after.slice(11, 16);
              const at =
                !delta && !changedTime
                  ? row.scheduledAt.toISOString()
                  : plannedInstant(
                      addDays(
                        localDate(row.scheduledAt, s.rule.timezone),
                        delta,
                      ),
                      changedTime
                        ? minute
                        : Number(original.slice(11, 13)) * 60 +
                            Number(original.slice(14, 16)),
                      s.rule.timezone,
                    );
              if (!at)
                invalid(
                  "An occurrence falls in a missing clock time. Choose another time.",
                );
              await repo.updateMealPlan(
                u,
                row.id,
                {
                  seriesId: null,
                  occurrenceDate: null,
                  isException: false,
                  scheduledAt: new Date(at!),
                  quantity:
                    v.quantity === p.quantity ? row.quantity : v.quantity,
                },
                row.version,
                tx,
              );
            }
            await repo.updateMealSeries(
              u,
              s.id,
              {
                excludedDates: [
                  ...new Set([
                    ...s.excludedDates,
                    ...rows.map((r) => r.occurrenceDate!),
                  ]),
                ],
              },
              tx,
            );
            return found(await repo.getMealPlan(u, id, tx));
          }
          const rule = mealRepeatRule.parse(v.repeat);
          if (rule.timezone !== s.rule.timezone)
            invalid("Keep the repeating schedule's original timezone.");
          if (!expand(rule, s.excludedDates).occurrences.length)
            invalid(
              "This rule has no remaining occurrences. Choose different dates or weekdays.",
            );
          s = await repo.updateMealSeries(
            u,
            s.id,
            {
              rule,
              quantity: v.quantity === p.quantity ? s.quantity : v.quantity,
            },
            tx,
          );
          const selected = await repo.getMealPlan(u, id, tx);
          if (selected?.isException)
            await repo.updateMealPlan(
              u,
              id,
              { isException: false },
              selected.version,
              tx,
            );
          const first = await materialize(
            u,
            s,
            p.name,
            v.preserveExceptions !== false,
            tx,
          );
          return found((await repo.getMealPlan(u, id, tx)) ?? first);
        },
        ctx,
      ),
    remove: (
      u: string,
      id: string,
      version: number,
      v: MealPlanScope = {},
      ctx?: TransactionContext,
    ) =>
      transaction(
        u,
        async (tx) => {
          const p = assertRevision(await repo.getMealPlan(u, id, tx), version);
          if (!v.scope || v.scope === "this") {
            await exclude(u, p, tx);
            await repo.deleteMealPlan(u, id, version, tx);
          } else {
            if (!p.seriesId)
              invalid("Choose a repeating meal before changing a series.");
            const s = assertRevision(
              await repo.getMealSeries(u, p.seriesId!, tx),
              v.seriesVersion ?? 0,
            );
            const rows = (await repo.seriesMealPlans(u, s.id, tx)).filter(
              (r) =>
                v.scope === "all" || r.occurrenceDate! >= p.occurrenceDate!,
            );
            for (const row of rows)
              await repo.deleteMealPlan(u, row.id, row.version, tx);
            // Keep tombstones so later rule edits can never resurrect removed or consumed meals.
            const excluded = expand(s.rule)
              .occurrences.filter(
                (o) => v.scope === "all" || o.date >= p.occurrenceDate!,
              )
              .map((o) => o.date);
            await repo.updateMealSeries(
              u,
              s.id,
              {
                excludedDates: [...new Set([...s.excludedDates, ...excluded])],
              },
              tx,
            );
          }
          return { ok: true as const };
        },
        ctx,
      ),
    consume: <T>(
      u: string,
      id: string,
      version: number,
      log: (p: Plan, tx: TransactionContext) => Promise<T>,
      ctx?: TransactionContext,
    ) =>
      transaction(
        u,
        async (tx) => {
          const p = assertRevision(await repo.getMealPlan(u, id, tx), version);
          const result = await log(p, tx);
          await exclude(u, p, tx);
          await repo.deleteMealPlan(u, id, version, tx);
          return result;
        },
        ctx,
      ),
  };
}
