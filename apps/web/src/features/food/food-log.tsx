"use client";
import { canNavigateAway } from "@/lib/use-unsaved-changes";
import { ChoiceSelectField } from "@/components/ui/choice-select";
import { Disclosure } from "@/components/ui/disclosure";
import { useFoodWritePending } from "./food-write-provider";
import { ArrowLeft } from "lucide-react";
import { useWatch } from "react-hook-form";
import { useState } from "react";
import { z } from "zod";
import { useQueryClient } from "@tanstack/react-query";
import {
  foodInput,
  foodEntryUpdate,
  foodQuantity,
  type FoodSelection,
  type MealPlan,
  type CatalogueFood,
  type Food,
  type FoodEntry,
  type FoodEntryDetail,
} from "@168hours/contracts";
import {
  instantToLocalInput,
  localInputToInstant,
} from "@168hours/domain-utils";
import { Field, Form, Submit, useZodForm } from "@/components/ui/form";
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
  initialMeal,
  plannedMeal,
  entry,
  repeat = false,
  onSaved,
}: {
  date: string;
  initialFood?: Food;
  initialCatalogue?: CatalogueFood;
  initialMeal?: FoodEntry["mealType"];
  plannedMeal?: MealPlan;
  entry?: FoodEntry;
  repeat?: boolean;
  onSaved: (entry: FoodEntry) => void;
}) {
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
  const [editingFood, setEditingFood] = useState<Food>();
  const [mode, setMode] = useState<"choose" | "quick" | "create">("choose");
  if (mode === "create")
    return (
      <section
        className="form-stack"
        aria-label={editingFood ? "Edit food" : "Create food"}
      >
        <FoodEditor
          headingLevel={3}
          item={editingFood}
          onCancel={async () => {
            if (await canNavigateAway()) {
              setEditingFood(undefined);
              setMode("choose");
            }
          }}
          onSaved={(f) => {
            if (!editingFood) setFood(f);
            setEditingFood(undefined);
            setMode("choose");
          }}
        />
      </section>
    );
  if (!selection && !entry && !recent && mode === "choose")
    return (
      <div className="form-stack">
        <FoodPicker
          logging
          onQuickEntry={() => setMode("quick")}
          searchValue={search}
          onSearchChange={setSearch}
          shortcuts={
            <>
              <FoodFavourites onLog={setSelection} />
              <FoodRecent onChoose={setRecent} />
            </>
          }
          onChoose={setSelection}
          onCreateFood={() => {
            setEditingFood(undefined);
            setMode("create");
          }}
          onEditFood={(food) => {
            setEditingFood(food);
            setMode("create");
          }}
        />
      </div>
    );
  return (
    <FoodLogForm
      key={food?.id ?? catalogue?.id ?? entry?.id ?? recent?.id ?? "quick"}
      date={date}
      food={food}
      catalogue={catalogue}
      initialMeal={initialMeal}
      plannedMeal={plannedMeal}
      entry={entry ?? recent}
      repeat={repeat || !!recent}
      quick={mode === "quick"}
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
  initialMeal,
  plannedMeal,
  entry,
  repeat,
  quick,
  onSaved,
  onChangeFood,
}: {
  onChangeFood?: () => void;
  date: string;
  food?: Food;
  catalogue?: CatalogueFood;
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
  const [adjustOpen, setAdjustOpen] = useState(false);
  const recordedCatalogue = !!entry?.catalogueId;
  const recorded =
    entry && !repeat ? entry.consumedAt : plannedMeal?.scheduledAt;
  const schema = z.object({
    quantity: z
      .number()
      .finite()
      .positive()
      .max(catalogue || recordedCatalogue ? 100000 : 1000),
    portionId: z.string().default("g"),
    mealType: foodEntryUpdate.shape.mealType,
    at: localTimeField(timezone, recorded),
    ingredientQuantities: z.array(foodQuantity).optional(),
    food: foodInput.omit({ favourite: true }).optional(),
  });
  const form = useZodForm(schema, {
    quantity: entry
      ? entry.quantity * (recordedCatalogue ? entry.servingAmountSnapshot : 1)
      : catalogue
        ? 100
        : (plannedMeal?.quantity ?? 1),
    portionId: "g",
    mealType: initialMeal ?? entry?.mealType ?? "other",
    at: recorded
      ? instantToLocalInput(recorded, timezone)
      : timeForLogDate(date, timezone),
    ingredientQuantities: food?.ingredients.map((i) => i.quantity),
    food: quick
      ? {
          name: "",
          servingAmount: 1,
          servingUnit: "serving",
          calories: null,
          proteinG: null,
          carbsG: null,
          fatG: null,
          fiberG: null,
        }
      : undefined,
  });
  const values = useWatch({ control: form.control });
  const preview = logNutritionPreview({
    ...values,
    quickFood: values.food,
    food,
    catalogue,
    entry,
  });
  useFoodDirty(form.formState.isDirty);
  const amount = food?.servingAmount ?? entry?.servingAmountSnapshot ?? 1,
    unit = food?.servingUnit ?? entry?.servingUnitSnapshot ?? "serving";
  return (
    <Form
      form={form}
      disabled={writePending}
      onSubmit={async (v, key) => {
        const input = {
          quantity: recordedCatalogue
            ? v.quantity / entry!.servingAmountSnapshot
            : v.quantity,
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
                ingredientQuantities: v.ingredientQuantities,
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
                        ? { ingredientQuantities: v.ingredientQuantities }
                        : {}),
                    },
                    key,
                  );
        await invalidateFood(cache);
        onSaved(saved);
      }}
    >
      {onChangeFood && (
        <button type="button" className="button" onClick={onChangeFood}>
          <ArrowLeft size={18} aria-hidden="true" /> Change food
        </button>
      )}
      {quick ? (
        <FoodFields prefix="food." />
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
      <Field
        name="quantity"
        label={
          plannedMeal
            ? "Portions"
            : catalogue
              ? "Amount eaten"
              : recordedCatalogue
                ? `Amount eaten (${entry!.servingUnitSnapshot})`
                : quick
                  ? "Number of servings"
                  : `Number of servings (${amount} ${unit} each)`
        }
        type="number"
        min="0.001"
        max={catalogue || recordedCatalogue ? 100000 : 1000}
        step="any"
      />
      {catalogue && (
        <ChoiceSelectField
          name="portionId"
          label="Amount unit"
          options={[
            { value: "g", label: "Grams" },
            ...catalogue.portions.map((p) => ({
              value: p.id,
              label: `${p.label} (${number(p.grams)} g)`,
            })),
          ]}
        />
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
            <Field
              key={index}
              name={`ingredientQuantities.${index}`}
              label={`Servings of ${i.name} (${i.servingAmount} ${i.servingUnit} each)`}
              type="number"
              min="0.001"
              max={1000}
              step="any"
            />
          ))}
        </Disclosure>
      )}
      <section aria-label="Nutrition for this entry" className="form-stack">
        <h3>Nutrition for this entry</h3>
        {preview ? (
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
        ) : (
          <p className="muted">Enter a valid amount to see nutrition.</p>
        )}
      </section>
      <Submit>
        {plannedMeal
          ? "Log as eaten"
          : entry && !repeat
            ? "Save entry"
            : "Log food"}
      </Submit>
    </Form>
  );
}
