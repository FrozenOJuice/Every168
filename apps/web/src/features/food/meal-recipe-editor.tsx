"use client";
import { useContext, useId, useLayoutEffect, useRef, useState } from "react";
import { useFormContext } from "react-hook-form";
import { GripVertical, Plus, Trash2, Link2 } from "lucide-react";
import type { PreparationInput } from "@168hours/contracts";
import { useReorderList } from "@/components/ui/reorder-list";
import { FormDisabledContext } from "@/components/ui/form";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { useConfirm } from "@/components/ui/confirmation-provider";

export function MealRecipeEditor({
  ingredients,
}: {
  ingredients: { key: string; label: string }[];
}) {
  const form = useFormContext<PreparationInput>();
  const disabled = useContext(FormDisabledContext);
  const [steps, setSteps] = useState(() =>
    (form.getValues("recipe.steps")?.length
      ? form.getValues("recipe.steps")!
      : [form.getValues("recipe.instructions") ?? ""]
    ).map((text, id) => ({
      id,
      text,
      foods: form.getValues("recipe.stepIngredients")?.[id] ?? [],
    })),
  );
  const nextId = useRef(steps.length);
  const [linking, setLinking] = useState<number | null>(null);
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
      "recipe.stepIngredients",
      next
        .filter((s) => s.text.trim())
        .map((s) =>
          s.foods.filter((key) => ingredients.some((i) => i.key === key)),
        ),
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
        <span className="muted">Optional</span>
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
                  : [{ id: nextId.current++, text: "", foods: [] }];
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
            {ingredients.length > 0 && (
              <div className="food-step-foods">
                <button
                  type="button"
                  className="button"
                  aria-expanded={linking === step.id}
                  disabled={disabled}
                  onClick={() =>
                    setLinking(linking === step.id ? null : step.id)
                  }
                >
                  <Link2 size={16} aria-hidden="true" />{" "}
                  {step.foods.filter((key) =>
                    ingredients.some((i) => i.key === key),
                  ).length
                    ? "Linked foods"
                    : "Link foods"}
                </button>
                {linking !== step.id &&
                  step.foods.filter((key) =>
                    ingredients.some((i) => i.key === key),
                  ).length > 0 && (
                    <p className="muted">
                      {ingredients
                        .filter((i) => step.foods.includes(i.key))
                        .map((i) => i.label)
                        .join(" · ")}
                    </p>
                  )}
                {linking === step.id && (
                  <div
                    className="action-row"
                    role="group"
                    aria-label={`Foods for step ${index + 1}`}
                  >
                    {ingredients.map((ingredient) => (
                      <button
                        key={ingredient.key}
                        type="button"
                        className="button food-filter-button"
                        aria-pressed={step.foods.includes(ingredient.key)}
                        disabled={disabled}
                        onClick={() =>
                          update(
                            steps.map((s) =>
                              s.id === step.id
                                ? {
                                    ...s,
                                    foods: s.foods.includes(ingredient.key)
                                      ? s.foods.filter(
                                          (key) => key !== ingredient.key,
                                        )
                                      : [...s.foods, ingredient.key],
                                  }
                                : s,
                            ),
                          )
                        }
                      >
                        {ingredient.label}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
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
          setSteps([...steps, { id, text: "", foods: [] }]);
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
