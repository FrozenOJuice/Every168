"use client";
import { useCallback } from "react";
import { useMe } from "@/features/identity/me";
import { formatTime as time } from "@/lib/format";

export function useCalendarTime() {
  const {
    preferences: { timeFormat },
  } = useMe();
  const formatTime = useCallback(
    (value: string, timezone: string, showZone = false) =>
      time(value, timezone, showZone, timeFormat),
    [timeFormat],
  );
  return { formatTime, timeFormat };
}
