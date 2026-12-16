import { AppError } from "../../shared/errors/app-error.js";
import {
  calendarSearchQuery,
  dateSchema,
  type CalendarSearchQuery,
} from "@168hours/contracts";
import { addDays, dayRange, daysBetween } from "@168hours/domain-utils";
import type { IdentityService } from "../identity/identity.service.js";
import type { calendarSearchRepository } from "./calendar-search.repository.js";
export function calendarSearchService(
  repo: ReturnType<typeof calendarSearchRepository>,
  identity: IdentityService,
  allowUnscheduled: boolean,
  loadSeriesRange: (
    u: string,
    from: string,
    to: string,
    filter: CalendarSearchQuery,
  ) => Promise<void>,
) {
  return {
    async search(u: string, input: CalendarSearchQuery) {
      const q = calendarSearchQuery.parse(input),
        prefs = await identity.getPreferences(u);
      if (!allowUnscheduled && q.kind === "unscheduled")
        throw new AppError(404, "NOT_FOUND", "Search type not available.");
      // Search explicit date ranges in bounded windows so an open series cannot
      // turn a broad search into an unbounded write transaction.
      let windowEnd: string | undefined;
      let previousWindow: string | undefined;
      if (q.from && q.to && ["all", "block", "all_day"].includes(q.kind)) {
        if (q.cursor?.startsWith("range:")) {
          const [, end, cursor] = q.cursor.split(":");
          if (
            !dateSchema.safeParse(end).success ||
            !end ||
            end < q.from ||
            end > q.to
          )
            throw new AppError(
              422,
              "VALIDATION_ERROR",
              "Invalid search cursor.",
            );
          q.to = end;
          q.cursor = cursor || undefined;
        }
        if (daysBetween(q.from, q.to) >= 366) {
          q.from = addDays(q.to, -365);
          previousWindow = addDays(q.from, -1);
        }
        windowEnd = q.to;
        await loadSeriesRange(u, q.from, q.to, q);
      }
      const result = await repo.search(
        u,
        q,
        q.from ? dayRange(q.from, prefs.timezone).startsAt : undefined,
        q.to ? dayRange(addDays(q.to, 1), prefs.timezone).startsAt : undefined,
        allowUnscheduled,
      );
      if (windowEnd) {
        if (result.nextCursor)
          result.nextCursor = "range:" + windowEnd + ":" + result.nextCursor;
        else if (previousWindow)
          result.nextCursor = "range:" + previousWindow + ":";
      }
      return result;
    },
  };
}
export type CalendarSearchService = ReturnType<typeof calendarSearchService>;
