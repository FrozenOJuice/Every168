"use client";
import { summaryNutrients } from "@168hours/domain-utils";
import { FullNutrition } from "./full-nutrition";
import { useState, type ReactNode } from "react";
import { useWatch } from "react-hook-form";
import { useMe } from "@/features/identity/me";
import { EditorHeading, EditorBack } from "@/components/ui/editor-heading";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { NutritionDaily, NutritionGoals } from "@168hours/contracts";
import { nutritionGoalsInput } from "@168hours/contracts";
import { foodApi } from "./food-write-recovery";
import {
  Field,
  Form,
  FormBusyContext,
  Submit,
  useZodForm,
} from "@/components/ui/form";
import { ErrorState, Loading } from "@/components/ui/feedback";
import { canNavigateAway, useUnsavedChanges } from "@/lib/use-unsaved-changes";
import { invalidateFood } from "./food-shared";
import { useFoodWritePending } from "./food-write-provider";
import { number } from "@/lib/format";

const nutritionMetrics = summaryNutrients.map(
  (n) => [n.id, n.label, n.unit] as const,
);
type NutrientKey = (typeof nutritionMetrics)[number][0];
function NutritionMetrics({
  daily,
  targets,
  pending = false,
  unavailable = false,
  compact = false,
  editor,
}: {
  daily: NutritionDaily;
  targets?: Partial<Record<NutrientKey, number | null>>;
  compact?: boolean;
  pending?: boolean;
  unavailable?: boolean;
  editor?: (key: NutrientKey, label: string, unit: string) => ReactNode;
}) {
  return (
    <div className="food-progress-grid">
      {nutritionMetrics.map(([key, label, unit]) => {
        const total = daily.totals[key],
          value = daily.count === 0 ? 0 : total.value,
          target = targets?.[key];
        return (
          <article
            className={`food-nutrition-metric ${key === "calories" ? "food-calories" : ""}`}
            aria-label={label}
            key={key}
          >
            <h3>{label}</h3>
            <p className="food-consumed">
              <strong>
                {value === null ? "Unknown" : number(value)}
                {total.unknownCount > 0 && value !== null ? "+" : ""}
              </strong>{" "}
              {value !== null && <span>{unit}</span>}
            </p>
            {editor
              ? editor(key, label, unit)
              : (target != null || !compact || unavailable) && (
                  <p className="food-target-caption">
                    {target != null
                      ? `Target ${number(target)} ${unit}`
                      : pending
                        ? "Loading target…"
                        : unavailable
                          ? "Target unavailable"
                          : "Target not set"}
                  </p>
                )}
            {target != null &&
              Number.isFinite(target) &&
              target > 0 &&
              value !== null && (
                <progress
                  aria-label={`${label} consumed against target`}
                  aria-valuetext={`${number(value)} of ${number(target)} ${unit}${total.unknownCount ? ", partial known total" : ""}`}
                  max={target}
                  value={Math.min(target, value)}
                />
              )}
            {target != null &&
              Number.isFinite(target) &&
              target > 0 &&
              value !== null &&
              total.unknownCount === 0 && (
                <p className="food-target-caption">
                  {value > target
                    ? `${number(value - target)} ${unit} over target`
                    : `${number(target - value)} ${unit} remaining`}
                </p>
              )}
            {total.unknownCount > 0 && (
              <p className="food-nutrition-incomplete">
                {total.unknownCount}{" "}
                {total.unknownCount === 1 ? "entry has" : "entries have"}{" "}
                unknown {label.toLowerCase()}.{" "}
                {value !== null
                  ? "Partial known total."
                  : "No known amount recorded."}
              </p>
            )}
          </article>
        );
      })}
    </div>
  );
}

