"use client";
import { FullNutrition } from "./full-nutrition";
import { useFoodMeasureConversion } from "./use-food-measure";
import { foodMultiplier } from "./food-amount";
import { FoodMeasureValue } from "./food-measure-value";
import type { FoodAmount } from "./food-amount";
import { canNavigateAway } from "@/lib/use-unsaved-changes";
import { ChoiceSelectField } from "@/components/ui/choice-select";
import { Disclosure } from "@/components/ui/disclosure";
import { useFoodWritePending } from "./food-write-provider";
import { ArrowLeft } from "lucide-react";
import { useWatch } from "react-hook-form";
import { useRef, useState } from "react";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import {
  foodInput,
  foodEntryUpdate,
  type FoodSelection,
  type MealPlan,
  type CatalogueFood,
  type Food,
  type FoodEntry,
  type FoodEntryDetail,
} from "@168hours/contracts";
import {
  localDate,
  instantToLocalInput,
  localInputToInstant,
} from "@168hours/domain-utils";
import { Field, Form, useZodForm } from "@/components/ui/form";
import { useMe } from "@/features/identity/me";
import { timeForLogDate } from "@/features/measurements/log-time";
import { number, localTimeField } from "@/lib/format";
import { foodApi as api } from "./food-write-recovery";
import { FoodSourceNote } from "./food-source";
import { FoodRecent } from "./food-recent";
import { FoodFavourites } from "./food-favourites";
import { FoodPicker } from "./food-picker";
import { FoodEditor, FoodFields } from "./food-editor";
import { logNutritionPreview } from "./food-log-preview";
import { invalidateFood, useFoodDirty, nutrients } from "./food-shared";
export function FoodLog({
  date,
  initialFood,
  initialCatalogue,
  initialAmount,
  initialMeal,
  plannedMeal,
  entry,
  allowAnother = false,
  repeat = false,
  onSaved,
}: {
  date: string;
  allowAnother?: boolean;
  initialFood?: Food;
  initialCatalogue?: CatalogueFood;
  initialAmount?: FoodAmount;
  initialMeal?: FoodEntry["mealType"];
  plannedMeal?: MealPlan;
  entry?: FoodEntry;
  repeat?: boolean;
  onSaved: (entry: FoodEntry) => void;
}) {
  const {
    preferences: { timezone },
  } = useMe();
  const [continueDate, setContinueDate] = useState<string>();
  const [savedName, setSavedName] = useState("");
  const [selection, setSelection] = useState<FoodSelection | undefined>(
    initialCatalogue
      ? { type: "catalogue", food: initialCatalogue }
      : initialFood
        ? { type: "owned", food: initialFood }
        : undefined,
  );
  const food = selection?.type === "owned" ? selection.food : undefined;
  const catalogue =
    selection?.type === "catalogue" ? selection.food : undefined;
  const setFood = (food: Food) => setSelection({ type: "owned", food });
  const [search, setSearch] = useState("");
  const [recent, setRecent] = useState<FoodEntryDetail>();

  const [mode, setMode] = useState<"choose" | "quick" | "create">("choose");
  if (mode === "create")
    return (
      <section className="form-stack" aria-label="Create food">
        <FoodEditor
          headingLevel={3}
          onCancel={async () => {
            if (await canNavigateAway()) {
              setMode("choose");
            }
          }}
          onSaved={(f) => {
            setFood(f);
            setMode("choose");
          }}
        />
      </section>
    );
  if (!selection && !entry && !recent && mode === "choose")
    return (
      <div className="form-stack">
        {savedName && <p role="status">{savedName} logged.</p>}
        <FoodPicker
          logging
          onQuickEntry={() => setMode("quick")}
          searchValue={search}
          onSearchChange={setSearch}
          shortcuts={
            <>
              <FoodRecent onChoose={setRecent} />
              <FoodFavourites onLog={setSelection} />
            </>
          }
          onChoose={setSelection}
          onCreateFood={() => {
            setMode("create");
          }}
        />
      </div>
    );
  return (
    <FoodLogForm
      key={food?.id ?? catalogue?.id ?? entry?.id ?? recent?.id ?? "quick"}
      date={continueDate ?? date}
      food={food}
      catalogue={catalogue}
      initialAmount={
        selection?.food.id === (initialCatalogue ?? initialFood)?.id
          ? initialAmount
          : undefined
      }
      initialMeal={initialMeal}
      plannedMeal={plannedMeal}
      entry={entry ?? recent}
      repeat={repeat || !!recent}
      quick={mode === "quick"}
      onAddAnother={
        allowAnother
          ? (saved) => {
              setSavedName(saved.nameSnapshot);
              setContinueDate(localDate(saved.consumedAt, timezone));
              setSearch("");
              setSelection(undefined);
              setRecent(undefined);
              setMode("choose");
            }
          : undefined
      }
      onSaved={onSaved}
      onChangeFood={
        !entry && !plannedMeal
          ? async () => {
              if (await canNavigateAway()) {
                setSelection(undefined);
                setRecent(undefined);
                setMode("choose");
              }
            }
          : undefined
      }
    />
  );
}
function FoodLogForm({
  date,
  food,
  catalogue,
  initialAmount,
  initialMeal,
  plannedMeal,
  entry,
  repeat,
  quick,
  onSaved,
  onAddAnother,
  onChangeFood,
}: {
  onAddAnother?: (entry: FoodEntry) => void;
  onChangeFood?: () => void;
  date: string;
  food?: Food;
  catalogue?: CatalogueFood;
  initialAmount?: FoodAmount;
  initialMeal?: FoodEntry["mealType"];
  plannedMeal?: MealPlan;
  entry?: FoodEntry;
  repeat: boolean;
  quick: boolean;
  onSaved: (entry: FoodEntry) => void;
}) {
  const {
    preferences: { timezone },
  } = useMe();
  const cache = useQueryClient();
  const writePending = useFoodWritePending();
  const changeFoodMeasure = useFoodMeasureConversion();
  const addAnother = useRef(false);
  const [labelMode, setLabelMode] = useState(false);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const sourceBasis = entry?.servingAmountSnapshot ?? food?.servingAmount ?? 1;
  const sourceUnit = entry?.servingUnitSnapshot ?? food?.servingUnit ?? "item";
  const recorded =
    entry && !repeat ? entry.consumedAt : plannedMeal?.scheduledAt;
  const schema = z
    .object({
      quantity: z
        .number()
        .finite()
        .positive()
        .max(catalogue ? 100000 : 100000000),
      portionId: z.string().default("g"),
      mealType: foodEntryUpdate.shape.mealType,
      at: localTimeField(timezone, recorded),
      ingredientQuantities: z
        .array(z.number().finite().positive().max(100000000))
        .optional(),
      food: foodInput.omit({ favourite: true }).optional(),
    })
    .superRefine((v, ctx) => {
      if (
        catalogue &&
        !logNutritionPreview({
          catalogue,
          quantity: v.quantity,
          portionId: v.portionId,
        })
      )
        ctx.addIssue({
          code: "custom",
          path: ["quantity"],
          message: "Enter an amount within the supported limit.",
        });
      if (
        !catalogue &&
        foodMultiplier(
          v.quantity,
          quick ? (v.food?.servingAmount ?? 1) : sourceBasis,
        ) === undefined
      )
        ctx.addIssue({
          code: "custom",
          path: ["quantity"],
          message: "Enter a positive amount within the supported limit.",
        });
      v.ingredientQuantities?.forEach((value, index) => {
        if (
          foodMultiplier(
            value,
            food?.ingredients[index]?.servingAmount ?? 1,
          ) === undefined
        )
          ctx.addIssue({
            code: "custom",
            path: ["ingredientQuantities", index],
            message: "Enter an amount within the supported limit.",
          });
      });
    });
  const form = useZodForm(schema, {
    quantity: entry
      ? entry.quantity * sourceBasis
      : catalogue
        ? (initialAmount?.quantity ?? catalogue.servingAmount)
        : (initialAmount?.quantity ?? plannedMeal?.quantity ?? 1) * sourceBasis,
    portionId: initialAmount?.portionId ?? "g",
    mealType: initialMeal ?? entry?.mealType ?? "other",
    at: recorded
      ? instantToLocalInput(recorded, timezone)
      : timeForLogDate(date, timezone),
    ingredientQuantities: food?.ingredients.map(
      (i) => i.quantity * i.servingAmount,
    ),
    food: quick
      ? {
          name: "",
          servingAmount: 1,
          servingUnit: "item",
          calories: null,
          proteinG: null,
          carbsG: null,
          fatG: null,
          fiberG: null,
        }
      : undefined,
  });
  const values = useWatch({ control: form.control });
  const basis = quick ? (values.food?.servingAmount ?? 1) : sourceBasis;
  const selectedMeasure = values.portionId ?? "g";
  const unit = quick ? (values.food?.servingUnit ?? "item") : sourceUnit;
  const ingredientQuantities = values.ingredientQuantities?.map(
    (value, index) =>
      foodMultiplier(value, food?.ingredients[index]?.servingAmount ?? 1),
  );
  const preview = logNutritionPreview({
    ...values,
    quantity: catalogue
      ? values.quantity
      : foodMultiplier(values.quantity, basis),
    ingredientQuantities,
    quickFood: values.food,
    food,
    catalogue,
    entry,
  });
  useFoodDirty(form.formState.isDirty);
  return (
    <Form
      form={form}
      disabled={writePending}
      onSubmit={async (v, key) => {
        const input = {
          quantity: catalogue
            ? v.quantity
            : foodMultiplier(
                v.quantity,
                quick ? (v.food?.servingAmount ?? 1) : sourceBasis,
              )!,
          mealType: v.mealType,
          consumedAt:
            recorded && v.at === instantToLocalInput(recorded, timezone)
              ? recorded
              : localInputToInstant(v.at, timezone),
        };
        const saved = plannedMeal
          ? await api.logMealPlan(
              plannedMeal.id,
              {
                ...input,
                foodVersion: food!.version,
                ingredientQuantities: v.ingredientQuantities?.map(
                  (value, index) =>
                    foodMultiplier(
                      value,
                      food!.ingredients[index]!.servingAmount,
                    )!,
                ),
              },
              plannedMeal.version,
              key,
            )
          : entry
            ? repeat
              ? await api.repeatFoodEntry(entry.id, input, key)
              : await api.updateFoodEntry(entry.id, input, entry.version, key)
            : catalogue
              ? await api.logFood(
                  {
                    ...input,
                    catalogueId: catalogue.id,
                    foodVersion: catalogue.version,
                    portionId: v.portionId,
                  },
                  key,
                )
              : quick
                ? await api.quickLogFood({ ...input, food: v.food! }, key)
                : await api.logFood(
                    {
                      ...input,
                      foodId: food!.id,
                      foodVersion: food!.version,
                      ...(food!.ingredients.length > 0
                        ? {
                            ingredientQuantities: v.ingredientQuantities?.map(
                              (value, index) =>
                                foodMultiplier(
                                  value,
                                  food!.ingredients[index]!.servingAmount,
                                )!,
                            ),
                          }
                        : {}),
                    },
                    key,
                  );
        await invalidateFood(cache);
        (addAnother.current && onAddAnother ? onAddAnother : onSaved)(saved);
      }}
    >
      {onChangeFood && (
        <button type="button" className="button" onClick={onChangeFood}>
          <ArrowLeft size={18} aria-hidden="true" /> Change food
        </button>
      )}
      {quick && !labelMode ? (
        <>
          <Field name="food.name" label="Food name" required />
          <Field
            name="food.calories"
            label="Calories eaten (kcal, optional)"
            type="number"
            min="0"
            step="any"
            optional
          />
          <button
            type="button"
            className="text-button"
            onClick={() => setLabelMode(true)}
          >
            Enter nutrition from a label
          </button>
        </>
      ) : quick ? (
        <FoodFields
          prefix="food."
          onAmountChange={(value) => {
            if (
              !form.getFieldState("quantity").isDirty &&
              !form.getFieldState("quantity").isTouched
            )
              form.setValue("quantity", Number(value));
          }}
        />
      ) : (
        <h3>{food?.name ?? catalogue?.name ?? entry?.nameSnapshot}</h3>
      )}
      <FoodSourceNote
        source={
          catalogue
            ? {
                provider: catalogue.provider,
                release: catalogue.release,
                code: catalogue.code,
                name: catalogue.name,
                modified: false,
              }
            : (food?.source ?? entry?.sourceSnapshot)
        }
      />
      {repeat && (
        <p className="muted">
          Copies the original recorded food and nutrition, even if the saved
          definition has changed.
        </p>
      )}
      {(!quick || labelMode) && (
        <div className="food-amount-controls">
          <Field
            name="quantity"
            label="Amount"
            type="number"
            min="0.001"
            max={catalogue ? 100000 : basis * 1000}
            step="any"
          />
          {catalogue ? (
            <ChoiceSelectField
              name="portionId"
              label="Measure"
              options={catalogue.measures.map((p) => ({
                value: p.id,
                label: p.label,
              }))}
              onChange={(value) => {
                if (value === selectedMeasure) return;
                form.setValue(
                  "quantity",
                  changeFoodMeasure(
                    catalogue,
                    form.getValues("quantity"),
                    selectedMeasure,
                    value,
                  ) ?? NaN,
                  { shouldDirty: true },
                );
              }}
            />
          ) : (
            <FoodMeasureValue unit={unit} />
          )}
        </div>
      )}
      <ChoiceSelectField
        name="mealType"
        label="Meal label (optional)"
        options={["other", "breakfast", "lunch", "dinner", "snack"].map(
          (value) => ({
            value,
            label:
              value === "other"
                ? "No label"
                : value[0]!.toUpperCase() + value.slice(1),
          }),
        )}
      />
      <Field name="at" label="Eaten at" type="datetime-local" />
      {!!food?.ingredients.length && (
        <Disclosure
          label="Adjust ingredient amounts for this entry"
          open={adjustOpen || !!form.formState.errors.ingredientQuantities}
          onToggle={(e) => setAdjustOpen(e.currentTarget.open)}
        >
          <p className="muted">
            Amounts for the{" "}
            {food.recipe
              ? `full batch (${food.yieldServings} portions)`
              : "whole saved meal"}
            . The saved definition stays unchanged.
          </p>
          {food.ingredients.map((i, index) => (
            <div className="food-amount-controls" key={index}>
              <Field
                name={`ingredientQuantities.${index}`}
                label={`Amount of ${i.name}`}
                type="number"
                min="0.001"
                max={i.servingAmount * 1000}
                step="any"
              />
              <FoodMeasureValue
                unit={i.servingUnit}
                label={`Measure for ${i.name}`}
              />
            </div>
          ))}
        </Disclosure>
      )}
      {(!quick || labelMode) && (
        <section aria-label="Nutrition for this entry" className="form-stack">
          <h3>Nutrition for this entry</h3>
          {preview ? (
            <>
              <dl className="food-nutrients">
                {nutrients.map(([key, label, unit]) => (
                  <div key={key}>
                    <dt>{label}</dt>
                    <dd>
                      {preview[key] === null
                        ? "Unknown"
                        : `${number(preview[key])} ${unit}`}
                    </dd>
                  </div>
                ))}
              </dl>
              <FullNutrition values={preview} />
            </>
          ) : (
            <p className="muted">Enter a valid amount to see nutrition.</p>
          )}
        </section>
      )}
      <div className="action-row">
        <button
          className="button primary"
          type="submit"
          onClick={() => {
            addAnother.current = false;
          }}
        >
          {plannedMeal
            ? "Log as eaten"
            : entry && !repeat
              ? "Save entry"
              : "Log food"}
        </button>
        {onAddAnother && (
          <button
            type="submit"
            className="button"
            onClick={() => {
              addAnother.current = true;
            }}
          >
            Log and add another
          </button>
        )}
      </div>
    </Form>
  );
}
