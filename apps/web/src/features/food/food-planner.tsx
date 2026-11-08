"use client";
import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ChevronLeft,
  ChevronRight,
  Pencil,
  Copy,
  Trash2,
  Plus,
} from "lucide-react";
import type { MealPlan } from "@168hours/contracts";
import { addDays, localDate, weekRange } from "@168hours/domain-utils";
import { useMe } from "@/features/identity/me";
import { useConfirm } from "@/components/ui/confirmation-provider";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { Disclosure } from "@/components/ui/disclosure";
import { Loading, ErrorState } from "@/components/ui/feedback";
import { formatDate, formatTime, number } from "@/lib/format";
import { useCommand, CommandError } from "@/lib/use-command";
import { useMeasurementApi, useFoodWritePending } from "./food-write-provider";
import { FoodDialog, NutritionSummary, invalidateFood } from "./food-shared";
import { MealPlanForm, MealScheduler, RemoveMealPlan } from "./meal-scheduling";

export function FoodPlanner({
  date,
  onDate,
}: {
  date: string;
  onDate: (date: string) => void;
}) {
  const {
    preferences: { timezone, weekStartsOn, timeFormat },
  } = useMe();
  const api = useMeasurementApi();
  const pending = useFoodWritePending();
  const confirm = useConfirm();
  const [removing, setRemoving] = useState<MealPlan | null>(null);
  const cache = useQueryClient();
  const start = weekRange(date, timezone, weekStartsOn).weekStart;
  const [adding, setAdding] = useState<string | null>(null);
  const [editing, setEditing] = useState<{
    plan: MealPlan;
    copy: boolean;
  } | null>(null);
  const q = useQuery({
    queryKey: ["food", "plan-week", start, timezone, weekStartsOn],
    queryFn: () => api.getMealPlanWeek(date),
  });
  const remove = useCommand({
    mutationFn: (plan: MealPlan, key: string) =>
      api.removeMealPlan(plan.id, plan.version, key),
    onSuccess: () => invalidateFood(cache),
  });
  const today = localDate(new Date(), timezone);
  return (
    <section className="form-stack food-planner" aria-label="Meal planner">
      <div className="food-section-heading">
        <h2>Meal planner</h2>
        <div className="row">
          <button
            className="button"
            disabled={pending}
            onClick={() => onDate(today)}
          >
            This week
          </button>
          <TooltipButton
            className="icon-button"
            tooltip="Previous week"
            aria-label="Previous week"
            disabled={pending}
            onClick={() => onDate(addDays(date, -7))}
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </TooltipButton>
          <TooltipButton
            className="icon-button"
            tooltip="Next week"
            aria-label="Next week"
            disabled={pending}
            onClick={() => onDate(addDays(date, 7))}
          >
            <ChevronRight size={18} aria-hidden="true" />
          </TooltipButton>
        </div>
      </div>
      <p className="muted">
        {formatDate(start, { month: "short", day: "numeric", year: "numeric" })}{" "}
        –{" "}
        {formatDate(addDays(start, 6), {
          month: "short",
          day: "numeric",
          year: "numeric",
        })}
      </p>
      <CommandError command={remove} />
      {q.error && <ErrorState error={q.error} retry={() => void q.refetch()} />}
      {q.isPending ? (
        <Loading />
      ) : (
        q.data && (
          <>
            <section
              className="form-stack"
              aria-label="Planned nutrition this week"
            >
              <h3>Planned this week</h3>
              <NutritionSummary totals={q.data.totals} />
              <p className="muted">
                Based on current saved meals. Only meals logged as eaten count
                toward consumed nutrition.
              </p>
            </section>
            <div className="food-planner-days">
              {q.data.days.map((day) => (
                <section
                  className="food-planner-day"
                  key={day.date}
                  aria-label={formatDate(day.date, {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}
                  data-selected={day.date === date}
                >
                  <div className="row between">
                    <h3>
                      <button
                        className="button"
                        aria-pressed={day.date === date}
                        disabled={pending}
                        onClick={() => onDate(day.date)}
                      >
                        {formatDate(day.date, {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                        })}
                      </button>
                    </h3>
                    <TooltipButton
                      className="icon-button"
                      tooltip="Schedule meal"
                      aria-label="Schedule meal"
                      disabled={pending}
                      onClick={() => setAdding(day.date)}
                    >
                      <Plus size={18} aria-hidden="true" />
                    </TooltipButton>
                  </div>
                  {day.plans.length ? (
                    <ul className="food-planner-meals">
                      {day.plans.map((plan) => (
                        <li key={plan.id}>
                          <div>
                            <h4>{plan.name}</h4>
                            <p className="muted">
                              {formatTime(
                                plan.scheduledAt,
                                timezone,
                                false,
                                timeFormat,
                              )}{" "}
                              · {number(plan.quantity)}{" "}
                              {plan.quantity === 1 ? "portion" : "portions"}
                            </p>
                            {plan.archived && (
                              <p className="muted">Archived meal</p>
                            )}
                          </div>
                          <div
                            className="row"
                            role="group"
                            aria-label={`${plan.name} actions`}
                          >
                            <TooltipButton
                              className="icon-button"
                              tooltip="Edit plan"
                              aria-label="Edit plan"
                              disabled={pending || remove.isPending}
                              onClick={() => setEditing({ plan, copy: false })}
                            >
                              <Pencil size={18} aria-hidden="true" />
                            </TooltipButton>
                            <TooltipButton
                              className="icon-button"
                              tooltip="Copy meal"
                              aria-label="Copy meal"
                              disabled={
                                pending || remove.isPending || plan.archived
                              }
                              onClick={() => setEditing({ plan, copy: true })}
                            >
                              <Copy size={18} aria-hidden="true" />
                            </TooltipButton>
                            <TooltipButton
                              className="icon-button danger"
                              tooltip="Remove plan"
                              aria-label="Remove plan"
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
                              <Trash2 size={18} aria-hidden="true" />
                            </TooltipButton>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">No meals scheduled.</p>
                  )}
                  <Disclosure label="Planned nutrition">
                    <NutritionSummary totals={day.totals} />
                  </Disclosure>
                </section>
              ))}
            </div>
          </>
        )
      )}
      {removing && (
        <RemoveMealPlan plan={removing} onClose={() => setRemoving(null)} />
      )}
      {adding && (
        <MealScheduler
          context={{ date: adding, timezone }}
          onClose={() => setAdding(null)}
          onScheduled={(result) => {
            setAdding(null);
            onDate(result.date);
          }}
        />
      )}
      {editing && (
        <FoodDialog
          title={editing.copy ? "Copy planned meal" : "Edit planned meal"}
          onClose={() => setEditing(null)}
        >
          <MealPlanForm
            plan={editing.plan}
            copy={editing.copy}
            date={date}
            onSaved={(at) => {
              setEditing(null);
              onDate(localDate(at, timezone));
            }}
          />
        </FoodDialog>
      )}
    </section>
  );
}
