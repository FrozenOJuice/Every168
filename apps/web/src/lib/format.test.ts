// DST fixtures use Denver: Edmonton no longer falls back in tzdb 2026c+.
import { expect, it } from "vitest";
import {
  formatClockMinute,
  formatClockInput,
  formatTime,
  localTimeField,
} from "./format";

it("accepts unchanged recorded times in either occurrence of a repeated hour", () => {
  for (const instant of ["2026-11-01T07:30:37Z", "2026-11-01T08:30:37Z"]) {
    const field = localTimeField("America/Denver", instant);
    expect(field.safeParse("2026-11-01T01:30").success).toBe(true);
    expect(field.safeParse("2026-11-01T01:31").success).toBe(false);
  }
});

it("rejects new ambiguous or nonexistent times, including edits to a known instant", () => {
  const field = localTimeField("America/Denver");
  expect(field.safeParse("2026-11-01T01:30").success).toBe(false);
  expect(field.safeParse("2026-03-08T02:30").success).toBe(false);
  expect(
    localTimeField("America/Denver", "2026-03-08T09:30:00Z").safeParse(
      "2026-03-08T02:30",
    ).success,
  ).toBe(false);
  expect(field.safeParse("2026-03-08T03:30").success).toBe(true);
  expect(field.safeParse("").success).toBe(false);
});

it("formats Calendar midnight, noon and closing-day labels without changing local inputs", () => {
  for (const [minute, twelve, twentyFour] of [
    [0, "12:00 AM", "00:00"],
    [60, "1:00 AM", "01:00"],
    [720, "12:00 PM", "12:00"],
    [870, "2:30 PM", "14:30"],
    [1439, "11:59 PM", "23:59"],
    [1440, "12:00 AM", "24:00"],
  ] as const) {
    expect(formatClockMinute(minute, "12h")).toBe(twelve);
    expect(formatClockMinute(minute, "24h")).toBe(twentyFour);
  }
  expect(formatClockInput("00:05", "12h")).toBe("12:05 AM");
  expect(formatClockInput("12:05", "12h")).toBe("12:05 PM");
  expect(formatClockInput("14:30", "24h")).toBe("14:30");
});
it("uses the pinned account timezone for both hour cycles, including repeated times", () => {
  expect(
    formatTime("2026-11-03T06:00:00Z", "America/Edmonton", false, "24h"),
  ).toBe("00:00");
  expect(
    formatTime("2026-11-03T20:30:00Z", "America/Edmonton", false, "12h"),
  ).toBe("2:30 PM");
  expect(
    formatTime("2026-11-03T20:30:00Z", "America/Edmonton", false, "24h"),
  ).toBe("14:30");
  const first = formatTime(
    "2026-11-01T07:30:00Z",
    "America/Denver",
    true,
    "24h",
  );
  const second = formatTime(
    "2026-11-01T08:30:00Z",
    "America/Denver",
    true,
    "24h",
  );
  expect(first).toMatch(/^01:30 /);
  expect(second).toMatch(/^01:30 /);
  expect(first).not.toBe(second);
});
