"use client";
import { useQuery } from "@tanstack/react-query";
import { Plus, Star } from "lucide-react";
import type { FoodSelection } from "@168hours/contracts";
import { foodApi as api } from "./food-write-recovery";
import { useFoodWritePending } from "./food-write-provider";
import { ErrorState } from "@/components/ui/feedback";
import { number } from "@/lib/format";
export function FoodFavourites({
  onLog,
}: {
  onLog: (food: FoodSelection) => void;
}) {
  const writePending = useFoodWritePending();
  const q = useQuery({
    queryKey: ["food", "quick-favourites"],
    queryFn: () => api.getFoods({ favourite: "true", limit: 4 }),
  });
  const catalogue = useQuery({
    queryKey: ["food", "quick-catalogue-favourites"],
    queryFn: () =>
      api.searchFoodCatalogue({ browse: "true", favourite: "true", limit: 4 }),
  });
  const choices: FoodSelection[] = [
    ...(q.data?.items ?? []).map((food) => ({ type: "owned" as const, food })),
    ...(catalogue.data?.items ?? []).map((food) => ({
      type: "catalogue" as const,
      food,
    })),
  ];
  if (!choices.length && !q.error && !catalogue.error) return null;
  return (
    <section className="food-favourites" aria-label="Quick favourites">
      <h2>
        <Star size={15} aria-hidden="true" /> Your favourites
      </h2>
      {q.error && <ErrorState error={q.error} retry={() => void q.refetch()} />}
      {catalogue.error && (
        <ErrorState
          error={catalogue.error}
          retry={() => void catalogue.refetch()}
        />
      )}
      <div>
        {choices.map((selection) => {
          const { food } = selection;
          return (
            <button
              key={selection.type + food.id}
              type="button"
              disabled={writePending}
              onClick={() => onLog(selection)}
              aria-label={`Log ${food.name}`}
            >
              <span>
                <strong>{food.name}</strong>
                <small>
                  {food.calories === null
                    ? "Calories unknown"
                    : `${number(food.calories)} kcal`}
                  {" · "}
                  {number(food.servingAmount)} {food.servingUnit}
                  {selection.type === "catalogue" &&
                    ` · ${selection.food.provider.toUpperCase()}`}
                </small>
              </span>
              <Plus size={18} aria-hidden="true" />
            </button>
          );
        })}
      </div>
    </section>
  );
}
