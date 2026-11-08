"use client";
import { useCallback, useContext, useId, useState } from "react";
import { useController, useFormContext } from "react-hook-form";
import { ChevronDown } from "lucide-react";
import { ContextMenu } from "./context-menu";
import { FormDisabledContext } from "./form";

export function ChoiceSelect<T extends string>({
  id,
  label,
  value,
  options,
  disabled = false,
  invalid = false,
  describedBy,
  onChange,
  onBlur,
  buttonRef,
}: {
  id?: string;
  label: string;
  value: T;
  options: { value: T; label: string }[];
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
  onChange: (value: T) => void;
  onBlur?: () => void;
  buttonRef?: (node: HTMLButtonElement | null) => void;
}) {
  const formDisabled = useContext(FormDisabledContext);
  const [anchor, setAnchor] = useState<HTMLButtonElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);
  const locked = disabled || formDisabled;
  return (
    <>
      <button
        id={id}
        ref={buttonRef}
        type="button"
        className="button choice-select-trigger"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={!!anchor && !locked}
        data-invalid={invalid}
        aria-describedby={describedBy}
        disabled={locked}
        onBlur={onBlur}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
        onKeyDown={(event) => {
          if (["ArrowDown", "ArrowUp"].includes(event.key)) {
            event.preventDefault();
            setAnchor(event.currentTarget);
          }
        }}
      >
        <span>{options.find((option) => option.value === value)?.label}</span>
        <ChevronDown size={16} aria-hidden="true" />
      </button>
      {anchor && !locked && (
        <ContextMenu
          anchor={anchor}
          x={anchor.getBoundingClientRect().left}
          y={anchor.getBoundingClientRect().bottom + 4}
          label={label}
          onClose={close}
          anchorToggles
          className="choice-select-menu"
          portalContainer={
            anchor.closest(".calendar-plan-popover") ?? undefined
          }
          actions={options.map((option) => ({
            label: option.label,
            checked: value === option.value,
            run: () => onChange(option.value),
          }))}
        />
      )}
    </>
  );
}

export function ChoiceSelectField({
  name,
  label,
  options,
  onChange,
  hideLabel = false,
}: {
  name: string;
  label: string;
  hideLabel?: boolean;
  options: { value: string; label: string }[];
  onChange?: (value: string) => void;
}) {
  const id = useId();
  const { control } = useFormContext();
  const {
    field,
    fieldState: { error },
  } = useController({ name, control });
  return (
    <div className="field">
      <label htmlFor={id} className={hideLabel ? "sr-only" : undefined}>
        {label}
      </label>
      <ChoiceSelect
        id={id}
        label={label}
        value={String(field.value ?? "")}
        options={options}
        buttonRef={field.ref}
        onBlur={field.onBlur}
        invalid={!!error}
        describedBy={error ? `${id}-error` : undefined}
        onChange={(value) => {
          field.onChange(value);
          onChange?.(value);
        }}
      />
      {error && (
        <small id={`${id}-error`} className="error" role="alert">
          {error.message}
        </small>
      )}
    </div>
  );
}
