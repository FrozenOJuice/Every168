"use client";
import { useQuery } from "@tanstack/react-query";
import { CalendarSourceLink } from "@/features/planning/calendar-source-link";
import { api } from "@/lib/api";
import { localDate } from "@168hours/domain-utils";
import { useMe } from "@/features/identity/me";
export function GroceryBlockAction({
  blockId,
  disabled,
}: {
  blockId: string;
  disabled: boolean;
}) {
  const {
    preferences: { timezone },
  } = useMe();
  const q = useQuery({
    queryKey: ["food", "grocery-block", blockId],
    queryFn: () => api.getGroceryTripForBlock(blockId),
  });
  if (q.error)
    return (
      <button
        type="button"
        className="text-button"
        disabled={disabled || q.isFetching}
        onClick={() => void q.refetch()}
      >
        Retry grocery link
      </button>
    );
  if (!q.data) return null;
  return (
    <CalendarSourceLink
      className="button"
      href={`/food?view=groceries&date=${localDate(q.data.block.startsAt, timezone)}&groceryId=${q.data.groceryListId}`}
      aria-disabled={disabled}
      tabIndex={disabled ? -1 : undefined}
      onClick={(e) => {
        if (disabled) e.preventDefault();
      }}
    >
      Open grocery list
    </CalendarSourceLink>
  );
}
