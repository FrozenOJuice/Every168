"use client";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { idSchema, type Food, type FoodSelection } from "@168hours/contracts";
import { ErrorState, Loading } from "@/components/ui/feedback";
import { canNavigateAway } from "@/lib/use-unsaved-changes";
import { foodApi } from "./food-write-recovery";
import { FoodPageFormScope } from "./food-shared";
import { PreparationEditor } from "./preparation-editor";

export function MealEditorPage({ id, date }: { id: string; date: string }) {
  const params = useSearchParams();
  const owned = params.get("addFood");
  const catalogue = params.get("addCatalogue");
  const reference = owned ?? catalogue;
  const referenceValid =
    !!reference &&
    idSchema.safeParse(reference).success &&
    !(owned && catalogue);
  const ingredient = useQuery<FoodSelection>({
    queryKey: [
      "food",
      "ingredient-selection",
      catalogue ? "catalogue" : "owned",
      reference,
    ],
    enabled: referenceValid,
    refetchOnWindowFocus: false,
    queryFn: async () =>
      catalogue
        ? {
            type: "catalogue",
            food: await foodApi.getCatalogueFood(reference!),
          }
        : { type: "owned", food: await foodApi.getFood(reference!) },
  });
  const q = useQuery({
    queryKey: ["food", "meal-editor", id],
    queryFn: () => foodApi.getFood(id),
    enabled: id !== "new",
    refetchOnWindowFocus: false,
  });
  if (id !== "new" && q.isPending) return <Loading />;
  if (id !== "new" && q.error && !q.data)
    return <ErrorState error={q.error} retry={() => void q.refetch()} />;
  if (id !== "new" && q.data?.kind !== "meal")
    return <p role="alert">Meal not found.</p>;
  if (reference && !referenceValid)
    return <p role="alert">Choose a valid ingredient.</p>;
  if (referenceValid && ingredient.isPending) return <Loading />;
  if (referenceValid && ingredient.error && !ingredient.data)
    return (
      <ErrorState
        error={ingredient.error}
        retry={() => void ingredient.refetch()}
      />
    );
  if (ingredient.data?.type === "owned" && ingredient.data.food.archivedAt)
    return <p role="alert">Choose an active food to add to a meal.</p>;
  if (referenceValid && q.data && q.data.ingredients.length >= 50)
    return (
      <p role="alert">
        This meal already has 50 ingredients. Open the meal and remove an
        ingredient before adding another.
      </p>
    );
  return (
    <>
      {id !== "new" && q.error && q.data && (
        <div role="alert">
          <p className="error">
            Couldn’t refresh this meal. Your draft is still available.
          </p>
          <button
            type="button"
            className="button"
            disabled={q.isFetching}
            onClick={() => void q.refetch()}
          >
            Retry refreshing meal
          </button>
        </div>
      )}
      <MealEditor
        key={`${id}:${reference ?? ""}`}
        loaded={id === "new" ? undefined : q.data}
        date={date}
        ingredient={ingredient.data}
      />
    </>
  );
}
function MealEditor({
  loaded,
  date,
  ingredient,
}: {
  loaded?: Food;
  date: string;
  ingredient?: FoodSelection;
}) {
  // Keep the opened revision even if a custom-food save refreshes Food queries.
  const [item] = useState(loaded);
  const [initialIngredient] = useState(ingredient);
  const router = useRouter();
  const back = `/food?view=meals&date=${date}`;
  return (
    <section
      className="editor-column editor-stack food-page-editor food-meal-editor"
      aria-label={item ? "Edit meal" : "Create meal"}
    >
      <FoodPageFormScope>
        <PreparationEditor
          item={item}
          initialIngredient={initialIngredient}
          backHref={back}
          onSaved={() => router.push(back)}
          onCancel={async () => {
            if (await canNavigateAway()) router.push(back);
          }}
        />
      </FoodPageFormScope>
    </section>
  );
}
