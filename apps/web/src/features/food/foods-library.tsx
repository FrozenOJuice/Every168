"use client";
import { useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useInfiniteQuery } from "@tanstack/react-query";
import { Archive, Plus, Star } from "lucide-react";
import type { FoodSelection } from "@168hours/contracts";
import { ChoiceSelect } from "@/components/ui/choice-select";
import { SearchField } from "@/components/ui/search-field";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { Empty, ErrorState, Loading } from "@/components/ui/feedback";
import { RetainedReadError } from "@/components/ui/retained-read-error";
import { CommandError } from "@/lib/use-command";
import { number } from "@/lib/format";
import { foodApi as api } from "./food-write-recovery";
import { useFoodWritePending } from "./food-write-provider";
import { CatalogueAttribution } from "./food-source";
import { useFoodActions } from "./food-actions";
import { foodDetailsPath, foodLibraryContext } from "./food-links";

export function FoodsLibrary({ date }: { date: string }) {
  const params = useSearchParams();
  const context = foodLibraryContext(date, params);
  const [search, setSearch] = useState(context.get("search") ?? "");
  const [source, setSource] = useState(context.get("source") ?? "all");
  const [favourite, setFavourite] = useState(
    context.get("favourites") === "true",
  );
  const [archived, setArchived] = useState(context.get("archived") === "true");
  const pending = useFoodWritePending();
  const browsing = foodLibraryContext(
    date,
    new URLSearchParams({
      search,
      source,
      favourites: String(favourite),
      archived: String(archived),
    }),
  ).toString();
  const ownedEnabled = source !== "catalogue";
  const catalogueEnabled = source !== "custom" && !archived;
  const owned = useInfiniteQuery({
    queryKey: ["food", "foods-library", "owned", search, favourite, archived],
    initialPageParam: undefined as string | undefined,
    enabled: ownedEnabled,
    queryFn: ({ pageParam }) =>
      api.getFoods({
        kind: "food",
        search,
        favourite: favourite ? "true" : undefined,
        archived: archived ? "true" : "false",
        cursor: pageParam,
        limit: 20,
      }),
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const catalogue = useInfiniteQuery({
    queryKey: ["food", "foods-library", "catalogue", search, favourite],
    initialPageParam: 0,
    enabled: catalogueEnabled,
    queryFn: ({ pageParam }) =>
      api.searchFoodCatalogue({
        search,
        browse: "true",
        favourite: favourite ? "true" : undefined,
        offset: pageParam,
        limit: 20,
      }),
    getNextPageParam: (p) => p.nextOffset ?? undefined,
  });
  const selections: FoodSelection[] = [
    ...(ownedEnabled
      ? (owned.data?.pages
          .flatMap((p) => p.items)
          .map((food) => ({ type: "owned" as const, food })) ?? [])
      : []),
    ...(catalogueEnabled
      ? (catalogue.data?.pages
          .flatMap((p) => p.items)
          .map((food) => ({ type: "catalogue" as const, food })) ?? [])
      : []),
  ];
  const action = useFoodActions();
  const waiting =
    (ownedEnabled && owned.isPending) ||
    (catalogueEnabled && catalogue.isPending);
  const failed =
    (ownedEnabled && owned.error) || (catalogueEnabled && catalogue.error);
  const locked = pending || action.isPending;
  return (
    <section className="food-collection form-stack" aria-label="Foods library">
      <div className="section-heading food-library-heading">
        <h2>Foods</h2>
        <Link
          className="button primary"
          href={`/food/foods/new?${browsing}`}
          aria-disabled={locked}
          onClick={(event) => {
            if (locked) event.preventDefault();
          }}
        >
          <Plus size={18} aria-hidden="true" />
          Create food
        </Link>
      </div>
      <div className="food-library-filters">
        <SearchField
          label="Search foods"
          value={search}
          maxLength={100}
          onChange={(event) => setSearch(event.target.value)}
        />
        <ChoiceSelect
          label="Food source"
          value={source}
          options={[
            { value: "all", label: "All foods" },
            { value: "catalogue", label: "Catalogue" },
            { value: "custom", label: "My foods" },
          ]}
          disabled={locked}
          onChange={(value) => {
            setSource(value);
            if (value !== "custom") setArchived(false);
          }}
        />
        <button
          className="button food-filter-button"
          aria-pressed={favourite}
          disabled={locked}
          onClick={() => setFavourite(!favourite)}
        >
          <Star
            size={18}
            fill={favourite ? "currentColor" : "none"}
            aria-hidden="true"
          />
          Favourites
        </button>
        {source !== "catalogue" && (
          <button
            className="button food-filter-button"
            aria-pressed={archived}
            disabled={locked}
            onClick={() => {
              setSource("custom");
              setArchived(!archived);
            }}
          >
            <Archive size={18} aria-hidden="true" />
            Archived
          </button>
        )}
      </div>
      <CommandError command={action} />
      {ownedEnabled && owned.error && !owned.data && (
        <ErrorState error={owned.error} retry={() => void owned.refetch()} />
      )}
      {catalogueEnabled && catalogue.error && !catalogue.data && (
        <ErrorState
          error={catalogue.error}
          retry={() => void catalogue.refetch()}
        />
      )}
      {waiting && !selections.length && <Loading />}
      {!!selections.length && (
        <div className="food-library-grid foods-library-grid">
          {selections.map((selection) => (
            <FoodCard
              key={`${selection.type}:${selection.food.id}`}
              selection={selection}
              browsing={browsing}
              disabled={locked}
              onFavourite={() =>
                action.mutate({ selection, operation: "favourite" })
              }
            />
          ))}
        </div>
      )}
      {!waiting && !failed && !selections.length && (
        <Empty>
          {search.trim()
            ? "No foods match your search."
            : favourite
              ? "No favourite foods yet."
              : archived
                ? "No archived foods."
                : "No foods yet."}
        </Empty>
      )}
      {ownedEnabled && <RetainedReadError query={owned} label="your foods" />}
      {catalogueEnabled && (
        <RetainedReadError query={catalogue} label="catalogue foods" />
      )}
      <div className="action-row">
        {ownedEnabled && owned.hasNextPage && !owned.error && (
          <button
            className="button"
            disabled={owned.isFetchingNextPage}
            onClick={() => void owned.fetchNextPage()}
          >
            {owned.isFetchingNextPage ? "Loading…" : "More of my foods"}
          </button>
        )}
        {catalogueEnabled && catalogue.hasNextPage && !catalogue.error && (
          <button
            className="button"
            disabled={catalogue.isFetchingNextPage}
            onClick={() => void catalogue.fetchNextPage()}
          >
            {catalogue.isFetchingNextPage ? "Loading…" : "More catalogue foods"}
          </button>
        )}
      </div>
      {catalogueEnabled && <CatalogueAttribution />}
    </section>
  );
}
function FoodCard({
  selection,
  browsing,
  disabled,
  onFavourite,
}: {
  selection: FoodSelection;
  browsing: string;
  disabled: boolean;
  onFavourite: () => void;
}) {
  const f = selection.food;
  const archived = selection.type === "owned" && !!selection.food.archivedAt;
  const metadata = [...new Set([f.brand, f.restaurant].filter(Boolean))].join(
    " · ",
  );
  const source =
    selection.type === "catalogue"
      ? `${selection.food.provider.toUpperCase()} ${selection.food.release}`
      : "Custom food";
  return (
    <article
      className="panel form-stack foods-library-card"
      aria-label={f.name}
    >
      <div className="foods-card-heading">
        <h3>
          <Link
            className="foods-card-link"
            href={`${foodDetailsPath({ type: selection.type, id: f.id })}?${browsing}`}
            aria-disabled={disabled}
            onClick={(event) => {
              if (disabled) event.preventDefault();
            }}
          >
            {f.name}
          </Link>
        </h3>
        <TooltipButton
          type="button"
          className="icon-button food-favourite"
          tooltip={f.favourite ? "Remove from favourites" : "Add to favourites"}
          aria-label={`Favourite ${f.name}`}
          aria-pressed={!!f.favourite}
          disabled={disabled}
          onClick={onFavourite}
        >
          <Star
            size={18}
            fill={f.favourite ? "currentColor" : "none"}
            aria-hidden="true"
          />
        </TooltipButton>
      </div>
      <p className="foods-card-metadata">
        {metadata || source}
        {archived ? " · Archived" : ""}
      </p>
      <p className="foods-card-energy">
        <strong>
          {f.calories === null
            ? "Calories unknown"
            : `${number(f.calories)} kcal`}
        </strong>
        <span>
          per {number(f.servingAmount)} {f.servingUnit}
        </span>
      </p>
    </article>
  );
}
