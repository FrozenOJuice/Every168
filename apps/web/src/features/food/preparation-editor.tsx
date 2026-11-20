"use client";
import { NutritionFacts } from "./nutrition-facts";
import type { FoodAmount } from "./food-amount";
import { useId, useLayoutEffect, useRef, useState } from "react";
import { Plus, Replace, Trash2 } from "lucide-react";
import { useController, useFieldArray, useWatch } from "react-hook-form";
import { useQueries, useQueryClient } from "@tanstack/react-query";
import {
  preparationInput,
  type CatalogueFood,
  type Food,
  type FoodSelection,
  type IngredientSnapshot,
} from "@168hours/contracts";
import {
  foodMeasures,
  foodMeasureGrams,
  preparationNutrients,
} from "@168hours/domain-utils";
import { nutrients } from "./food-shared";
import { Field, Form, Submit, useZodForm } from "@/components/ui/form";
import { useReorderList } from "@/components/ui/reorder-list";
import { ChoiceSelectField } from "@/components/ui/choice-select";
import { TooltipButton } from "@/components/ui/tooltip-button";
import { NotesEditor } from "@/components/ui/notes-editor";
import {
  EditorHeading,
  EditorFavourite,
  EditorBack,
} from "@/components/ui/editor-heading";
import { MealPhotoEditor, mealPhotoUrl } from "./meal-photo";
import { MealRecipeEditor } from "./meal-recipe-editor";
import { useUnsavedChanges } from "@/lib/use-unsaved-changes";
import { foodApi as api } from "./food-write-recovery";
import { useFoodWritePending } from "./food-write-provider";
import {
  FoodDefinitionWorkspace,
  invalidateFood,
  useFoodDirty,
} from "./food-shared";
import { FoodPicker } from "./food-picker";
import { FoodEditor } from "./food-editor";

