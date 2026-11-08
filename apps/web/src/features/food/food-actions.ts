"use client";
import { useQueryClient } from "@tanstack/react-query";
import type { FoodSelection } from "@168hours/contracts";
import { useCommand } from "@/lib/use-command";
import { foodApi as api } from "./food-write-recovery";
import { invalidateFood } from "./food-shared";

export function useFoodActions() {
  const cache = useQueryClient();
  return useCommand({
    mutationFn: async (
      {
        selection,
        operation,
      }: { selection: FoodSelection; operation: "favourite" | "archive" },
      key: string,
    ) =>
      selection.type === "catalogue"
        ? api.favouriteCatalogueFood(
            selection.food.id,
            !selection.food.favourite,
            selection.food.favouriteVersion,
            key,
          )
        : operation === "favourite"
          ? api.favouriteFood(
              selection.food.id,
              !selection.food.favourite,
              selection.food.version,
              key,
            )
          : selection.food.archivedAt
            ? api.restoreFood(selection.food.id, selection.food.version, key)
            : api.archiveFood(selection.food.id, selection.food.version, key),
    onSuccess: () => invalidateFood(cache),
  });
}
