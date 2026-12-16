"use client";
import { NutritionFacts } from "./nutrition-facts";
import { FoodMeasureValue } from "./food-measure-value";
import { useFoodMeasureConversion } from "./use-food-measure";
import { foodMeasureGrams } from "@168hours/domain-utils";
import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { FoodSelection } from "@168hours/contracts";
import {
  EditorBack,
  EditorFavourite,
  EditorHeading,
} from "@/components/ui/editor-heading";
import { Disclosure } from "@/components/ui/disclosure";
import { ChoiceSelect } from "@/components/ui/choice-select";
import { logNutritionPreview } from "./food-log-preview";
import type { FoodAmount } from "./food-amount";
import { Dialog } from "@/components/ui/dialog";
import { ErrorState, Loading } from "@/components/ui/feedback";
import { CommandError } from "@/lib/use-command";
import { number } from "@/lib/format";
import { foodApi as api } from "./food-write-recovery";
import { useFoodWritePending } from "./food-write-provider";
import { useFoodActions } from "./food-actions";
import { foodLibraryContext, type FoodReference } from "./food-links";
import { FoodPicker } from "./food-picker";
import { CatalogueAttribution, FoodSourceNote } from "./food-source";

export function FoodDetails({
  reference,
  date,
  onLog,
}: {
  reference: FoodReference;
  date: string;
  onLog: (selection: FoodSelection, amount: FoodAmount) => void;
}) {
  const params = useSearchParams();
  const context = foodLibraryContext(date, params);
  const back = `/food?view=foods&${context}`;
  const pending = useFoodWritePending();
  const action = useFoodActions();
  const locked = pending || action.isPending;
  const changeFoodMeasure = useFoodMeasureConversion();
  const [quantity, setQuantity] = useState<string>();
  const [portionId, setPortionId] = useState("g");
  const [adding, setAdding] = useState(false);
  const query = useQuery<FoodSelection>({
    queryKey: ["food", "details", reference.type, reference.id],
    queryFn: async () =>
      reference.type === "catalogue"
        ? { type: "catalogue", food: await api.getCatalogueFood(reference.id) }
        : { type: "owned", food: await api.getFood(reference.id) },
  });
  const selection = query.data;
  const f = selection?.food;
  const archived = selection?.type === "owned" && !!selection.food.archivedAt;
  const wrongKind =
    selection?.type === "owned" && selection.food.kind !== "food";
  const metadata = f
    ? [...new Set([f.brand, f.restaurant].filter(Boolean))].join(" · ")
    : "";
  const entered = quantity ?? String(f?.servingAmount ?? 100);
  const amount: FoodAmount = {
    quantity:
      selection?.type === "owned"
        ? Number(entered) / selection.food.servingAmount
        : Number(entered),
    ...(selection?.type === "catalogue" ? { portionId } : {}),
  };
  const preview =
    selection &&
    amount.quantity <= (selection.type === "catalogue" ? 100000 : 1000)
      ? logNutritionPreview({
          ...amount,
          ...(selection.type === "catalogue"
            ? { catalogue: selection.food }
            : { food: selection.food }),
        })
      : null;
  const selectedMeasure =
    selection?.type === "catalogue"
      ? selection.food.measures.find((m) => m.id === portionId)
      : undefined;
  const grams =
    selection?.type === "catalogue"
      ? Number(entered) *
        (foodMeasureGrams(selection.food.portions, portionId) ?? 0)
      : null;
  return (
    <section
      className="food-collection form-stack food-details"
      aria-label="Food details"
    >
      <EditorHeading
        title={wrongKind ? "Food not found" : (f?.name ?? "Food details")}
        back={
          <EditorBack label="Back to Foods" href={back} disabled={locked} />
        }
      >
        {selection && !wrongKind && (
          <EditorFavourite
            value={!!selection.food.favourite}
            disabled={locked}
            onChange={() =>
              action.mutate({ selection, operation: "favourite" })
            }
          />
        )}
      </EditorHeading>
      {query.isPending && <Loading />}
      {query.error && !query.data && (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      )}
      {query.error && query.data && (
        <div role="alert" className="form-stack">
          <p className="error">
            Couldn’t refresh this food. The loaded details are still available.
          </p>
          <button
            className="button"
            disabled={query.isFetching}
            onClick={() => void query.refetch()}
          >
            Retry refreshing food
          </button>
        </div>
      )}
      {wrongKind && <p role="alert">Choose a food from the Foods library.</p>}
      {selection && f && !wrongKind && (
        <>
          <CommandError command={action} />
          {metadata && <p className="muted food-detail-identity">{metadata}</p>}
          {archived && (
            <p className="muted">
              Archived. Restore this food to log it or add it to a meal.
            </p>
          )}
          <NutritionFacts
            label="Food nutrition"
            basis="For your amount"
            values={preview}
          >
            <div className="food-amount-controls">
              <label className="field">
                <span>Amount</span>
                <input
                  type="number"
                  autoComplete="off"
                  min="0"
                  step="any"
                  value={entered}
                  disabled={locked}
                  onChange={(e) => setQuantity(e.target.value)}
                  aria-invalid={!preview}
                />
              </label>
              {selection.type === "owned" ? (
                <FoodMeasureValue unit={f.servingUnit} />
              ) : (
                <div className="field">
                  <span className="food-measure-caption">
                    <span>Measure</span>
                    {selectedMeasure?.kind === "portion" &&
                      grams !== null &&
                      preview && (
                        <small className="muted food-measure-equivalent">
                          {number(grams)} g total
                        </small>
                      )}
                  </span>
                  <ChoiceSelect
                    label="Food measure"
                    value={portionId}
                    disabled={locked}
                    onChange={(value) => {
                      if (value === portionId) return;
                      setPortionId(value);
                      const converted = changeFoodMeasure(
                        selection.food,
                        Number(entered),
                        portionId,
                        value,
                      );
                      setQuantity(converted?.toString() ?? "");
                    }}
                    options={selection.food.measures.map((p) => ({
                      value: p.id,
                      label: p.label,
                    }))}
                  />
                </div>
              )}
            </div>
            {!preview && (
              <p className="error" role="status">
                Enter a valid amount within the supported limit.
              </p>
            )}
          </NutritionFacts>
          <div className="food-detail-actions">
            <button
              className="button primary"
              disabled={locked || archived || !preview}
              onClick={() => onLog(selection, amount)}
            >
              Log food
            </button>
            <button
              className="button"
              disabled={locked || archived || !preview}
              onClick={() => setAdding(true)}
            >
              Add to meal
            </button>
          </div>
          {selection.type === "catalogue" ? (
            <Disclosure label="Source">
              <p className="muted text-small">
                Nutrition basis: {number(f.servingAmount)} {f.servingUnit}
              </p>
              <FoodSourceNote
                source={{
                  provider: selection.food.provider,
                  release: selection.food.release,
                  code: selection.food.code,
                  name: f.name,
                  modified: false,
                }}
              />
              <CatalogueAttribution />
            </Disclosure>
          ) : (
            <>
              {selection.food.source && (
                <Disclosure label="Source">
                  <FoodSourceNote source={selection.food.source} />
                </Disclosure>
              )}
              <div className="action-row">
                <Link
                  className="button"
                  href={`/food/foods/${f.id}/edit?${context}&returnTo=details`}
                  aria-disabled={locked}
                  onClick={(e) => {
                    if (locked) e.preventDefault();
                  }}
                >
                  Edit food
                </Link>
                <button
                  className="button"
                  disabled={locked}
                  onClick={() =>
                    action.mutate({ selection, operation: "archive" })
                  }
                >
                  {archived ? "Restore" : "Archive"}
                </button>
              </div>
            </>
          )}
          {adding && (
            <FoodAddToMeal
              selection={selection}
              amount={amount}
              date={date}
              locked={locked}
              onClose={() => setAdding(false)}
            />
          )}
        </>
      )}
    </section>
  );
}
function FoodAddToMeal({
  selection,
  amount,
  date,
  locked,
  onClose,
}: {
  selection: FoodSelection;
  amount: FoodAmount;
  date: string;
  locked: boolean;
  onClose: () => void;
}) {
  const router = useRouter();
  const ingredient = new URLSearchParams(
    selection.type === "catalogue"
      ? { addCatalogue: selection.food.id }
      : { addFood: selection.food.id },
  );
  ingredient.set("addQuantity", String(amount.quantity));
  if (amount.portionId) ingredient.set("addPortion", amount.portionId);
  return (
    <Dialog title="Add to meal" busy={locked} onClose={onClose}>
      <div className="form-stack">
        <h3>{selection.food.name}</h3>
        <Link
          className="button primary"
          href={`/food/meals/new?date=${date}&${ingredient}`}
        >
          Create new meal
        </Link>
        <FoodPicker
          kind="meal"
          onChoose={(meal) => {
            if (meal.type === "owned")
              router.push(
                `/food/meals/${meal.food.id}/edit?date=${date}&${ingredient}`,
              );
          }}
        />
      </div>
    </Dialog>
  );
}
