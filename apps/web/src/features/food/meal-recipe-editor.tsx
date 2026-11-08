"use client";
import { useContext, useId, useLayoutEffect, useRef, useState } from "react";
import { useFormContext } from "react-hook-form";
import { GripVertical, Plus, Trash2 } from "lucide-react";
import type { PreparationInput } from "@168hours/contracts";
import { useReorderList } from "@/components/ui/reorder-list";
import { Field, FormDisabledContext } from "@/components/ui/form";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { useConfirm } from "@/components/ui/confirmation-provider";

export function MealRecipeEditor({
  canDouble,
  onDouble,
}: {
  canDouble: boolean;
  onDouble: () => void;
}) {
  const form = useFormContext<PreparationInput>();
  const disabled = useContext(FormDisabledContext);
  const [steps, setSteps] = useState(() =>
    (form.getValues("recipe.steps")?.length
      ? form.getValues("recipe.steps")!
      : [form.getValues("recipe.instructions") ?? ""]
    ).map((text, id) => ({ id, text })),
  );
  const nextId = useRef(steps.length);
  const prefix = useId();
  const confirm = useConfirm();
  const error = form.formState.errors.recipe?.instructions?.message;
  function update(next: typeof steps) {
    setSteps(next);
    form.setValue(
      "recipe.steps",
      next.map((s) => s.text.trim()).filter(Boolean),
      { shouldDirty: true },
    );
    form.setValue(
      "recipe.instructions",
      next
        .map((s) => s.text.trim())
        .filter(Boolean)
        .join("\n\n") || null,
      { shouldDirty: true, shouldValidate: true },
    );
  }
  const { root, feedback, rowProps, handle } = useReorderList<
    (typeof steps)[number],
    HTMLOListElement
  >(steps, update, disabled);
  useLayoutEffect(() => {
    const list = root.current;
    if (!list) return;
    function resize() {
      list?.querySelectorAll("textarea").forEach((field) => {
        field.style.height = "0px";
        field.style.height = `${field.scrollHeight + field.offsetHeight - field.clientHeight}px`;
      });
    }
    resize();
    let width = list.getBoundingClientRect().width;
    const observer = new ResizeObserver(() => {
      const nextWidth = list.getBoundingClientRect().width;
      if (nextWidth !== width) {
        width = nextWidth;
        resize();
      }
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [root, steps]);
  return (
    <section className="food-meal-section" aria-label="Preparation">
      <div className="food-meal-section-heading">
        <h3>Preparation</h3>
      </div>
      <div className="food-preparation-yield">
        <Field
          name="recipe.yieldServings"
          label="Makes (portions)"
          type="number"
          min={1}
          max={1000}
          step="any"
        />
        <button
          type="button"
          className="button"
          disabled={disabled || !canDouble}
          onClick={onDouble}
        >
          Double batch
        </button>
      </div>
      {feedback}
      <ol ref={root} className="food-recipe-steps">
        {steps.map((step, index) => (
          <li
            key={step.id}
            {...rowProps(index)}
            className={`food-recipe-step ${rowProps(index).className ?? ""}`}
          >
            {handle(
              index,
              `step ${index + 1}`,
              <span className="food-step-grip">
                <GripVertical size={18} aria-hidden="true" />
                <span aria-hidden="true">{index + 1}</span>
              </span>,
            )}
            <div className="field">
              <textarea
                id={`${prefix}-${step.id}`}
                aria-label={`Step ${index + 1}`}
                rows={1}
                value={step.text}
                placeholder="Describe step…"
                maxLength={4000}
                disabled={disabled}
                aria-invalid={!!error}
                aria-describedby={error ? `${prefix}-error` : undefined}
                onChange={(e) =>
                  update(
                    steps.map((s) =>
                      s.id === step.id ? { ...s, text: e.target.value } : s,
                    ),
                  )
                }
              />
            </div>
            <TooltipButton
              type="button"
              className="icon-button food-step-delete"
              tooltip="Delete step"
              aria-label={`Delete step ${index + 1}`}
              disabled={disabled || (steps.length === 1 && !step.text)}
              onClick={async () => {
                if (
                  step.text.trim() &&
                  !(await confirm(`Remove step ${index + 1}?`))
                )
                  return;
                const next = steps.filter((s) => s.id !== step.id);
                const remaining = next.length
                  ? next
                  : [{ id: nextId.current++, text: "" }];
                update(remaining);
                requestAnimationFrame(() =>
                  document
                    .getElementById(
                      `${prefix}-${remaining[Math.min(index, remaining.length - 1)]?.id}`,
                    )
                    ?.focus(),
                );
              }}
            >
              <Trash2 size={18} aria-hidden="true" />
            </TooltipButton>
          </li>
        ))}
      </ol>
      {error && (
        <p id={`${prefix}-error`} className="error" role="alert">
          {error}
        </p>
      )}
      <button
        type="button"
        className="button food-add-step"
        disabled={disabled || steps.length >= 50}
        onClick={() => {
          const id = nextId.current++;
          setSteps([...steps, { id, text: "" }]);
          requestAnimationFrame(() =>
            document.getElementById(`${prefix}-${id}`)?.focus(),
          );
        }}
      >
        <Plus size={18} aria-hidden="true" />
        Add step
      </button>
    </section>
  );
}
