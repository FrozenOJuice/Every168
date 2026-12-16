"use client";
import { FoodLog } from "./food-log";
import { useState } from "react";
import { useWatch } from "react-hook-form";
import { ChoiceSelectField } from "@/components/ui/choice-select";
import {
  mealRepeatRule,
  type MealSeries,
  mealPlanScope,
} from "@168hours/contracts";
import { z } from "zod";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { mealPlanInput, type Food, type MealPlan } from "@168hours/contracts";
import {
  instantToLocalInput,
  localInputToInstant,
  localDate,
  addDays,
  daysBetween,
  weekday,
  expandPlannedSeries,
} from "@168hours/domain-utils";
import { Field, Form, Submit, useZodForm } from "@/components/ui/form";
import { ErrorState, Loading } from "@/components/ui/feedback";
import { useConfirm } from "@/components/ui/confirmation-provider";
import { CalendarSourcePicker } from "@/features/workspace/calendar-source-picker";
import type { CalendarSchedulerProps } from "@/features/workspace/calendar-scheduling";
import { useMe } from "@/features/identity/me";
import { formatTime, localTimeField } from "@/lib/format";
import { useCommand, CommandError } from "@/lib/use-command";
import { useMeasurementApi, useFoodWritePending } from "./food-write-provider";
import { FoodDialog, invalidateFood, useFoodDirty } from "./food-shared";