export function PreparationEditor({
  item,
  onSaved,
  onCancel,
  backHref,
  backLabel = "Back to Meals",
  initialIngredient,
  initialAmount,
}: {
  item?: Food;
  initialIngredient?: FoodSelection;
  initialAmount?: FoodAmount;
  backHref?: string;
  backLabel?: string;
  onSaved: (food: Food) => void;
  onCancel?: () => void;
}) {
  const form = useZodForm(preparationInput, {
    name: item?.name ?? "",
    kind: "meal",
    ingredients: [
      ...(item?.ingredients.map((i) =>
        i.catalogueId
          ? {
              key: i.key ?? crypto.randomUUID(),
              catalogueId: i.catalogueId,
              portionId: "g",
              quantity: i.quantity * i.servingAmount,
            }
          : {
              key: i.key ?? crypto.randomUUID(),
              foodId: i.foodId!,
              quantity: i.quantity,
            },
      ) ?? []),
      ...(initialIngredient
        ? [
            initialIngredient.type === "catalogue"
              ? {
                  key: crypto.randomUUID(),
                  catalogueId: initialIngredient.food.id,
                  portionId: initialAmount?.portionId ?? "g",
                  quantity:
                    initialAmount?.quantity ??
                    initialIngredient.food.servingAmount,
                }
              : {
                  key: crypto.randomUUID(),
                  foodId: initialIngredient.food.id,
                  quantity: initialAmount?.quantity ?? 1,
                },
          ]
        : []),
    ],
    notes: item?.notes ?? null,
    recipe: item?.recipe ?? { yieldServings: 1, instructions: null },
    favourite: item?.favourite ?? false,
  });
  const { fields, append, remove, move, update } = useFieldArray({
    control: form.control,
    name: "ingredients",
  });
  const [labels, setLabels] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      [
        ...(item?.ingredients ?? []),
        ...(initialIngredient
          ? [
              {
                ...initialIngredient.food,
                foodId:
                  initialIngredient.type === "owned"
                    ? initialIngredient.food.id
                    : null,
                catalogueId:
                  initialIngredient.type === "catalogue"
                    ? initialIngredient.food.id
                    : null,
              },
            ]
          : []),
      ].map((i) => [
        i.foodId ?? i.catalogueId!,
        `${i.name} · ${i.servingAmount} ${i.servingUnit}`,
      ]),
    ),
  );
  const [units, setUnits] = useState<Record<string, string>>(() =>
    Object.fromEntries([
      ...(item?.ingredients ?? []).map((i) => [
        i.foodId ?? i.catalogueId!,
        i.servingUnit,
      ]),
      ...(initialIngredient
        ? [[initialIngredient.food.id, initialIngredient.food.servingUnit]]
        : []),
    ]),
  );
  const [names, setNames] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      [
        ...(item?.ingredients ?? []),
        ...(initialIngredient
          ? [
              {
                ...initialIngredient.food,
                foodId:
                  initialIngredient.type === "owned"
                    ? initialIngredient.food.id
                    : null,
                catalogueId:
                  initialIngredient.type === "catalogue"
                    ? initialIngredient.food.id
                    : null,
              },
            ]
          : []),
      ].map((i) => [i.foodId ?? i.catalogueId!, i.name]),
    ),
  );
  const [portions, setPortions] = useState<
    Record<string, CatalogueFood["portions"]>
  >(() =>
    initialIngredient?.type === "catalogue"
      ? { [initialIngredient.food.id]: initialIngredient.food.portions }
      : {},
  );
  const catalogueDefinitions = useQueries({
    queries: [
      ...new Set(
        item?.ingredients.flatMap((i) =>
          i.catalogueId ? [i.catalogueId] : [],
        ) ?? [],
      ),
    ].map((id) => ({
      queryKey: ["food", "catalogue-detail", id],
      queryFn: () => api.getCatalogueFood(id),
      refetchOnWindowFocus: false,
    })),
  });
  const availablePortions = {
    ...Object.fromEntries(
      catalogueDefinitions.flatMap((q) =>
        q.data ? [[q.data.id, q.data.portions]] : [],
      ),
    ),
    ...portions,
  };
  const [customEditor, setCustomEditor] = useState<{ item?: Food } | null>(
    null,
  );
  const [picker, setPicker] = useState(false);
  const [replacingId, setReplacingId] = useState<string | null>(null);
  const pickerOpener = useRef<HTMLButtonElement | null>(null);
  const [pickerVisited, setPickerVisited] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const photo = useWatch({ control: form.control, name: "photo" });
  const pickerRoot = useRef<HTMLElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  const ingredientsRoot = useRef<HTMLElement>(null);
  const ingredientValues = useWatch({
    control: form.control,
    name: "ingredients",
  });
  const yieldServings = useWatch({
    control: form.control,
    name: "recipe.yieldServings",
  });
  const [nutrition, setNutrition] = useState<
    Record<
      string,
      Pick<
        IngredientSnapshot,
        | "calories"
        | "proteinG"
        | "carbsG"
        | "fatG"
        | "fiberG"
        | "servingAmount"
        | "additionalNutrients"
      >
    >
  >(() =>
    Object.fromEntries([
      ...(item?.ingredients ?? []).map((i) => [i.foodId ?? i.catalogueId!, i]),
      ...(initialIngredient
        ? [[initialIngredient.food.id, initialIngredient.food]]
        : []),
    ]),
  );
  const preview = preparationNutrients(
    ingredientValues.map((i) => {
      const definition = nutrition[i.foodId ?? i.catalogueId!];
      const grams = i.catalogueId
        ? foodMeasureGrams(
            availablePortions[i.catalogueId] ?? [],
            i.portionId ?? "g",
          )
        : 1;
      return {
        calories: null,
        proteinG: null,
        carbsG: null,
        fatG: null,
        fiberG: null,
        ...definition,
        quantity: i.catalogueId
          ? (i.quantity * (grams ?? NaN)) / (definition?.servingAmount ?? NaN)
          : i.quantity,
      };
    }),
    yieldServings ?? 1,
  );
  const [added, setAdded] = useState("");
  useLayoutEffect(() => {
    if (picker && !customEditor)
      pickerRoot.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [picker, customEditor, replacingId]);
  useUnsavedChanges(
    photoBusy,
    "Wait for the photo to finish preparing.",
    photoBusy,
  );
  const [notesOpen, setNotesOpen] = useState(!!item?.notes);
  const favourite = useWatch({ control: form.control, name: "favourite" });
  const notes = useWatch({ control: form.control, name: "notes" });
  const cache = useQueryClient();
  const pending = useFoodWritePending();
  const [additionSaved, setAdditionSaved] = useState(false);
  useFoodDirty(
    form.formState.isDirty || (!!initialIngredient && !additionSaved),
  );
  const {
    root: ingredientListRef,
    rowProps: ingredientRowProps,
    handle: ingredientHandle,
    feedback: ingredientFeedback,
  } = useReorderList(
    fields,
    (_next, from, to) => move(from, to),
    pending || photoBusy,
  );
  const replacement = fields.find((f) => f.id === replacingId);
  const replacingName = replacement
    ? names[replacement.foodId ?? replacement.catalogueId!]
    : undefined;
  function closePicker() {
    setPicker(false);
    setReplacingId(null);
    requestAnimationFrame(() =>
      (pickerOpener.current?.isConnected
        ? pickerOpener.current
        : addButton.current
      )?.focus(),
    );
  }
  function addIngredient(selection: FoodSelection) {
    if (!replacingId && fields.length >= 50) return;
    const index = replacingId
      ? fields.findIndex((f) => f.id === replacingId)
      : fields.length;
    if (index < 0) {
      closePicker();
      return;
    }
    const f = selection.food;
    if (selection.type === "catalogue")
      setPortions((v) => ({ ...v, [f.id]: selection.food.portions }));
    setNutrition((v) => ({ ...v, [f.id]: f }));
    setUnits((v) => ({ ...v, [f.id]: f.servingUnit }));
    setNames((v) => ({ ...v, [f.id]: f.name }));
    setLabels((v) => ({
      ...v,
      [f.id]: `${f.name} · ${f.servingAmount} ${f.servingUnit}`,
    }));
    if (replacingId) setPicker(false);
    setAdded(`${f.name} added`);
    setReplacingId(null);
    const ingredient =
      selection.type === "catalogue"
        ? {
            key: replacement?.key ?? crypto.randomUUID(),
            catalogueId: f.id,
            quantity: 100,
            portionId: "g",
          }
        : {
            key: replacement?.key ?? crypto.randomUUID(),
            foodId: f.id,
            quantity: 1,
          };
    if (replacingId) update(index, ingredient);
    else append(ingredient, { shouldFocus: false });
    if (replacingId)
      requestAnimationFrame(() =>
        ingredientsRoot.current
          ?.querySelector<HTMLElement>(
            `[data-ingredient-index="${index}"] input`,
          )
          ?.focus(),
      );
  }
  return (
    <>
      <div hidden={!!customEditor} className="food-preparation-form">
        <Form
          form={form}
          disabled={pending || photoBusy}
          footer={
            onCancel ? (
              <>
                <button type="button" className="button" onClick={onCancel}>
                  Cancel
                </button>
                <Submit>{item ? "Save changes" : "Save meal"}</Submit>
              </>
            ) : undefined
          }
          onSubmit={async (values, key) => {
            const saved = await api.savePreparation(
              {
                ...values,
                recipe:
                  values.recipe?.yieldServings === 1 &&
                  !values.recipe.instructions?.trim()
                    ? null
                    : values.recipe
                      ? {
                          ...values.recipe,
                          stepIngredients: values.recipe.stepIngredients?.map(
                            (refs) =>
                              refs.filter((key) =>
                                values.ingredients.some((i) => i.key === key),
                              ),
                          ),
                        }
                      : null,
              },
              item?.id,
              item?.version,
              key,
            );
            form.reset(values);
            setAdditionSaved(true);
            await invalidateFood(cache);
            onSaved(saved);
          }}
        >
          <EditorHeading
            title={item ? "Edit meal" : "Create meal"}
            back={
              backHref ? (
                <EditorBack
                  label={backLabel}
                  href={backHref}
                  disabled={pending || photoBusy}
                />
              ) : undefined
            }
          >
            <EditorFavourite
              value={favourite}
              disabled={pending || photoBusy}
              onChange={(value) =>
                form.setValue("favourite", value, { shouldDirty: true })
              }
            />
          </EditorHeading>
          <Field name="name" label="Meal name" required />
          <MealPhotoEditor
            src={
              photo === undefined
                ? item?.hasPhoto
                  ? mealPhotoUrl(item)
                  : undefined
                : (photo ?? undefined)
            }
            onBusy={setPhotoBusy}
            onChange={(value) =>
              form.setValue("photo", value, { shouldDirty: true })
            }
          />
          <section
            ref={ingredientsRoot}
            className="food-meal-section"
            aria-label="Ingredients"
          >
            <div className="food-meal-section-heading">
              <h3>Ingredients</h3>
              <button
                ref={addButton}
                type="button"
                className="button"
                disabled={fields.length >= 50 || pending || photoBusy}
                aria-expanded={picker}
                aria-controls="meal-ingredient-picker"
                onClick={(event) => {
                  pickerOpener.current = event.currentTarget;
                  setReplacingId(null);
                  setPickerVisited(true);
                  setPicker(true);
                }}
              >
                <Plus size={18} aria-hidden="true" /> Add ingredient
              </button>
            </div>
            {pickerVisited && (
              <section
                ref={pickerRoot}
                hidden={!picker || !!customEditor}
                id="meal-ingredient-picker"
                className="food-ingredient-picker form-stack"
                aria-label={
                  replacingId ? "Replace ingredient" : "Add ingredients"
                }
              >
                <FoodPicker
                  ingredientPicker
                  onClose={closePicker}
                  replacingName={replacingName}
                  excludeId={item?.id}
                  onChoose={addIngredient}
                  onCreateFood={() => setCustomEditor({})}
                />
                {added && (
                  <p role="status" className="muted">
                    {added}
                  </p>
                )}
                <button
                  type="button"
                  className="button"
                  onClick={closePicker}
                  disabled={pending || photoBusy}
                >
                  Done adding foods
                </button>
              </section>
            )}
            {!fields.length && !picker && (
              <p className="muted">Add foods now or come back to them later.</p>
            )}
            {ingredientFeedback}
            {fields.length > 0 && (
              <div ref={ingredientListRef} className="food-ingredient-list">
                {fields.map((f, i) => (
                  <section
                    key={f.id}
                    {...ingredientRowProps(i)}
                    className={`food-ingredient ${ingredientRowProps(i).className ?? ""}`}
                    aria-label={`Ingredient ${i + 1}`}
                    data-ingredient-index={i}
                  >
                    {ingredientHandle(i, `ingredient ${i + 1}`)}
                    <div className="food-ingredient-name">
                      <h3>
                        {names[f.foodId ?? f.catalogueId!] ?? "Ingredient"}
                      </h3>
                    </div>
                    <div className="food-ingredient-amount">
                      <IngredientAmount
                        basis={
                          f.catalogueId
                            ? 1
                            : (nutrition[f.foodId!]?.servingAmount ?? 1)
                        }
                        name={`ingredients.${i}.quantity`}
                        label={
                          f.catalogueId
                            ? `Amount of ${labels[f.catalogueId] ?? "ingredient"}`
                            : `Amount of ${names[f.foodId!] ?? "ingredient"}`
                        }
                        max={f.catalogueId ? 100000 : 1000}
                      />
                      {f.catalogueId && (
                        <ChoiceSelectField
                          name={`ingredients.${i}.portionId`}
                          label={`Measure for ingredient ${i + 1}`}
                          hideLabel
                          options={foodMeasures(
                            availablePortions[f.catalogueId] ?? [],
                          ).map((p) => ({ value: p.id, label: p.label }))}
                        />
                      )}
                      {!f.catalogueId && (
                        <span className="food-ingredient-unit">
                          {units[f.foodId!] === "serving"
                            ? "portions"
                            : (units[f.foodId!] ?? "servings")}
                        </span>
                      )}
                    </div>
                    <div className="action-row">
                      <TooltipButton
                        type="button"
                        className="icon-button"
                        aria-label={`Replace ingredient ${i + 1}`}
                        tooltip="Replace ingredient"
                        aria-expanded={picker && replacingId === f.id}
                        aria-controls="meal-ingredient-picker"
                        disabled={pending || photoBusy}
                        onClick={(event) => {
                          pickerOpener.current = event.currentTarget;
                          setReplacingId(f.id);
                          setPickerVisited(true);
                          setPicker(true);
                        }}
                      >
                        <Replace size={18} aria-hidden="true" />
                      </TooltipButton>
                      <TooltipButton
                        type="button"
                        className="icon-button"
                        aria-label="Remove ingredient"
                        tooltip="Remove ingredient"
                        disabled={pending || photoBusy}
                        onClick={() => {
                          if (replacingId === f.id) closePicker();
                          form.setValue(
                            "recipe.stepIngredients",
                            form
                              .getValues("recipe.stepIngredients")
                              ?.map((refs) =>
                                refs.filter((key) => key !== f.key),
                              ),
                            { shouldDirty: true },
                          );
                          remove(i);
                        }}
                      >
                        <Trash2 size={18} aria-hidden="true" />
                      </TooltipButton>
                    </div>
                  </section>
                ))}
              </div>
            )}
            {form.formState.errors.ingredients && (
              <p className="error" role="alert">
                Use up to 50 ingredients with positive amounts.
              </p>
            )}
          </section>
          <NutritionFacts
            label="Nutrition preview"
            basis="Per portion"
            values={preview}
          >
            <div className="food-preparation-yield">
              <Field
                name="recipe.yieldServings"
                label="Makes (portions)"
                type="number"
                min={1}
                max={1000}
                step="any"
              />
            </div>
            {ingredientValues.length > 0 &&
              nutrients.some(([key]) => preview[key] === null) && (
                <p className="muted">
                  Some ingredients have incomplete nutrition.
                </p>
              )}
          </NutritionFacts>
          <MealRecipeEditor
            ingredients={fields.map((f) => ({
              key: f.key!,
              label: names[f.foodId ?? f.catalogueId!] ?? "Ingredient",
            }))}
          />
          <NotesEditor
            label="Meal notes"
            value={notes}
            open={notesOpen || !!form.formState.errors.notes}
            onOpenChange={setNotesOpen}
            disabled={pending || photoBusy}
            error={form.formState.errors.notes?.message}
            onChange={(value) =>
              form.setValue("notes", value, {
                shouldDirty: true,
                shouldValidate: true,
              })
            }
          />
          {!onCancel && <Submit>{item ? "Save changes" : "Save meal"}</Submit>}
        </Form>
      </div>
      {customEditor && (
        <FoodDefinitionWorkspace
          title={customEditor.item ? "Edit food" : "Create food"}
          backLabel="Back to meal"
          onClose={() => setCustomEditor(null)}
        >
          {(close) => (
            <FoodEditor
              item={customEditor.item}
              onCancel={() => void close()}
              onSaved={(food) => {
                if (!customEditor.item) addIngredient({ type: "owned", food });
                else {
                  setNames((v) => ({ ...v, [food.id]: food.name }));
                  setLabels((v) => ({
                    ...v,
                    [food.id]: `${food.name} · ${food.servingAmount} ${food.servingUnit}`,
                  }));
                }
                setCustomEditor(null);
                setPicker(false);
                setReplacingId(null);
              }}
            />
          )}
        </FoodDefinitionWorkspace>
      )}
    </>
  );
}

function IngredientAmount({
  name,
  label,
  basis,
  max,
}: {
  name: string;
  label: string;
  basis: number;
  max: number;
}) {
  const id = useId();
  const { field, fieldState } = useController({ name });
  return (
    <div className="field">
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <input
        {...field}
        id={id}
        type="number"
        autoComplete="off"
        min="0.001"
        step="any"
        max={max * basis}
        value={
          Number.isFinite(field.value)
            ? Number((field.value * basis).toPrecision(12))
            : ""
        }
        onChange={(event) =>
          field.onChange(
            event.target.value === ""
              ? NaN
              : Number(event.target.value) / basis,
          )
        }
        aria-invalid={!!fieldState.error}
        aria-describedby={fieldState.error ? `${id}-error` : undefined}
      />
      {fieldState.error && (
        <span id={`${id}-error`} className="error">
          {fieldState.error.message}
        </span>
      )}
    </div>
  );
}