export function FoodNutrition({
  daily,
  diaryAction,
}: {
  daily: NutritionDaily;
  diaryAction?: ReactNode;
}) {
  const goals = useQuery({
    queryKey: ["food", "goals"],
    queryFn: () => foodApi.getNutritionGoals(),
  });
  return (
    <section className="food-nutrition-summary" aria-label="Daily nutrition">
      {diaryAction && (
        <div className="row between">
          <h3>Nutrition</h3>
          {diaryAction}
        </div>
      )}
      <NutritionMetrics
        compact={!!diaryAction}
        daily={daily}
        targets={goals.data}
        pending={goals.isPending}
        unavailable={!!goals.error}
      />
      <FullNutrition totals={daily.totals} empty={daily.count === 0} />
      {goals.error && (
        <ErrorState error={goals.error} retry={() => void goals.refetch()} />
      )}
    </section>
  );
}

export function NutritionGoalsEditor({
  date,
  onSaved,
  onCancel,
}: {
  date: string;
  onSaved: () => void;
  onCancel: () => void;
}) {
  const q = useQuery({
    queryKey: ["food", "goals"],
    queryFn: () => foodApi.getNutritionGoals(),
  });
  const {
    preferences: { timezone },
  } = useMe();
  const daily = useQuery({
    queryKey: ["nutrition", "daily", date, timezone],
    queryFn: () => foodApi.getNutritionDaily(date),
  });
  if (daily.error && !daily.data)
    return (
      <ErrorState error={daily.error} retry={() => void daily.refetch()} />
    );
  return q.isPending || daily.isPending ? (
    <Loading />
  ) : q.error && !q.data ? (
    <ErrorState error={q.error} retry={() => void q.refetch()} />
  ) : (
    <GoalsForm
      item={q.data!}
      daily={daily.data!}
      onSaved={onSaved}
      onCancel={onCancel}
    />
  );
}
function GoalsForm({
  item: loaded,
  daily,
  onSaved,
  onCancel,
}: {
  item: NutritionGoals;
  daily: NutritionDaily;
  onSaved: () => void;
  onCancel: () => void;
}) {
  // Keep the version opened with this draft, so background reads cannot authorize a stale overwrite.
  const [item] = useState(loaded);
  const [busy, setBusy] = useState(false);
  const form = useZodForm(nutritionGoalsInput, {
    calories: item.calories,
    proteinG: item.proteinG,
    carbsG: item.carbsG,
    fatG: item.fatG,
    fiberG: item.fiberG,
  });
  const targets = useWatch({ control: form.control });
  const cache = useQueryClient();
  const pending = useFoodWritePending();
  useUnsavedChanges(
    form.formState.isDirty || busy || pending,
    "Your unsaved nutrition targets will be discarded.",
    busy || pending,
    () => form.reset(),
  );
  return (
    <FormBusyContext.Provider value={setBusy}>
      <Form
        form={form}
        disabled={pending}
        footer={
          <>
            <button
              type="button"
              className="button"
              disabled={busy || pending}
              onClick={async () => {
                if (await canNavigateAway()) onCancel();
              }}
            >
              Cancel
            </button>
            <Submit>Save nutrition targets</Submit>
          </>
        }

        onSubmit={async (values, key) => {
          const saved = await foodApi.saveNutritionGoals(
            values,
            item.version,
            key,
          );
          cache.setQueryData(["food", "goals"], saved);
          form.reset(values);
          await invalidateFood(cache);
          onSaved();
        }}
      >
        <EditorHeading
          title="Nutrition targets"
          back={
            <EditorBack
              label="Back to Diary"
              disabled={busy || pending}
              onClick={async () => {
                if (await canNavigateAway()) onCancel();
              }}
            />
          }
        />
        <NutritionMetrics
          daily={daily}
          targets={targets}
          editor={(key, label, unit) => (
            <div className="food-target-input">
              <p className="food-target-caption">Daily target ({unit})</p>
              <Field
                name={key}
                label={`${label} (${unit})`}
                hideLabel
                type="number"
                optional
                min="0.001"
                max={100000}
                step="any"
              />
            </div>
          )}
        />
      </Form>
    </FormBusyContext.Provider>
  );
}
