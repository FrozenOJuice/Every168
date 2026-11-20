"use client";
import { foodMeasureGrams } from "@168hours/domain-utils";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  idSchema,
  ingredientInput,
  type Food,
  type FoodSelection,
} from "@168hours/contracts";
import { ErrorState, Loading } from "@/components/ui/feedback";
import { canNavigateAway } from "@/lib/use-unsaved-changes";
import { foodApi } from "./food-write-recovery";
import { FoodPageFormScope } from "./food-shared";
import { mealLibraryContext } from "./food-links";
import type { FoodAmount } from "./food-amount";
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
  let amount: FoodAmount | undefined;
  if (ingredient.data && params.has("addQuantity")) {
    const selected = ingredient.data;
    const parsed = ingredientInput.safeParse(
      selected.type === "catalogue"
        ? {
            catalogueId: selected.food.id,
            quantity: Number(params.get("addQuantity")),
            portionId: params.get("addPortion") ?? "g",
          }
        : {
            foodId: selected.food.id,
            quantity: Number(params.get("addQuantity")),
          },
    );
    const selectedPortion = params.get("addPortion") ?? "g";
    if (
      !parsed.success ||
      (selected.type === "catalogue" &&
        "portionId" in parsed.data &&
        parsed.data.portionId !== "g" &&
        foodMeasureGrams(selected.food.portions, selectedPortion) === undefined)
    )
      return <p role="alert">Choose a valid ingredient amount.</p>;
    amount = {
      quantity: parsed.data.quantity,
      ...("portionId" in parsed.data
        ? { portionId: parsed.data.portionId }
        : {}),
    };
  }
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
        key={`${id}:${reference ?? ""}:${params.get("addQuantity") ?? ""}:${params.get("addPortion") ?? ""}`}
        loaded={id === "new" ? undefined : q.data}
        date={date}
        ingredient={ingredient.data}
        amount={amount}
      />
    </>
  );
}
function MealEditor({
  loaded,
  date,
  ingredient,
  amount,
}: {
  loaded?: Food;
  date: string;
  ingredient?: FoodSelection;
  amount?: FoodAmount;
}) {
  // Keep the opened revision even if a custom-food save refreshes Food queries.
  const [item] = useState(loaded);
  const [initialIngredient] = useState(ingredient);
  const router = useRouter();
  const params = useSearchParams();
  const context = mealLibraryContext(date, params);
  const details = !!item && params.get("returnTo") === "details";
  const back = details
    ? `/food/meals/${item.id}?${context}`
    : `/food?view=meals&${context}`;
  return (
    <section
      className="editor-column editor-stack food-page-editor food-meal-editor"
      aria-label={item ? "Edit meal" : "Create meal"}
    >
      <FoodPageFormScope>
        <PreparationEditor
          item={item}
          initialIngredient={initialIngredient}
          initialAmount={amount}
          backHref={back}
          backLabel={details ? "Back to meal" : "Back to Meals"}
          onSaved={() => router.push(back)}
          onCancel={async () => {
            if (await canNavigateAway()) router.push(back);
          }}
        />
      </FoodPageFormScope>
    </section>
  );
}
