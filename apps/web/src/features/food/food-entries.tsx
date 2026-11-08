"use client";
import { Pencil, Copy, Trash2 } from "lucide-react";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { Disclosure } from "@/components/ui/disclosure";
import { SearchField } from "@/components/ui/search-field";
import { FoodSourceNote } from "./food-source";
import { RetainedReadError } from "@/components/ui/retained-read-error";
import { useFoodWritePending } from "./food-write-provider";
import { useConfirm } from "@/components/ui/confirmation-provider";

import { useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import type { FoodEntryDetail } from "@168hours/contracts";
import { foodApi as api } from "./food-write-recovery";
import { useMe } from "@/features/identity/me";
import { useCommand, CommandError } from "@/lib/use-command";
import { localDate } from "@168hours/domain-utils";
import { number, formatTime, formatDate } from "@/lib/format";
import { Empty, ErrorState, Loading } from "@/components/ui/feedback";
import { NutritionSummary, invalidateFood } from "./food-shared";
type Actions = {
  onEdit: (e: FoodEntryDetail) => void;
  onRepeat: (e: FoodEntryDetail) => void;
};
export function FoodEntries({
  entries,
  onEdit,
  onRepeat,
  showDate = false,
}: Actions & { entries: FoodEntryDetail[]; showDate?: boolean }) {
  const confirm = useConfirm();

  const cache = useQueryClient();
  const writePending = useFoodWritePending();
  const {
    preferences: { timezone, timeFormat },
  } = useMe();
  const remove = useCommand({
    mutationFn: (e: FoodEntryDetail, key: string) =>
      api.deleteFoodEntry(e.id, e.version, key),
    onSuccess: () => invalidateFood(cache),
  });
  return (
    <>
      <CommandError command={remove} />
      <ul className="food-entry-list">
        {entries.map((e) => (
          <li key={e.id}>
            <div className="row between">
              <div>
                <h3>{e.nameSnapshot}</h3>
                <p className="food-entry-energy">
                  {e.nutrition.calories.value === null
                    ? "Calories unknown"
                    : `${number(e.nutrition.calories.value)}${e.nutrition.calories.unknownCount ? "+" : ""} kcal`}
                  {e.nutrition.calories.unknownCount > 0 &&
                  e.nutrition.calories.value !== null
                    ? " · Partial total"
                    : ""}
                </p>
                {(e.brandSnapshot || e.restaurantSnapshot) && (
                  <p className="muted">
                    {[
                      ...new Set(
                        [e.brandSnapshot, e.restaurantSnapshot].filter(Boolean),
                      ),
                    ].join(" · ")}
                  </p>
                )}
                <p className="muted">
                  {number(e.quantity)} × {e.servingAmountSnapshot}{" "}
                  {e.servingUnitSnapshot} ·{" "}
                  {showDate
                    ? `${formatDate(localDate(e.consumedAt, timezone))} · `
                    : ""}
                  {formatTime(e.consumedAt, timezone, false, timeFormat)}
                  {e.mealType !== "other" ? ` · ${e.mealType}` : ""}
                </p>
              </div>
              <div className="row">
                <TooltipButton
                  tooltip="Edit entry"
                  aria-label="Edit entry"
                  className="icon-button"
                  disabled={writePending}
                  onClick={() => onEdit(e)}
                >
                  <Pencil size={18} aria-hidden="true" />
                </TooltipButton>
                <TooltipButton
                  tooltip="Copy entry"
                  aria-label="Copy entry"
                  className="icon-button"
                  disabled={writePending}
                  onClick={() => onRepeat(e)}
                >
                  <Copy size={18} aria-hidden="true" />
                </TooltipButton>
                <TooltipButton
                  tooltip="Delete entry"
                  aria-label="Delete entry"
                  className="icon-button danger"
                  disabled={writePending || remove.isPending}
                  onClick={async () => {
                    if (
                      await confirm(`Delete ${e.nameSnapshot} from your log?`)
                    )
                      remove.mutate(e);
                  }}
                >
                  <Trash2 size={18} aria-hidden="true" />
                </TooltipButton>
              </div>
            </div>
            <Disclosure label="Recorded nutrition and portions">
              <FoodSourceNote source={e.sourceSnapshot} />
              <NutritionSummary totals={e.nutrition} />
              {e.ingredientsSnapshot.length > 0 && (
                <ul>
                  {e.ingredientsSnapshot.map((i, index) => (
                    <li key={index}>
                      {i.name} ·{" "}
                      {number(
                        (i.quantity * e.quantity) / e.yieldServingsSnapshot,
                      )}{" "}
                      × {i.servingAmount} {i.servingUnit}
                      <FoodSourceNote source={i.source} />
                    </li>
                  ))}
                </ul>
              )}
            </Disclosure>
          </li>
        ))}
      </ul>
    </>
  );
}
export function FoodDayEntries({
  entries,
  onLogMeal,
  ...actions
}: Actions & {
  entries: FoodEntryDetail[];
  onLogMeal: (type: FoodEntryDetail["mealType"]) => void;
}) {
  const pending = useFoodWritePending();
  return (
    <div className="food-meal-groups">
      {(
        [
          ["breakfast", "Breakfast"],
          ["lunch", "Lunch"],
          ["dinner", "Dinner"],
          ["snack", "Snacks"],
          ["other", "Other food & drinks"],
        ] as const
      ).map(([type, label]) => {
        const items = entries.filter((entry) => entry.mealType === type);
        if (type === "other" && !items.length) return null;
        return (
          <section className="food-meal-group" key={type} aria-label={label}>
            <div className="row between">
              <h3>{label}</h3>
              <button
                className="text-button"
                disabled={pending}
                onClick={() => onLogMeal(type)}
              >
                Log{" "}
                {type === "other"
                  ? "other food"
                  : type === "snack"
                    ? "snack"
                    : type}
              </button>
            </div>
            {items.length ? (
              <FoodEntries entries={items} {...actions} />
            ) : (
              <Empty>Nothing logged yet.</Empty>
            )}
          </section>
        );
      })}
    </div>
  );
}
export function FoodHistory(actions: Actions) {
  const [search, setSearch] = useState("");
  const q = useInfiniteQuery({
    queryKey: ["food", "history", search],
    queryFn: ({ pageParam }) =>
      api.getFoodHistory({ search, cursor: pageParam, limit: 20 }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  return (
    <section className="food-history form-stack">
      <div className="section-heading">
        <h2>Search past entries</h2>
      </div>
      <p className="muted">
        Most recently added entries first. Copy an entry to the selected day
        using its original nutrition.
      </p>
      <SearchField
        label="Search recorded foods"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
      />
      {q.isPending ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorState error={q.error} retry={() => void q.refetch()} />
      ) : (
        <FoodEntries
          {...actions}
          entries={q.data!.pages.flatMap((p) => p.items)}
          showDate
        />
      )}
      {!q.error && q.data?.pages.every((p) => !p.items.length) && (
        <Empty>
          {search.trim()
            ? "No entries match your search."
            : "No recorded food yet."}
        </Empty>
      )}
      <RetainedReadError query={q} label="food history" />
      {q.hasNextPage && !q.error && (
        <button
          className="button"
          disabled={q.isFetchingNextPage}
          onClick={() => void q.fetchNextPage()}
        >
          Older entries
        </button>
      )}
    </section>
  );
}
