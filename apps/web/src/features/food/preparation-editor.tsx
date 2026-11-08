"use client";
import { useLayoutEffect, useRef, useState } from "react";
import { Plus, Replace, Trash2 } from "lucide-react";
import { useFieldArray, useWatch } from "react-hook-form";
import { useQueryClient } from "@tanstack/react-query";
import {
  preparationInput,
  type CatalogueFood,
  type Food,
  type FoodSelection,
} from "@168hours/contracts";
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
  initialIngredient,
}: {
  item?: Food;
  initialIngredient?: FoodSelection;
  backHref?: string;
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
              catalogueId: i.catalogueId,
              portionId: "g",
              quantity: i.quantity * i.servingAmount,
            }
          : { foodId: i.foodId!, quantity: i.quantity },
      ) ?? []),
      ...(initialIngredient
        ? [
            initialIngredient.type === "catalogue"
              ? {
                  catalogueId: initialIngredient.food.id,
                  portionId: "g",
                  quantity: 100,
                }
              : { foodId: initialIngredient.food.id, quantity: 1 },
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
  const canDouble =
    Number.isFinite(yieldServings) &&
    !!yieldServings &&
    yieldServings >= 1 &&
    yieldServings * 2 <= 1000 &&
    ingredientValues.length > 0 &&
    ingredientValues.every(
      (i) =>
        Number.isFinite(i.quantity) &&
        i.quantity > 0 &&
        i.quantity * 2 <= (i.catalogueId ? 100000 : 1000),
    );
  function doubleBatch() {
    if (!canDouble || pending || photoBusy) return;
    ingredientValues.forEach((ingredient, i) =>
      form.setValue(`ingredients.${i}.quantity`, ingredient.quantity * 2, {
        shouldDirty: true,
        shouldValidate: true,
      }),
    );
    form.setValue("recipe.yieldServings", yieldServings! * 2, {
      shouldDirty: true,
      shouldValidate: true,
    });
  }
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
    setNames((v) => ({ ...v, [f.id]: f.name }));
    setLabels((v) => ({
      ...v,
      [f.id]: `${f.name} · ${f.servingAmount} ${f.servingUnit}`,
    }));
    setPicker(false);
    setReplacingId(null);
    const ingredient =
      selection.type === "catalogue"
        ? { catalogueId: f.id, quantity: 100, portionId: "g" }
        : { foodId: f.id, quantity: 1 };
    if (replacingId) update(index, ingredient);
    else append(ingredient);
    requestAnimationFrame(() =>
      ingredientsRoot.current
        ?.querySelector<HTMLElement>(`[data-ingredient-index="${index}"] input`)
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
                    : values.recipe,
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
                  label="Back to Meals"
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
                  onEditFood={(food) => setCustomEditor({ item: food })}
                />
              </section>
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
                      {!f.catalogueId &&
                        !labels[f.foodId!]?.endsWith(" · 1 serving") && (
                          <span className="muted">
                            {labels[f.foodId!]?.slice(
                              (names[f.foodId!] ?? "").length + 3,
                            )}{" "}
                            per serving
                          </span>
                        )}
                    </div>
                    <div className="food-ingredient-amount">
                      <Field
                        name={`ingredients.${i}.quantity`}
                        label={
                          f.catalogueId
                            ? `Amount of ${labels[f.catalogueId] ?? "ingredient"}`
                            : `Servings of ${labels[f.foodId!] ?? "ingredient"}`
                        }
                        hideLabel
                        type="number"
                        min="0.001"
                        max={f.catalogueId ? 100000 : 1000}
                        step="any"
                      />
                      {f.catalogueId && (
                        <ChoiceSelectField
                          name={`ingredients.${i}.portionId`}
                          label={`Unit for ingredient ${i + 1}`}
                          hideLabel
                          options={[
                            { value: "g", label: "Grams" },
                            ...(portions[f.catalogueId] ?? []).map((p) => ({
                              value: p.id,
                              label: `${p.label} (${p.grams} g)`,
                            })),
                          ]}
                        />
                      )}
                      {!f.catalogueId && (
                        <span className="food-ingredient-unit">servings</span>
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
                Add 1–50 ingredients with positive serving quantities.
              </p>
            )}
          </section>
          <MealRecipeEditor canDouble={canDouble} onDouble={doubleBatch} />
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
