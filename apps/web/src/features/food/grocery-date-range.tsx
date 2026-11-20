"use client";
import { useId, useRef, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { CalendarDays } from "lucide-react";
import type { GroceryGenerateInput } from "@168hours/contracts";
import { addDays, localDate, weekRange } from "@168hours/domain-utils";
import { CalendarDatePicker } from "@/features/planning/calendar-date-picker";
import { useMe } from "@/features/identity/me";
import { formatDate } from "@/lib/format";

export function GroceryDateRange({
  date,
  disabled,
}: {
  date: string;
  disabled: boolean;
}) {
  const form = useFormContext<GroceryGenerateInput>();
  const [from, to] = useWatch({ control: form.control, name: ["from", "to"] });
  const { preferences } = useMe();
  const start = weekRange(
    date,
    preferences.timezone,
    preferences.weekStartsOn,
  ).weekStart;
  const ranges = [
    { label: "Selected week", from: start, to: addDays(start, 6) },
    { label: "Next 7 days", from: date, to: addDays(date, 6) },
  ];
  const days = Math.round((Date.parse(to) - Date.parse(from)) / 86400000) + 1;
  const error = form.formState.errors.to?.message;
  const id = useId();
  return (
    <section className="food-meal-section" aria-label="Meals to include">
      <div className="food-meal-section-heading">
        <h3>Meals to include</h3>
        {!error && (
          <span className="muted">
            {days} {days === 1 ? "day" : "days"}
          </span>
        )}
      </div>
      <div className="action-row" role="group" aria-label="Meal date range">
        {ranges.map((range) => (
          <button
            key={range.label}
            type="button"
            className="button food-filter-button"
            disabled={disabled}
            aria-pressed={from === range.from && to === range.to}
            onClick={() => {
              form.setValue("from", range.from, { shouldDirty: true });
              form.setValue("to", range.to, {
                shouldDirty: true,
                shouldValidate: true,
              });
            }}
          >
            {range.label}
          </button>
        ))}
      </div>
      <div className="form-grid">
        <GroceryDate
          label="Start date"
          date={from}
          disabled={disabled}
          error={!!error}
          describedBy={error ? id : undefined}
          onChange={(value) => {
            form.setValue("from", value, { shouldDirty: true });
            if (value > to) form.setValue("to", value, { shouldDirty: true });
            void form.trigger(["from", "to"]);
          }}
        />
        <GroceryDate
          label="End date"
          date={to}
          disabled={disabled}
          error={!!error}
          describedBy={error ? id : undefined}
          onChange={(value) => {
            form.setValue("to", value, {
              shouldDirty: true,
              shouldValidate: true,
            });
          }}
        />
      </div>
      {error && (
        <p className="error" role="alert" id={id}>
          {error}
        </p>
      )}
    </section>
  );
}

function GroceryDate({
  label,
  date,
  disabled,
  error,
  describedBy,
  onChange,
}: {
  label: string;
  date: string;
  disabled: boolean;
  error: boolean;
  describedBy?: string;
  onChange: (date: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const id = useId();
  const { preferences } = useMe();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <button
        id={id}
        ref={anchor}
        type="button"
        className="button grocery-date"
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={disabled}
        data-invalid={error || undefined}
        aria-describedby={describedBy}
        onClick={() => setOpen(!open)}
      >
        <CalendarDays size={18} aria-hidden="true" />
        {formatDate(date, { month: "short", day: "numeric", year: "numeric" })}
      </button>
      {open && (
        <CalendarDatePicker
          date={date}
          today={localDate(new Date(), preferences.timezone)}
          weekStart={
            weekRange(date, preferences.timezone, preferences.weekStartsOn)
              .weekStart
          }
          view="day"
          anchor={anchor}
          onClose={() => setOpen(false)}
          onSelect={(value) => {
            onChange(value);
            setOpen(false);
          }}
        />
      )}
    </div>
  );
}
