import {
  seriesInput,
  type Block,
  type BlockInput,
  type CalendarItem,
  type CalendarItemInput,
  type CalendarSeries,
} from "@168hours/contracts";
import {
  addDays,
  daysBetween,
  instantToLocalInput,
} from "@168hours/domain-utils";

/** Translate changed occurrence fields into a full rule request without copying exception values into the rule. */
export function calendarRuleInput(
  series: CalendarSeries,
  source: Block | CalendarItem,
  draft: BlockInput | CalendarItemInput,
  rule: Pick<
    CalendarSeries,
    "frequency" | "interval" | "weekdays" | "untilDate"
  >,
  scope: "all" | "following",
) {
  const details = { ...seriesInput.strip().parse(series), ...rule };
  for (const key of ["title", "notes", "categoryId", "goalId"] as const)
    if (draft[key] !== source[key])
      Object.assign(details, { [key]: draft[key] });
  let delta = 0;
  if ("startsAt" in source && "startsAt" in draft) {
    const before = instantToLocalInput(source.startsAt, series.timezone);
    const after = instantToLocalInput(draft.startsAt, series.timezone);
    delta = daysBetween(before.slice(0, 10), after.slice(0, 10));
    if (before.slice(11, 16) !== after.slice(11, 16))
      details.startMinute =
        Number(after.slice(11, 13)) * 60 + Number(after.slice(14, 16));
    const duration =
      (Date.parse(draft.endsAt) - Date.parse(draft.startsAt)) / 60000;
    if (
      duration !==
      (Date.parse(source.endsAt) - Date.parse(source.startsAt)) / 60000
    )
      details.durationMinutes = duration;
  } else if ("date" in source && "date" in draft) {
    delta = daysBetween(source.date!, draft.date!);
    const span = daysBetween(draft.date!, draft.endDate!) + 1;
    if (span !== daysBetween(source.date!, source.endDate!) + 1)
      details.dateSpan = span;
  }
  details.startDate = addDays(
    scope === "all" ? series.startDate : source.occurrenceDate!,
    delta,
  );
  if (series.untilDate && rule.untilDate === series.untilDate)
    details.untilDate = addDays(series.untilDate, delta);
  if ([...rule.weekdays].sort().join() === [...series.weekdays].sort().join())
    details.weekdays = rule.weekdays.map((d) => (((d + delta) % 7) + 7) % 7);
  return seriesInput.parse(details);
}
