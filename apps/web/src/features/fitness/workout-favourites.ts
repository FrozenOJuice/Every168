"use client";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import type { StrengthPlan } from "@168hours/contracts";
import { useMe } from "@/features/identity/me";
import { api } from "@/lib/api";
import { useCommand } from "@/lib/use-command";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";

const favouriteAttempt = z
  .object({
    id: z.uuid(),
    favourite: z.boolean(),
    version: z.number().int().positive(),
  })
  .strict();

/** One receipt stays mounted even if a favourites filter removes the changed card. */
export function useWorkoutFavourites() {
  const { user } = useMe();
  const cache = useQueryClient();
  const command = useCommand({
    persistence: {
      key: `168hours:workout-favourite:${user.id}`,
      parse: (value) => favouriteAttempt.parse(value),
    },
    mutationFn: (attempt: z.infer<typeof favouriteAttempt>, key: string) =>
      api.favouriteStrengthPlan(
        attempt.id,
        attempt.favourite,
        attempt.version,
        key,
      ),
    onSuccess: async (plan) => {
      cache.setQueryData(["fitness", "workout", plan.id], plan);
      await cache.invalidateQueries({ queryKey: ["fitness"] });
    },
  });
  useUnsavedChanges(
    command.isPending,
    "Confirm this workout favourite change before leaving.",
    true,
  );
  return {
    command,
    toggle: (plan: StrengthPlan) => {
      if (!command.isPending)
        command.mutate({
          id: plan.id,
          favourite: !plan.favourite,
          version: plan.version,
        });
    },
  };
}
