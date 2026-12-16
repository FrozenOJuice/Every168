import type { Preferences } from "@168hours/contracts";
import {
  addDays,
  instantToLocalInput,
  zonedDateTimeFormat,
  localInputToInstant,
} from "@168hours/domain-utils";
import { z } from "zod";
export const number = (value: number, digits = 1) =>
  new Intl.NumberFormat("en", { maximumFractionDigits: digits }).format(value);
export function hours(seconds: number) {
  const minutes = Math.round(seconds / 60);
  return (
    Math.floor(minutes / 60) +
    "h " +
    String(minutes % 60).padStart(2, "0") +
    "m"
  );
}
export type TimeFormat = Preferences["timeFormat"];
/** Presentation only; local input values remain HH:mm and stored instants remain unchanged. */
export function formatClockMinute(minute: number, timeFormat: TimeFormat) {
  const hour = Math.floor(minute / 60);
  const minutes = String(minute % 60).padStart(2, "0");
  return timeFormat === "12h"
    ? `${hour % 12 || 12}:${minutes} ${hour % 24 >= 12 ? "PM" : "AM"}`
    : `${String(hour).padStart(2, "0")}:${minutes}`;
}
export function formatClockInput(value: string, timeFormat: TimeFormat) {
  return formatClockMinute(
    Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5)),
    timeFormat,
  );
}
export function formatTime(
  value: string,
  timezone: string,
  showZone = false,
  timeFormat?: TimeFormat,
) {
  return zonedDateTimeFormat(timezone, {
    hour: timeFormat === "24h" ? "2-digit" : "numeric",
    ...(timeFormat
      ? {
          hourCycle: timeFormat === "12h" ? ("h12" as const) : ("h23" as const),
        }
      : {}),
    minute: "2-digit",
    ...(showZone ? { timeZoneName: "short" as const } : {}),
  }).format(new Date(value));
}
export function formatDate(
  value: string,
  options: Intl.DateTimeFormatOptions = { month: "short", day: "numeric" },
) {
  return new Intl.DateTimeFormat("en", { ...options, timeZone: "UTC" }).format(
    new Date(value + "T12:00:00Z"),
  );
}
export function formatWeekRange(start: string) {
  const end = addDays(start, 6);
  const first = formatDate(start, { month: "long", day: "numeric" });
  const last = formatDate(end, {
    month: start.slice(0, 7) === end.slice(0, 7) ? undefined : "long",
    day: "numeric",
  });
  const title = first + "-" + last;
  const firstYear = start.slice(0, 4);
  const lastYear = end.slice(0, 4);
  const accessibleTitle =
    firstYear === lastYear
      ? title + ", " + lastYear
      : first + ", " + firstYear + "-" + last + ", " + lastYear;
  return { title, accessibleTitle };
}
export function localTimeField(
  timezone: string,
  recordedInstant?: string | null,
) {
  return z
    .string()
    .min(1, "Choose a date and time.")
    .refine((v) => {
      try {
        // A saved instant already disambiguates a repeated hour. Its caller must retain that instant when unchanged.
        if (
          recordedInstant &&
          v === instantToLocalInput(recordedInstant, timezone)
        )
          return true;
        localInputToInstant(v, timezone);
        return true;
      } catch {
        return false;
      }
    }, "Choose an unambiguous time that exists in your timezone.");
}
