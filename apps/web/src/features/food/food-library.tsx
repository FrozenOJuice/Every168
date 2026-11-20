"use client";
import { RetainedReadError } from "@/components/ui/retained-read-error";
import { useFoodWritePending } from "./food-write-provider";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { mealLibraryContext } from "./food-links";
import { SearchField } from "@/components/ui/search-field";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { useState } from "react";
import { Archive, Star, BookOpen, Plus } from "lucide-react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import type { Food } from "@168hours/contracts";
import { foodApi as api } from "./food-write-recovery";
import { useCommand, CommandError } from "@/lib/use-command";
import { Empty, ErrorState, Loading } from "@/components/ui/feedback";
import { MealPhoto, mealPhotoUrl } from "./meal-photo";
import { number } from "@/lib/format";
import { invalidateFood } from "./food-shared";
export function FoodLibrary({ date }: { date: string }) {
  const params = useSearchParams();
  const context = mealLibraryContext(date, params);
  const [hasRecipe, setHasRecipe] = useState(
    context.get("hasRecipe") === "true",
  );
  const [search, setSearch] = useState(context.get("search") ?? "");
  const [archived, setArchived] = useState(context.get("archived") === "true");
  const [favourite, setFavourite] = useState(
    context.get("favourites") === "true",
  );
  const browsing = mealLibraryContext(
    date,
    new URLSearchParams({
      search,
      archived: String(archived),
      favourites: String(favourite),
      hasRecipe: String(hasRecipe),
    }),
  );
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
      { food }: { food: Food; operation: "favourite" },
      key: string,
    ) => api.favouriteFood(food.id, !food.favourite, food.version, key),
    onSuccess: () => invalidateFood(cache),
  });
  return (
    <section className="food-collection form-stack">
      <div className="fitness-section-heading food-library-heading">
        <h2>Meals</h2>
        <Link
          className="button primary"
          href={`/food/meals/new?${browsing}`}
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
              <article
                className="panel form-stack foods-library-card"
                key={f.id}
                aria-label={f.name}
              >
                <div className="foods-card-heading">
                  <h3>
                    <Link
                      className="foods-card-link"
                      href={`/food/meals/${f.id}?${browsing}`}
                      aria-disabled={writePending || action.isPending}
                      onClick={(event) => {
                        if (writePending || action.isPending)
                          event.preventDefault();
                      }}
                    >
                      {f.name}
                    </Link>
                  </h3>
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
                <p className="foods-card-metadata">
                  {f.ingredients.length}{" "}
                  {f.ingredients.length === 1 ? "ingredient" : "ingredients"}
                  {f.recipe ? " · Recipe" : ""}
                  {f.yieldServings > 1
                    ? ` · Makes ${number(f.yieldServings)} portions`
                    : ""}
                  {f.archivedAt ? " · Archived" : ""}
                </p>
                <p className="foods-card-energy">
                  <strong>
                    {f.calories === null
                      ? "Calories unknown"
                      : `${number(f.calories)} kcal`}
                  </strong>
                  <span>per portion</span>
                </p>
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