export function MealPlanForm(props: MealPlanFormProps) {
  const api = useMeasurementApi();
  const id = props.copy ? undefined : props.plan?.seriesId;
  const q = useQuery({
    queryKey: ["food", "meal-series", id],
    queryFn: () => api.getMealSeries(id!),
    enabled: !!id,
  });
  if (id && q.isPending) return <Loading />;
  if (id && q.error && !q.data)
    return <ErrorState error={q.error} retry={() => void q.refetch()} />;
  return <MealPlanEditor {...props} series={q.data} />;
}
type MealPlanFormProps = {
  food?: Food;
  plan?: MealPlan;
  date: string;
  minute?: number;
  copy?: boolean;
  onSaved: (at: string) => void;
};
function MealPlanEditor({
  food,
  plan,
  date,
  minute,
  copy = false,
  onSaved,
  series: loadedSeries,
}: MealPlanFormProps & { series?: MealSeries }) {
  const [series] = useState(loadedSeries);
  const api = useMeasurementApi();
  const { preferences } = useMe();
  const timezone = series?.rule.timezone ?? preferences.timezone;
  const cache = useQueryClient();
  const pending = useFoodWritePending();
  const schema = z.object({
    at: localTimeField(timezone, copy ? undefined : plan?.scheduledAt),
    quantity: mealPlanInput.shape.quantity,
    repeatMode: z.enum(["never", "daily", "weekly", "custom"]),
    frequency: mealRepeatRule.shape.frequency,
    interval: mealRepeatRule.shape.interval,
    weekdays: mealRepeatRule.shape.weekdays,
    untilDate: mealRepeatRule.shape.untilDate,
    scope: z.enum(["this", "following", "all"]),
  });
  const initial = plan
    ? copy
      ? addDays(localDate(plan.scheduledAt, timezone), 1) +
        "T" +
        instantToLocalInput(plan.scheduledAt, timezone).slice(11)
      : instantToLocalInput(plan.scheduledAt, timezone)
    : `${date}T${String(Math.floor((minute ?? 1080) / 60)).padStart(2, "0")}:${String((minute ?? 1080) % 60).padStart(2, "0")}`;
  const form = useZodForm(schema, {
    at: initial,
    quantity: plan?.quantity ?? 1,
    repeatMode: series
      ? series.rule.interval !== 1 ||
        (series.rule.frequency === "weekly" &&
          series.rule.weekdays.length !== 1)
        ? "custom"
        : series.rule.frequency
      : "never",
    frequency: series?.rule.frequency ?? "weekly",
    interval: series?.rule.interval ?? 1,
    weekdays: series?.rule.weekdays ?? [weekday(initial.slice(0, 10))],
    untilDate: series?.rule.untilDate ?? addDays(initial.slice(0, 10), 83),
    scope: "this",
  });
  const values = useWatch({ control: form.control });
  const changeRule = () => {
    if (series && form.getValues("scope") === "this")
      form.setValue("scope", "following", { shouldDirty: true });
  };
  const selectedDays = values.weekdays ?? [];
  const frequency =
    values.repeatMode === "custom" ? values.frequency : values.repeatMode;
  const ruleFor = (v: z.infer<typeof schema>) => {
    const day = v.at.slice(0, 10),
      delta = daysBetween(initial.slice(0, 10), day);
    const rule = series?.rule;
    const startDate = rule
      ? addDays(
          v.scope === "all" ? rule.startDate : plan!.occurrenceDate!,
          delta,
        )
      : day;
    const minute = Number(v.at.slice(11, 13)) * 60 + Number(v.at.slice(14, 16));
    return mealRepeatRule.parse({
      timezone,
      startDate,
      startMinute:
        rule && v.at.slice(11) === initial.slice(11)
          ? rule.startMinute
          : minute,
      untilDate:
        rule && v.untilDate === rule.untilDate
          ? addDays(v.untilDate, delta)
          : v.untilDate,
      frequency: v.repeatMode === "custom" ? v.frequency : v.repeatMode,
      interval: v.repeatMode === "custom" ? v.interval : 1,
      weekdays:
        v.repeatMode === "custom"
          ? rule &&
            [...v.weekdays].sort().join() === [...rule.weekdays].sort().join()
            ? v.weekdays.map((d) => (d + (delta % 7) + 7) % 7)
            : v.weekdays
          : rule &&
              !form.getFieldState("repeatMode").isDirty &&
              v.repeatMode === rule.frequency
            ? rule.weekdays.map((d) => (d + (delta % 7) + 7) % 7)
            : [weekday(startDate)],
    });
  };
  let skipped: string[] = [];
  if (values.repeatMode !== "never") {
    try {
      skipped = expandPlannedSeries({
        ...ruleFor(form.getValues()),
        durationMinutes: 1,
      }).skippedDates;
    } catch {
      /* Field validation is shown on submit. */
    }
  }
  useFoodDirty(form.formState.isDirty);
  return (
    <Form
      form={form}
      disabled={pending}
      onSubmit={async (v, key) => {
        const at =
          plan && !copy && v.at === initial
            ? plan.scheduledAt
            : localInputToInstant(v.at, timezone);
        const repeating = v.repeatMode !== "never";
        const repeat =
          repeating &&
          (!series ||
            v.scope !== "this" ||
            [
              "repeatMode",
              "frequency",
              "interval",
              "weekdays",
              "untilDate",
            ].some(
              (field) => form.getFieldState(field as keyof typeof v).isDirty,
            ))
            ? ruleFor(v)
            : undefined;
        if (plan && copy)
          await api.copyMealPlan(
            plan.id,
            { scheduledAt: at, quantity: v.quantity },
            plan.version,
            key,
          );
        else if (plan)
          await api.rescheduleMeal(
            plan.id,
            {
              scheduledAt: at,
              quantity: v.quantity,
              repeat: repeating ? repeat : null,
              scope: v.scope,
              seriesVersion: series?.version,
            },
            plan.version,
            key,
          );
        else if (food)
          await api.scheduleMeal(
            { foodId: food.id, scheduledAt: at, quantity: v.quantity, repeat },
            key,
          );
        await invalidateFood(cache);
        onSaved(at);
      }}
    >
      <h3>{plan?.name ?? food?.name}</h3>
      <Field name="at" label="Date and time" type="datetime-local" />
      <Field
        name="quantity"
        label="Portions"
        type="number"
        min={0.001}
        max={1000}
        step="any"
      />
      {!copy && (
        <div className="form-stack" onChangeCapture={changeRule}>
          <ChoiceSelectField
            name="repeatMode"
            label="Repeat"
            onChange={(mode) => {
              changeRule();
              if (mode === "never")
                form.setValue(
                  "untilDate",
                  series?.rule.untilDate ??
                    addDays(form.getValues("at").slice(0, 10), 83),
                  { shouldDirty: true },
                );
              if (mode !== "custom") {
                form.setValue("interval", 1, { shouldDirty: true });
                form.setValue(
                  "weekdays",
                  [weekday(form.getValues("at").slice(0, 10))],
                  { shouldDirty: true },
                );
              }
            }}
            options={[
              { value: "never", label: "Doesn’t repeat" },
              { value: "daily", label: "Daily" },
              { value: "weekly", label: "Weekly" },
              { value: "custom", label: "Custom" },
            ]}
          />
          {values.repeatMode === "custom" && (
            <>
              <ChoiceSelectField
                name="frequency"
                label="Frequency"
                onChange={(frequency) => {
                  changeRule();
                  if (
                    frequency === "daily" &&
                    !form.getValues("weekdays").length
                  )
                    form.setValue(
                      "weekdays",
                      [weekday(form.getValues("at").slice(0, 10))],
                      { shouldDirty: true },
                    );
                }}
                options={[
                  { value: "daily", label: "Daily" },
                  { value: "weekly", label: "Weekly" },
                ]}
              />
              <Field
                name="interval"
                label={
                  frequency === "daily"
                    ? "Repeat every (days)"
                    : "Repeat every (weeks)"
                }
                type="number"
                min={1}
                max={52}
              />
              {frequency === "weekly" && (
                <div className="field">
                  <span>Repeat on</span>
                  <div
                    className="weekday-choices"
                    role="group"
                    aria-label="Repeat on"
                  >
                    {Array.from(
                      { length: 7 },
                      (_, i) => (preferences.weekStartsOn + i) % 7,
                    ).map((day) => (
                      <button
                        type="button"
                        className="button"
                        key={day}
                        aria-pressed={selectedDays.includes(day)}
                        onClick={() => {
                          changeRule();
                          form.setValue(
                            "weekdays",
                            selectedDays.includes(day)
                              ? selectedDays.filter((d) => d !== day)
                              : [...selectedDays, day],
                            { shouldDirty: true, shouldValidate: true },
                          );
                        }}
                      >
                        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][day]}
                      </button>
                    ))}
                  </div>
                  {form.formState.errors.weekdays && (
                    <p role="alert" className="error">
                      Choose at least one weekday.
                    </p>
                  )}
                </div>
              )}
            </>
          )}
          {values.repeatMode !== "never" && (
            <Field name="untilDate" label="Repeat through" type="date" />
          )}
          {skipped.length > 0 && (
            <p className="muted">
              Missing clock times skipped: {skipped.join(", ")}.
            </p>
          )}
        </div>
      )}
      {series && (
        <ChoiceSelectField
          name="scope"
          label="Apply changes to"
          options={[
            { value: "this", label: "This occurrence" },
            { value: "following", label: "This and following occurrences" },
            { value: "all", label: "Entire series" },
          ]}
        />
      )}
      <Submit>
        {copy ? "Copy meal" : plan ? "Save changes" : "Schedule meal"}
      </Submit>
    </Form>
  );
}

