"use client";

import {
  useCallback,
  useContext,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useController, useFormContext } from "react-hook-form";
import { CalendarDays, Clock, X } from "lucide-react";
import { dateSchema } from "@168hours/contracts";
import { localDate, weekRange } from "@168hours/domain-utils";
import { useMe } from "@/features/identity/me";
import { SessionTimePicker } from "@/features/fitness/session-time-picker";
import { formatClockInput, formatDate } from "@/lib/format";
import { FormDisabledContext } from "@/components/ui/form";
import { CalendarDatePicker } from "./calendar-date-picker";

/** Calendar form controls share the navigation calendar and scrolling time wheels. */
export function CalendarDateField({
  name,
  label,
  timezone,
  timed = false,
  fallbackDate,
  onChange,
  optional = false,
  autoFocus = false,
}: {
  name: string;
  label: string;
  timezone: string;
  timed?: boolean;
  optional?: boolean;
  autoFocus?: boolean;
  fallbackDate?: string;
  onChange?: (value: string) => void;
}) {
  const { control, formState } = useFormContext();
  const disabled = useContext(FormDisabledContext) || formState.isSubmitting;
  const {
    field,
    fieldState: { error },
  } = useController({ name, control });
  return (
    <CalendarDateControl
      label={label}
      timezone={timezone}
      timed={timed}
      optional={optional}
      autoFocus={autoFocus}
      fallbackDate={fallbackDate}
      disabled={disabled}
      value={typeof field.value === "string" ? field.value : ""}
      error={error?.message}
      buttonRef={field.ref}
      onBlur={field.onBlur}
      onChange={(value) => {
        field.onChange(value);
        onChange?.(value);
      }}
    />
  );
}

/** Controlled version of the same date/time control for state-based domain forms. */
export function CalendarDateControl({
  label,
  timezone,
  value,
  onChange,
  timed = false,
  optional = false,
  autoFocus = false,
  fallbackDate,
  disabled = false,
  error,
  buttonRef,
  onBlur,
}: {
  label: string;
  timezone: string;
  value: string;
  onChange: (value: string) => void;
  timed?: boolean;
  optional?: boolean;
  autoFocus?: boolean;
  fallbackDate?: string;
  disabled?: boolean;
  error?: string;
  buttonRef?: (node: HTMLButtonElement | null) => void;
  onBlur?: () => void;
}) {
  const id = useId();
  const { preferences } = useMe();
  const anchor = useRef<HTMLButtonElement>(null);
  useLayoutEffect(() => {
    if (autoFocus) anchor.current?.focus({ preventScroll: true });
  }, [autoFocus]);
  const [dateOpen, setDateOpen] = useState(false);
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const [timeAnchor, setTimeAnchor] = useState<HTMLButtonElement | null>(null);
  const closeDate = useCallback(() => setDateOpen(false), []);
  const closeTime = useCallback(() => setTimeAnchor(null), []);
  const today = localDate(new Date(), timezone);
  const date = value.slice(0, 10);
  const time = timed ? value.slice(11, 16) : "";
  const pickerDate = dateSchema.safeParse(date).success
    ? date
    : fallbackDate || today;
  const errorId = error ? `${id}-error` : undefined;
  function change(next: string) {
    onChange(next);
  }
  return (
    <div className="field calendar-event-date-field">
      <label htmlFor={id}>{label}</label>
      <div
        className={timed ? "calendar-event-date-time" : "calendar-date-control"}
      >
        <button
          id={id}
          ref={(node) => {
            anchor.current = node;
            buttonRef?.(node);
          }}
          type="button"
          className="button calendar-field-trigger"
          aria-label={timed ? `${label} date` : label}
          aria-haspopup="dialog"
          aria-expanded={dateOpen && !disabled}
          data-invalid={!!error}
          aria-describedby={errorId}
          disabled={disabled}
          onBlur={onBlur}
          onClick={(event) => {
            setContainer(
              event.currentTarget.closest(
                ".calendar-plan-popover, .calendar-search-popover",
              ) ?? event.currentTarget.closest("dialog[open]"),
            );
            closeTime();
            setDateOpen(!dateOpen);
          }}
        >
          <CalendarDays size={18} aria-hidden="true" />
          {dateSchema.safeParse(date).success
            ? formatDate(date, {
                month: "short",
                day: "numeric",
                year: "numeric",
              })
            : "Choose date"}
        </button>
        {optional && value && (
          <button
            type="button"
            className="icon-button"
            aria-label={`Clear ${label.replace(" (optional)", "").toLowerCase()}`}
            disabled={disabled}
            onClick={() => {
              change("");
              closeDate();
            }}
          >
            <X size={16} aria-hidden="true" />
          </button>
        )}
        {timed && (
          <button
            type="button"
            className="button calendar-field-trigger"
            aria-label={`${label} time`}
            aria-haspopup="dialog"
            aria-expanded={!!timeAnchor && !disabled}
            data-invalid={!!error}
            aria-describedby={errorId}
            disabled={disabled}
            onBlur={onBlur}
            onClick={(event) => {
              closeDate();
              setTimeAnchor(timeAnchor ? null : event.currentTarget);
            }}
          >
            <Clock size={18} aria-hidden="true" />
            {/^\d{2}:\d{2}$/.test(time)
              ? formatClockInput(time, preferences.timeFormat)
              : "Choose time"}
          </button>
        )}
      </div>
      {error && (
        <small id={errorId} className="error" role="alert">
          {error}
        </small>
      )}
      {dateOpen && !disabled && (
        <CalendarDatePicker
          date={pickerDate}
          today={today}
          weekStart={
            weekRange(pickerDate, timezone, preferences.weekStartsOn).weekStart
          }
          view="day"
          anchor={anchor}
          portalContainer={container}
          onClose={closeDate}
          onSelect={(next) => {
            change(timed ? `${next}T${time}` : next);
            closeDate();
          }}
        />
      )}
      {timeAnchor && !disabled && (
        <SessionTimePicker
          timeFormat={preferences.timeFormat}
          label={`Choose ${label.toLowerCase()} time`}
          value={time}
          anchor={timeAnchor}
          onClose={closeTime}
          onSelect={(next) => change(`${pickerDate}T${next}`)}
        />
      )}
    </div>
  );
}

