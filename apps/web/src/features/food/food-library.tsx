"use client";
import { RetainedReadError } from "@/components/ui/retained-read-error";
import { useFoodWritePending } from "./food-write-provider";
import Link from "next/link";
import { Disclosure } from "@/components/ui/disclosure";
import { SearchField } from "@/components/ui/search-field";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { useState } from "react";
import { Archive, Star, BookOpen, Plus } from "lucide-react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import type { Food } from "@168hours/contracts";
import { foodApi as api } from "./food-write-recovery";
import { useCommand, CommandError } from "@/lib/use-command";
import { Empty, ErrorState, Loading } from "@/components/ui/feedback";
import { FoodSourceNote } from "./food-source";
import { MealPhoto, mealPhotoUrl } from "./meal-photo";
import { number } from "@/lib/format";
import { invalidateFood, nutrients } from "./food-shared";
export function FoodLibrary({
  onEdit,
  onLog,
  onSchedule,
  createMealHref,
}: {
  createMealHref: string;
  onEdit: (f: Food) => void;
  onLog: (f: Food) => void;
  onSchedule: (f: Food) => void;
}) {
  const [hasRecipe, setHasRecipe] = useState(false);
  const [search, setSearch] = useState(""),
    [archived, setArchived] = useState(false),
    [favourite, setFavourite] = useState(false);
  const cache = useQueryClient();
  const writePending = useFoodWritePending();
  const q = useInfiniteQuery({
    queryKey: ["food", "library", search, archived, favourite, hasRecipe],
    queryFn: ({ pageParam }) =>
      api.getFoods({
        kind: "meal",
        hasRecipe: hasRecipe ? "true" : undefined,
        search,
        archived: archived ? "true" : "false",
        favourite: favourite ? "true" : undefined,
        cursor: pageParam,
        limit: 20,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const action = useCommand({
    mutationFn: (
      { food, operation }: { food: Food; operation: "archive" | "favourite" },
      key: string,
    ) =>
      operation === "favourite"
        ? api.favouriteFood(food.id, !food.favourite, food.version, key)
        : food.archivedAt
          ? api.restoreFood(food.id, food.version, key)
          : api.archiveFood(food.id, food.version, key),
    onSuccess: () => invalidateFood(cache),
  });
  return (
    <section className="food-collection form-stack">
      <div className="fitness-section-heading food-library-heading">
        <h2>Meals</h2>
        <Link
          className="button primary"
          href={createMealHref}
          aria-disabled={writePending}
          onClick={(event) => {
            if (writePending) event.preventDefault();
          }}
        >
          <Plus size={16} aria-hidden="true" /> Create meal
        </Link>
      </div>
      <div className="food-library-filters">
        <SearchField
          className="fitness-workout-search"
          label="Search meals"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        <button
          className="button food-filter-button"
          aria-pressed={favourite}
          onClick={() => setFavourite(!favourite)}
        >
          <Star
            size={16}
            fill={favourite ? "currentColor" : "none"}
            aria-hidden="true"
          />
          Favourites
        </button>
        <button
          className="button food-filter-button"
          aria-pressed={hasRecipe}
          onClick={() => setHasRecipe(!hasRecipe)}
        >
          <BookOpen size={16} aria-hidden="true" /> Has recipe
        </button>
        <button
          className="button food-filter-button"
          aria-pressed={archived}
          onClick={() => setArchived(!archived)}
        >
          <Archive size={16} aria-hidden="true" />
          Archived
        </button>
      </div>
      <CommandError command={action} />
      {q.isPending ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorState error={q.error} retry={() => void q.refetch()} />
      ) : q.data?.pages.some((page) => page.items.length) ? (
        <div className="food-library-grid">
          {q
            .data!.pages.flatMap((p) => p.items)
            .map((f) => (
              <article className="panel form-stack" key={f.id}>
                <div className="row between">
                  <h3>{f.name}</h3>
                  <TooltipButton
                    className="icon-button food-favourite"
                    tooltip={
                      f.favourite
                        ? "Remove from favourites"
                        : "Add to favourites"
                    }
                    aria-label={`Favourite ${f.name}`}
                    aria-pressed={f.favourite}
                    disabled={writePending || action.isPending}
                    onClick={() =>
                      action.mutate({ food: f, operation: "favourite" })
                    }
                  >
                    <Star
                      size={18}
                      fill={f.favourite ? "currentColor" : "none"}
                      aria-hidden="true"
                    />
                  </TooltipButton>
                </div>
                {f.hasPhoto && (
                  <MealPhoto src={mealPhotoUrl(f)} name={f.name} />
                )}
                {f.recipe && (
                  <span className="food-kind-label">Has recipe</span>
                )}
                <p className="muted">
                  {f.recipe
                    ? `${number(f.yieldServings)} portions per batch`
                    : "1 meal"}
                </p>
                <p>
                  {f.calories === null
                    ? "Calories unknown"
                    : `${number(f.calories)} kcal per serving`}
                </p>
                <Disclosure label="Details and nutrition">
                  <FoodSourceNote source={f.source} />
                  <dl className="food-nutrients">
                    {nutrients.map(([key, label, unit]) => (
                      <div key={key}>
                        <dt>{label}</dt>
                        <dd>
                          {f[key] === null
                            ? "Unknown"
                            : `${number(f[key])} ${unit}`}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  {f.ingredients.length > 0 && (
                    <>
                      <p>
                        Ingredients for the{" "}
                        {f.recipe ? "full batch" : "whole meal"}:
                      </p>
                      <ul>
                        {f.ingredients.map((i, index) => (
                          <li key={index}>
                            {i.name} · {number(i.quantity)} × {i.servingAmount}{" "}
                            {i.servingUnit}
                            <FoodSourceNote source={i.source} />
                          </li>
                        ))}
                      </ul>
                    </>
                  )}
                  {f.notes && <p className="food-instructions">{f.notes}</p>}
                  {f.recipe?.instructions && (
                    <ol className="food-instructions">
                      {(f.recipe.steps ?? [f.recipe.instructions]).map(
                        (step, index) => (
                          <li key={index}>{step}</li>
                        ),
                      )}
                    </ol>
                  )}
                </Disclosure>
                <div className="food-card-actions food-meal-actions">
                  <button
                    className="button primary"
                    disabled={writePending || !!f.archivedAt}
                    onClick={() => onLog(f)}
                  >
                    Log meal
                  </button>
                  <button
                    className="button"
                    disabled={writePending || !!f.archivedAt}
                    onClick={() => onSchedule(f)}
                  >
                    Schedule meal
                  </button>
                  <button
                    className="button"
                    disabled={writePending}
                    onClick={() => onEdit(f)}
                  >
                    Edit
                  </button>
                  <button
                    className="button"
                    disabled={writePending || action.isPending}
                    onClick={() =>
                      action.mutate({ food: f, operation: "archive" })
                    }
                  >
                    {f.archivedAt ? "Restore" : "Archive"}
                  </button>
                </div>
              </article>
            ))}
        </div>
      ) : null}
      {!q.error && q.data?.pages.every((p) => !p.items.length) && (
        <Empty>
          {search.trim()
            ? "No meals match your search."
            : favourite || hasRecipe
              ? "No meals match your filters."
              : archived
                ? "No archived meals."
                : "No saved meals yet."}
        </Empty>
      )}
      <RetainedReadError query={q} label="meals" />
      {q.hasNextPage && !q.error && (
        <button
          className="button"
          disabled={q.isFetchingNextPage}
          onClick={() => void q.fetchNextPage()}
        >
          Load more
        </button>
      )}
    </section>
  );
}
