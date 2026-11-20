"use client";
import { NutritionFacts } from "./nutrition-facts";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import type { Food } from "@168hours/contracts";
import {
  EditorHeading,
  EditorBack,
  EditorFavourite,
} from "@/components/ui/editor-heading";
import { ErrorState, Loading } from "@/components/ui/feedback";
import { CommandError } from "@/lib/use-command";
import { number } from "@/lib/format";
import { foodApi } from "./food-write-recovery";
import { useFoodWritePending } from "./food-write-provider";
import { useFoodActions } from "./food-actions";
import { mealLibraryContext } from "./food-links";
import { MealPhoto, mealPhotoUrl } from "./meal-photo";
import { FoodSourceNote } from "./food-source";
export function MealDetails({
  id,
  date,
  onLog,
  onSchedule,
}: {
  id: string;
  date: string;
  onLog: (food: Food) => void;
  onSchedule: (food: Food) => void;
}) {
  const params = useSearchParams(),
    context = mealLibraryContext(date, params);
  const query = useQuery({
    queryKey: ["food", "meal-details", id],
    queryFn: () => foodApi.getFood(id),
  });
  const action = useFoodActions(),
    pending = useFoodWritePending(),
    locked = pending || action.isPending;
  const f = query.data?.kind === "meal" ? query.data : undefined;
  const selection = f ? { type: "owned" as const, food: f } : undefined;
  return (
    <section
      className="food-collection form-stack food-details"
      aria-label="Meal details"
    >
      <EditorHeading
        title={f?.name ?? "Meal details"}
        back={
          <EditorBack
            label="Back to Meals"
            href={`/food?view=meals&${context}`}
            disabled={locked}
          />
        }
      >
        {f && selection && (
          <EditorFavourite
            value={f.favourite}
            disabled={locked}
            onChange={() =>
              action.mutate({ selection, operation: "favourite" })
            }
          />
        )}
      </EditorHeading>
      {query.isPending && <Loading />}
      {query.error && (
        <ErrorState error={query.error} retry={() => void query.refetch()} />
      )}
      {query.data && !f && <p role="alert">Meal not found.</p>}
      {f && selection && (
        <>
          <CommandError command={action} />
          {f.archivedAt && (
            <p className="muted">
              Archived. Restore this meal to log or schedule it.
            </p>
          )}
          <div className="food-detail-actions">
            <button
              className="button primary"
              disabled={locked || !!f.archivedAt}
              onClick={() => onLog(f)}
            >
              Log meal
            </button>
            <button
              className="button"
              disabled={locked || !!f.archivedAt}
              onClick={() => onSchedule(f)}
            >
              Schedule meal
            </button>
          </div>
          {f.hasPhoto && <MealPhoto src={mealPhotoUrl(f)} name={f.name} />}
          <NutritionFacts
            label="Meal nutrition"
            basis="Per portion"
            values={f}
          />
          <section className="form-stack" aria-label="Meal ingredients">
            <div className="section-heading food-detail-section-heading">
              <h3>Ingredients</h3>
              {f.yieldServings > 1 && (
                <span className="muted">
                  Makes {number(f.yieldServings)} portions
                </span>
              )}
            </div>
            {!f.ingredients.length && (
              <p className="muted">No foods added yet.</p>
            )}
            <ul>
              {f.ingredients.map((i, index) => (
                <li key={index}>
                  {i.name} · {number(i.quantity * i.servingAmount)}{" "}
                  {i.servingUnit}
                  <FoodSourceNote source={i.source} />
                </li>
              ))}
            </ul>
          </section>
          {!!f.recipe?.instructions && (
            <section className="form-stack" aria-label="Meal preparation">
              <h3>Preparation</h3>
              <ol className="food-instructions">
                {(f.recipe.steps ?? [f.recipe.instructions]).map(
                  (step, index) => (
                    <li key={index}>
                      {step}
                      {!!f.recipe?.stepIngredients?.[index]?.length && (
                        <p className="muted">
                          {f.ingredients
                            .filter(
                              (i) =>
                                i.key &&
                                f.recipe?.stepIngredients?.[index]?.includes(
                                  i.key,
                                ),
                            )
                            .map((i) => i.name)
                            .join(" · ")}
                        </p>
                      )}
                    </li>
                  ),
                )}
              </ol>
            </section>
          )}
          {f.notes && (
            <section className="form-stack" aria-label="Meal notes">
              <h3>Notes</h3>
              <p className="food-instructions">{f.notes}</p>
            </section>
          )}
          <div className="food-detail-actions">
            <Link
              className="button"
              href={`/food/meals/${f.id}/edit?${context}&returnTo=details`}
              aria-disabled={locked}
              onClick={(event) => {
                if (locked) event.preventDefault();
              }}
            >
              Edit meal
            </Link>
            <button
              className="button"
              disabled={locked}
              onClick={() => action.mutate({ selection, operation: "archive" })}
            >
              {f.archivedAt ? "Restore meal" : "Archive meal"}
            </button>
          </div>
        </>
      )}
    </section>
  );
}
