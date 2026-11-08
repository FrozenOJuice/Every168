"use client";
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
import { Dialog } from "@/components/ui/dialog";
import { ErrorState, Loading } from "@/components/ui/feedback";
import { CommandError } from "@/lib/use-command";
import { number } from "@/lib/format";
import { foodApi as api } from "./food-write-recovery";
import { useFoodWritePending } from "./food-write-provider";
import { useFoodActions } from "./food-actions";
import { foodLibraryContext, type FoodReference } from "./food-links";
import { FoodPicker } from "./food-picker";
import { nutrients } from "./food-shared";
import { CatalogueAttribution, FoodSourceNote } from "./food-source";

export function FoodDetails({
  reference,
  date,
  onLog,
}: {
  reference: FoodReference;
  date: string;
  onLog: (selection: FoodSelection) => void;
}) {
  const params = useSearchParams();
  const context = foodLibraryContext(date, params);
  const back = `/food?view=foods&${context}`;
  const pending = useFoodWritePending();
  const action = useFoodActions();
  const locked = pending || action.isPending;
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
          {metadata && <p className="muted">{metadata}</p>}
          {archived && (
            <p className="muted">
              Archived. Restore this food to log it or add it to a meal.
            </p>
          )}
          <div className="food-detail-actions">
            <button
              className="button primary"
              disabled={locked || archived}
              onClick={() => onLog(selection)}
            >
              Log food
            </button>
            <button
              className="button"
              disabled={locked || archived}
              onClick={() => setAdding(true)}
            >
              Add to meal
            </button>
          </div>
          <section className="form-stack" aria-label="Food nutrition">
            <div className="section-heading food-detail-section-heading">
              <h3>Nutrition</h3>
              <span className="muted">
                Per {number(f.servingAmount)} {f.servingUnit}
              </span>
            </div>
            <dl className="food-detail-nutrition">
              {nutrients.map(([key, label, unit]) => (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>
                    {f[key] === null ? "Unknown" : `${number(f[key])} ${unit}`}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
          {selection.type === "catalogue" &&
            selection.food.portions.length > 0 && (
              <section className="form-stack" aria-label="Serving sizes">
                <h3>Serving sizes</h3>
                <dl className="food-detail-portions">
                  {selection.food.portions.map((portion) => (
                    <div key={portion.id}>
                      <dt>{portion.label}</dt>
                      <dd>{number(portion.grams)} g</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
          {selection.type === "catalogue" ? (
            <div className="form-stack">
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
            </div>
          ) : (
            <>
              <FoodSourceNote source={selection.food.source} />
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
  date,
  locked,
  onClose,
}: {
  selection: FoodSelection;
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
