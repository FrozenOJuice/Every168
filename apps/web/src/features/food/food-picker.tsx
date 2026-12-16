"use client";
import { useState, type ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { useInfiniteQuery } from "@tanstack/react-query";
import type { Food, FoodSelection } from "@168hours/contracts";
import { SearchField } from "@/components/ui/search-field";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { RetainedReadError } from "@/components/ui/retained-read-error";
import { Empty, Loading, ErrorState } from "@/components/ui/feedback";
import { foodApi as api } from "./food-write-recovery";
import { FoodCatalogue } from "./food-catalogue";
import { useFoodWritePending } from "./food-write-provider";
import { number } from "@/lib/format";
export function FoodPicker({
  onChoose,
  kind,
  excludeId,
  onCreateFood,
  onQuickEntry,
  ingredientPicker = false,
  onClose,
  replacingName,
  logging = false,
  shortcuts,
  searchValue,
  onSearchChange,
}: {
  logging?: boolean;
  shortcuts?: ReactNode;
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  ingredientPicker?: boolean;
  onClose?: () => void;
  replacingName?: string;
  onChoose: (food: FoodSelection) => void;
  kind?: Food["kind"];
  excludeId?: string;
  onCreateFood?: () => void;
  onQuickEntry?: () => void;
}) {
  const pending = useFoodWritePending();
  const [localSearch, setLocalSearch] = useState("");
  const search = searchValue ?? localSearch;
  const setSearch = onSearchChange ?? setLocalSearch;
  const q = useInfiniteQuery({
    queryKey: ["food", "picker", search, kind, excludeId],
    queryFn: ({ pageParam }) =>
      api.getFoods({
        search,
        kind,
        excludeId,
        archived: "false",
        cursor: pageParam,
        limit: 20,
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (p) => p.nextCursor ?? undefined,
  });
  const choices = q.data?.pages.flatMap((p) => p.items) ?? [];
  return (
    <div
      className={`form-stack${ingredientPicker ? " food-inline-picker" : ""}`}
    >
      {replacingName && (
        <p className="food-replacement-label">
          Replace <strong>{replacingName}</strong>
        </p>
      )}
      <div className="food-picker-search-row">
        <SearchField
          label={
            kind === "meal"
              ? "Find a saved meal"
              : kind === "food"
                ? "Find a food"
                : "Find food or meals"
          }
          {...(ingredientPicker ? { placeholder: "Search ingredients…" } : {})}
          maxLength={100}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.preventDefault();
          }}
        />
        {onClose && (
          <TooltipButton
            type="button"
            className="icon-button"
            tooltip="Close ingredient search"
            aria-label="Close ingredient search"
            disabled={pending}
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </TooltipButton>
        )}
      </div>
      {!search.trim() && shortcuts}
      {onCreateFood && (
        <div className="action-row">
          {onQuickEntry && (
            <button
              type="button"
              className="button"
              disabled={pending}
              onClick={onQuickEntry}
            >
              Quick entry
            </button>
          )}
          <button
            type="button"
            className="button"
            disabled={pending}
            onClick={onCreateFood}
          >
            <Plus size={16} aria-hidden="true" /> Create food
          </button>
        </div>
      )}
      {q.isPending ? (
        <Loading />
      ) : q.error && !q.data ? (
        <ErrorState error={q.error} retry={() => void q.refetch()} />
      ) : (
        <>
          {ingredientPicker && choices.length > 0 && (
            <h4 className="food-picker-group">Your foods and meals</h4>
          )}
          <ul className="food-picker">
            {choices.map((f) => (
              <li key={f.id}>
                <button
                  type="button"
                  className="button food-picker-choice"
                  disabled={pending || !!f.archivedAt}
                  onClick={() => onChoose({ type: "owned", food: f })}
                >
                  <span>{f.name}</span>
                  <small>
                    {[...new Set([f.brand, f.restaurant].filter(Boolean))].map(
                      (value) => `${value} · `,
                    )}
                    {number(f.servingAmount)} {f.servingUnit} ·{" "}
                    {f.kind === "meal"
                      ? f.recipe
                        ? "Meal with recipe"
                        : "Saved meal"
                      : "Custom food"}
                  </small>
                  {ingredientPicker && <Plus size={18} aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
          {choices.length === 0 &&
            !q.error &&
            !logging &&
            !ingredientPicker && (
              <Empty>
                {search.trim()
                  ? kind === "meal"
                    ? "No saved meals match your search."
                    : "No custom foods or meals match your search."
                  : kind === "meal"
                    ? "No saved meals yet."
                    : kind === "food"
                      ? "No custom foods yet."
                      : "No custom foods or meals yet."}
              </Empty>
            )}
        </>
      )}
      <RetainedReadError query={q} label="foods" />
      {q.hasNextPage && !q.error && (
        <button
          type="button"
          className="button"
          disabled={q.isFetchingNextPage}
          onClick={() => void q.fetchNextPage()}
        >
          More foods
        </button>
      )}
      {kind !== "meal" && (
        <FoodCatalogue
          emptyMessage={
            logging
              ? !q.isPending && !q.error && choices.length === 0
                ? "No foods or meals match your search."
                : null
              : undefined
          }
          compact={ingredientPicker || logging}
          selectionLabel={logging ? "Choose" : "Add"}
          search={search}
          onChoose={(food) => onChoose({ type: "catalogue", food })}
        />
      )}
    </div>
  );
}
