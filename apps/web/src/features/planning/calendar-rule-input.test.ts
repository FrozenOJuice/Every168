import { expect, it } from "vitest";
import {
  blockInput,
  blockSchema,
  calendarItemInput,
  calendarItemSchema,
  seriesSchema,
} from "@168hours/contracts";
import { calendarRuleInput } from "./calendar-rule-input";
const record = {
  id: "00000000-0000-4000-8000-000000000001",
  version: 1,
  createdAt: "2026-09-01T00:00:00Z",
  updatedAt: "2026-09-01T00:00:00Z",
};
const series = seriesSchema.parse({
  ...record,
  title: "Rule title",
  notes: "Rule notes",
  categoryId: null,
  goalId: null,
  timezone: "UTC",
  startDate: "2026-09-07",
  untilDate: "2026-09-10",
  startMinute: 540,
  durationMinutes: 60,
  frequency: "daily",
  interval: 1,
  weekdays: [1],
  excludedDates: [],
});
const source = blockSchema.parse({
  ...record,
  title: "Exception title",
  notes: "Exception notes",
  categoryId: null,
  goalId: null,
  startsAt: "2026-09-08T10:00:00Z",
  endsAt: "2026-09-08T12:00:00Z",
  seriesId: series.id,
  occurrenceDate: "2026-09-08",
  isException: true,
});
const rule = {
  frequency: series.frequency,
  interval: 2,
  weekdays: series.weekdays,
  untilDate: series.untilDate,
};
it("keeps canonical details when an unchanged exception supplies inline rule edits", () => {
  const input = calendarRuleInput(
    { ...series, userId: record.id } as typeof series,
    source,
    blockInput.strip().parse(source),
    rule,
    "all",
  );
  expect(input).toMatchObject({
    title: "Rule title",
    notes: "Rule notes",
    startDate: "2026-09-07",
    startMinute: 540,
    durationMinutes: 60,
    interval: 2,
  });
});
it("applies explicitly changed fields and splits following rules at the logical occurrence date", () => {
  const draft = blockInput.strip().parse({
    ...source,
    title: "New title",
    startsAt: "2026-09-08T11:00:00Z",
    endsAt: "2026-09-08T12:30:00Z",
  });
  expect(
    calendarRuleInput(series, source, draft, rule, "following"),
  ).toMatchObject({
    title: "New title",
    notes: "Rule notes",
    startDate: "2026-09-08",
    startMinute: 660,
    durationMinutes: 90,
  });
});
it("uses the retained rule timezone rather than account clock labels", () => {
  const saved = {
    ...series,
    timezone: "America/Edmonton",
    startDate: "2026-11-03",
    untilDate: "2026-11-10",
  };
  const entry = {
    ...source,
    startsAt: "2026-11-03T15:30:00Z",
    endsAt: "2026-11-03T16:30:00Z",
    occurrenceDate: "2026-11-03",
  };
  const draft = blockInput.strip().parse({
    ...entry,
    startsAt: "2026-11-03T16:00:00Z",
    endsAt: "2026-11-03T17:00:00Z",
  });
  expect(
    calendarRuleInput(
      saved,
      entry,
      draft,
      { ...rule, untilDate: saved.untilDate },
      "all",
    ),
  ).toMatchObject({ timezone: "America/Edmonton", startMinute: 600 });
});
it("shifts all-day rules relatively and preserves explicitly chosen ends and weekdays", () => {
  const parent = { ...series, kind: "all_day" as const, dateSpan: 1 };
  const item = calendarItemSchema.parse({
    ...record,
    title: "Exception title",
    notes: null,
    categoryId: null,
    goalId: null,
    kind: "all_day",
    date: "2026-09-08",
    endDate: "2026-09-09",
    seriesId: series.id,
    occurrenceDate: "2026-09-08",
    isException: true,
  });
  const draft = calendarItemInput.strip().parse({
    ...item,
    date: "2026-09-09",
    endDate: "2026-09-11",
  });
  expect(calendarRuleInput(parent, item, draft, rule, "all")).toMatchObject({
    startDate: "2026-09-08",
    untilDate: "2026-09-11",
    dateSpan: 3,
    weekdays: [2],
  });
  expect(
    calendarRuleInput(
      parent,
      item,
      draft,
      { ...rule, untilDate: "2026-09-12", weekdays: [5] },
      "all",
    ),
  ).toMatchObject({ untilDate: "2026-09-12", weekdays: [5] });
});