export function CalendarChoiceField({
  name,
  label,
  hideLabel = false,
  options,
  onChange,
}: {
  name: string;
  label: string;
  hideLabel?: boolean;
  options: { value: string; label: string }[];
  onChange?: (value: string) => void;
}) {
  const id = useId();
  const { control } = useFormContext();
  const { field } = useController({ name, control });
  return (
    <div
      className="calendar-event-choices"
      role="radiogroup"
      aria-labelledby={id}
    >
      <span id={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </span>
      <div>
        {options.map((option) => (
          <label key={option.value}>
            <input
              type="radio"
              name={field.name}
              value={option.value}
              checked={field.value === option.value}
              ref={option.value === options[0]?.value ? field.ref : undefined}
              onBlur={() => field.onBlur()}
              onChange={() => {
                field.onChange(option.value);
                onChange?.(option.value);
              }}
            />
            {option.label}
          </label>
        ))}
      </div>
    </div>
  );
}

export function CalendarTimeField({
  name,
  label,
}: {
  name: string;
  label: string;
}) {
  const { preferences } = useMe();
  const id = useId();
  const { control, formState } = useFormContext();
  const disabled = useContext(FormDisabledContext) || formState.isSubmitting;
  const {
    field,
    fieldState: { error },
  } = useController({ name, control });
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  const value = String(field.value ?? "");
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <button
        id={id}
        ref={(node) => field.ref(node)}
        type="button"
        className="button calendar-field-trigger"
        aria-haspopup="dialog"
        aria-expanded={!!anchor && !disabled}
        data-invalid={!!error}
        aria-describedby={error ? `${id}-error` : undefined}
        disabled={disabled}
        onBlur={() => field.onBlur()}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
      >
        <Clock size={18} aria-hidden="true" />
        {/^\d{2}:\d{2}$/.test(value)
          ? formatClockInput(value, preferences.timeFormat)
          : "Choose time"}
      </button>
      {error && (
        <small className="error" role="alert" id={`${id}-error`}>
          {error.message}
        </small>
      )}
      {anchor && !disabled && (
        <SessionTimePicker
          timeFormat={preferences.timeFormat}
          label={`Choose ${label.toLowerCase()}`}
          value={value}
          anchor={anchor}
          onClose={close}
          onSelect={(value) => field.onChange(value)}
        />
      )}
    </div>
  );
}

export function CalendarEditorSection({
  title,
  children,
  enabled = true,
}: {
  title: string;
  children: ReactNode;
  enabled?: boolean;
}) {
  return enabled ? (
    <section className="calendar-editor-section" aria-label={title}>
      <h3>{title}</h3>
      {children}
    </section>
  ) : (
    children
  );
}

export function CalendarEditorDisclosure({
  title,
  children,
  initiallyOpen = false,
  className,
}: {
  title: string;
  children: ReactNode;
  initiallyOpen?: boolean;
  className: string;
}) {
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <details
      className={className}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary>{title}</summary>
      {children}
    </details>
  );
}
