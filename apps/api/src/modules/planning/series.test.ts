import { expandPlannedSeries } from "@168hours/domain-utils";
import { expect, it } from "vitest";
import { seriesInput } from "@168hours/contracts";
import { expandSeries } from "./series.service.js";
const rule = seriesInput.parse({
  title: "Routine",
  timezone: "America/Edmonton",
  startDate: "2026-03-07",
  untilDate: "2026-03-09",
  startMinute: 150,
  durationMinutes: 60,
  frequency: "daily",
  interval: 1,
  weekdays: [1],
});
it("skips gaps, uses the first repeated time, and keeps elapsed durations", () => {
  const spring = expandSeries(rule);
  expect(spring.skippedDates).toEqual(["2026-03-08"]);
  expect(spring.occurrences.map((o) => o.startsAt)).toEqual([
    "2026-03-07T09:30:00Z",
    "2026-03-09T08:30:00Z",
  ]);
  const fall = expandSeries({
    ...rule,
    startDate: "2026-11-01",
    untilDate: "2026-11-01",
    startMinute: 90,
  });
  expect(fall.occurrences[0]).toEqual({
    date: "2026-11-01",
    startsAt: "2026-11-01T07:30:00Z",
    endsAt: "2026-11-01T08:30:00.000Z",
  });
});
it("anchors alternate weeks consistently, honors weekdays, and retains exclusions", () => {
  const result = expandSeries(
    {
      ...rule,
      startDate: "2026-09-09",
      untilDate: "2026-09-28",
      frequency: "weekly",
      interval: 2,
      weekdays: [1, 3, 5],
    },
    ["2026-09-23"],
  );
  expect(result.occurrences.map((o) => o.date)).toEqual([
    "2026-09-09",
    "2026-09-11",
    "2026-09-21",
    "2026-09-25",
  ]);
});
it("bounds recurrence and rejects duplicate weekdays", () => {
  expect(
    seriesInput.safeParse({ ...rule, untilDate: "2020-01-01" }).success,
  ).toBe(false);
  expect(seriesInput.safeParse({ ...rule, weekdays: [1, 1] }).success).toBe(
    false,
  );
});

it("all-day recurrence follows local dates through missing/repeated clock times", () => {
  for (const startDate of ["2026-03-07", "2026-10-31"]) {
    const result = expandSeries({
      ...rule,
      kind: "all_day",
      dateSpan: 2,
      startDate,
      untilDate: startDate === "2026-03-07" ? "2026-03-09" : "2026-11-02",
    });
    expect(result.occurrences).toHaveLength(3);
    expect(result.skippedDates).toEqual([]);
    expect(result.occurrences.map((o) => o.date)).toEqual(
      result.occurrences.map((o) => o.startsAt.slice(0, 10)),
    );
  }
});

it("keeps month-end and leap-day anchors in distant windows", () => {
  const monthly = {
    ...rule,
    kind: "all_day" as const,
    frequency: "monthly" as const,
    startDate: "2026-01-31",
    untilDate: null,
  };
  expect(
    expandPlannedSeries(monthly, [], {
      from: "2035-02-01",
      to: "2035-04-30",
    }).occurrences.map((o) => o.date),
  ).toEqual(["2035-03-31"]);
  expect(
    expandPlannedSeries(
      { ...monthly, frequency: "yearly", startDate: "2024-02-29" },
      [],
      { from: "2031-01-01", to: "2032-12-31" },
    ).occurrences.map((o) => o.date),
  ).toEqual(["2032-02-29"]);
});