export function MealScheduler({
  context,
  onClose,
  onScheduled,
  initialFood,
}: CalendarSchedulerProps & { initialFood?: Food }) {
  const api = useMeasurementApi();
  const [selected, setSelected] = useState<Food | undefined>(initialFood);
  const [search, setSearch] = useState("");
  const q = useInfiniteQuery({
    queryKey: ["food", "schedule", search],
    queryFn: ({ pageParam }) =>
      api.getFoods({
        kind: "meal",
        search,
        archived: "false",
        limit: 20,
        cursor: pageParam,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
    enabled: !selected,
  });
  const choices = q.data?.pages.flatMap((p) => p.items) ?? [];
  if (selected)
    return (
      <FoodDialog title="Schedule meal" onClose={onClose}>
        <MealPlanForm
          food={selected}
          date={context.date}
          minute={context.minute}
          onSaved={(at) =>
            onScheduled({
              date: localDate(at, context.timezone),
              message: "Meal scheduled.",
            })
          }
        />
      </FoodDialog>
    );
  return (
    <CalendarSourcePicker
      title="Schedule meal"
      searchLabel="Search meals"
      search={search}
      onSearch={setSearch}
      loading={q.isPending}
      error={q.error}
      onRetry={() => void q.refetch()}
      choices={choices.map((f) => ({ id: f.id, title: f.name }))}
      emptyMessage={
        search
          ? "No meals match your search."
          : "No saved meals yet. Create a meal in Food first."
      }
      onSelect={(id) => setSelected(choices.find((f) => f.id === id))}
      onClose={onClose}
      onLoadMore={q.hasNextPage ? () => void q.fetchNextPage() : undefined}
      loadingMore={q.isFetchingNextPage}
    />
  );
}

export function CalendarMealScheduler(props: CalendarSchedulerProps) {
  return <MealScheduler {...props} />;
}

export function usePlannedMeals(date: string, enabled: boolean) {
  const api = useMeasurementApi();
  const {
    preferences: { timezone },
  } = useMe();
  return useQuery({
    queryKey: ["food", "plans", date, timezone],
    enabled,
    queryFn: () => api.getMealPlans(date),
  });
}
export function PlannedMeals({
  q,
  date,
  onSchedule,
  onSaved,
}: {
  date: string;
  q: ReturnType<typeof usePlannedMeals>;
  onSchedule: () => void;
  onSaved: (date: string) => void;
}) {
  const api = useMeasurementApi();
  const {
    preferences: { timezone, timeFormat },
  } = useMe();
  const pending = useFoodWritePending();
  const cache = useQueryClient();
  const confirm = useConfirm();
  const [removing, setRemoving] = useState<MealPlan | null>(null);
  const [editing, setEditing] = useState<{
    plan: MealPlan;
    logging: boolean;
    copy?: boolean;
  } | null>(null);
  const remove = useCommand({
    mutationFn: (p: MealPlan, key: string) =>
      api.removeMealPlan(p.id, p.version, key),
    onSuccess: () => invalidateFood(cache),
  });
  const plans = q.data ?? [];
  const now = new Date();
  const highlight =
    (date === localDate(now, timezone)
      ? plans.find((plan) => Date.parse(plan.scheduledAt) >= now.getTime())
      : undefined) ?? plans[0];
  const remaining = plans.filter((plan) => plan.id !== highlight?.id);
  const renderPlan = (plan: MealPlan) => (
    <li key={plan.id}>
      <div className="row between">
        <div>
          <h3>{plan.name}</h3>
          <p className="muted">
            {formatTime(plan.scheduledAt, timezone, false, timeFormat)} ·{" "}
            {plan.quantity} {plan.quantity === 1 ? "portion" : "portions"}
          </p>
        </div>
      </div>
      <div className="row wrap">
        <button
          className="button primary"
          disabled={pending || remove.isPending}
          onClick={() => setEditing({ plan, logging: true })}
        >
          Log as eaten
        </button>
        <details className="diary-plan-actions">
          <summary className="button">More actions</summary>
          <div className="row wrap">
            <button
              className="button"
              disabled={pending || remove.isPending}
              onClick={() => setEditing({ plan, logging: false })}
            >
              Reschedule
            </button>
            <button
              className="button"
              disabled={pending || remove.isPending}
              onClick={() => setEditing({ plan, logging: false, copy: true })}
            >
              Copy meal
            </button>
            <button
              className="button"
              disabled={pending || remove.isPending}
              onClick={async () => {
                if (plan.seriesId) {
                  setRemoving(plan);
                  return;
                }
                if (
                  await confirm(
                    "Remove this meal from your schedule? Your saved meal stays.",
                  )
                )
                  remove.mutate(plan);
              }}
            >
              Remove plan
            </button>
          </div>
        </details>
      </div>
    </li>
  );
  return (
    <section className="form-stack" aria-label="Planned meals">
      <div className="food-log-heading">
        <h2>{plans.length ? "Planned meals" : "Meal plan"}</h2>
        <button className="button" disabled={pending} onClick={onSchedule}>
          Schedule meal
        </button>
      </div>
      <CommandError command={remove} />
      {q.error && q.data && (
        <ErrorState error={q.error} retry={() => void q.refetch()} />
      )}
      {q.isPending ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorState error={q.error} retry={() => void q.refetch()} />
      ) : !q.data!.length ? null : (
        <ul className="food-entry-list">
          {highlight && renderPlan(highlight)}
        </ul>
      )}
      {remaining.length > 0 && (
        <details>
          <summary className="text-button">
            Other planned meals ({remaining.length})
          </summary>
          <ul className="food-entry-list">{remaining.map(renderPlan)}</ul>
        </details>
      )}
      {removing && (
        <RemoveMealPlan plan={removing} onClose={() => setRemoving(null)} />
      )}
      {editing && (
        <FoodDialog
          title={
            editing.logging
              ? "Log planned meal"
              : editing.copy
                ? "Copy planned meal"
                : "Reschedule meal"
          }
          onClose={() => setEditing(null)}
        >
          {editing.logging ? (
            <PlannedMealLog
              plan={editing.plan}
              date={date}
              onSaved={(at) => {
                setEditing(null);
                onSaved(localDate(at, timezone));
              }}
            />
          ) : (
            <MealPlanForm
              plan={editing.plan}
              copy={editing.copy}
              date={date}
              onSaved={(at) => {
                setEditing(null);
                onSaved(localDate(at, timezone));
              }}
            />
          )}
        </FoodDialog>
      )}
    </section>
  );
}

function PlannedMealLog({
  plan,
  date,
  onSaved,
}: {
  plan: MealPlan;
  date: string;
  onSaved: (at: string) => void;
}) {
  const api = useMeasurementApi();
  const q = useQuery({
    queryKey: ["food", "planned-log", plan.foodId],
    queryFn: () => api.getFood(plan.foodId),
  });
  if (q.isPending) return <Loading />;
  if (q.error && !q.data)
    return <ErrorState error={q.error} retry={() => void q.refetch()} />;
  if (q.data!.archivedAt)
    return (
      <p className="muted">
        This meal is archived. Restore it in Meals before logging this plan.
      </p>
    );
  return (
    <FoodLog
      date={date}
      initialFood={q.data!}
      plannedMeal={plan}
      onSaved={(entry) => onSaved(entry.consumedAt)}
    />
  );
}

export function RemoveMealPlan({
  plan,
  onClose,
}: {
  plan: MealPlan;
  onClose: () => void;
}) {
  const api = useMeasurementApi();
  const q = useQuery({
    queryKey: ["food", "meal-series", plan.seriesId],
    queryFn: () => api.getMealSeries(plan.seriesId!),
    enabled: !!plan.seriesId,
  });
  return (
    <FoodDialog title="Remove planned meal" onClose={onClose}>
      {q.isPending ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorState error={q.error} retry={() => void q.refetch()} />
      ) : (
        <RemoveMealPlanForm plan={plan} series={q.data!} onClose={onClose} />
      )}
    </FoodDialog>
  );
}
function RemoveMealPlanForm({
  plan,
  series,
  onClose,
}: {
  plan: MealPlan;
  series: MealSeries;
  onClose: () => void;
}) {
  const api = useMeasurementApi(),
    cache = useQueryClient();
  const pending = useFoodWritePending();
  const form = useZodForm(mealPlanScope, {
    scope: "this",
    seriesVersion: series.version,
  });
  return (
    <Form
      form={form}
      disabled={pending}
      onSubmit={async (v, key) => {
        await api.removeMealPlan(plan.id, plan.version, key, v);
        await invalidateFood(cache);
        onClose();
      }}
    >
      <p>{plan.name}</p>
      <ChoiceSelectField
        name="scope"
        label="Remove"
        options={[
          { value: "this", label: "This occurrence" },
          { value: "following", label: "This and following occurrences" },
          { value: "all", label: "Entire series" },
        ]}
      />
      <p className="muted">Your saved meal and logged food stay.</p>
      <Submit>Remove plan</Submit>
    </Form>
  );
}
