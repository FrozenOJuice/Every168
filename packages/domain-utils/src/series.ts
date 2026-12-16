import { addDays, daysBetween, plannedInstant, weekday } from "./time";

export type PlannedSeriesRule = {
  startDate: string;
  untilDate: string | null;
  startMinute: number;
  durationMinutes: number;
  frequency: "daily" | "weekly" | "monthly" | "yearly";
  interval: number;
  weekdays: number[];
  timezone: string;
  kind?: "timed" | "all_day";
  dateSpan?: number;
};

export function expandPlannedSeries(
  rule: PlannedSeriesRule,
  excluded: string[] = [],
  window = { from: rule.startDate, to: addDays(rule.startDate, 365) },
) {
  const occurrences: { date: string; startsAt: string; endsAt: string }[] = [];
  const skippedDates: string[] = [];
  const mondayOffset = (weekday(rule.startDate) + 6) % 7;
  const end =
    rule.untilDate && rule.untilDate < window.to ? rule.untilDate : window.to;
  const anchorMonth = Number(rule.startDate.slice(5, 7));
  const anchorYear = Number(rule.startDate.slice(0, 4));
  const exclusions = new Set(excluded);
  const from = window.from > rule.startDate ? window.from : rule.startDate;
  const windowDays = daysBetween(from, end);
  for (let offset = 0; offset <= windowDays; offset++) {
    const date = addDays(from, offset);
    const days = daysBetween(rule.startDate, date);
    const months =
      12 * (Number(date.slice(0, 4)) - anchorYear) +
      Number(date.slice(5, 7)) -
      anchorMonth;
    const matches =
      rule.frequency === "daily"
        ? days % rule.interval === 0
        : rule.frequency === "monthly" || rule.frequency === "yearly"
          ? date.slice(8) === rule.startDate.slice(8) &&
            months %
              (rule.interval * (rule.frequency === "yearly" ? 12 : 1)) ===
              0
          : Math.floor((days + mondayOffset) / 7) % rule.interval === 0 &&
            rule.weekdays.includes(weekday(date));
    if (!matches || exclusions.has(date)) continue;
    const startsAt =
      rule.kind === "all_day"
        ? `${date}T00:00:00.000Z`
        : plannedInstant(date, rule.startMinute, rule.timezone);
    if (!startsAt) {
      skippedDates.push(date);
      continue;
    }
    occurrences.push({
      date,
      startsAt,
      endsAt: new Date(
        Date.parse(startsAt) + rule.durationMinutes * 60000,
      ).toISOString(),
    });
  }
  return { occurrences, skippedDates };
}
