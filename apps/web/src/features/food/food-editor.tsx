"use client";
import { useState } from "react";
import { useFormContext } from "react-hook-form";
import { Disclosure } from "@/components/ui/disclosure";
import { NutritionLabelEditor } from "./nutrition-label-editor";
import { useFoodWritePending } from "./food-write-provider";
import { useWatch } from "react-hook-form";
import { ChoiceSelectField } from "@/components/ui/choice-select";
import {
  EditorHeading,
  EditorFavourite,
  EditorBack,
} from "@/components/ui/editor-heading";
import { useQueryClient } from "@tanstack/react-query";
import { foodInput, type Food } from "@168hours/contracts";
import { Field, Form, Submit, useZodForm } from "@/components/ui/form";
import { foodApi as api } from "./food-write-recovery";
import { invalidateFood, useFoodDirty } from "./food-shared";
export function FoodFields({
  prefix = "",
  headingLevel = 3,
  allowServing = false,
  onAmountChange,
}: {
  prefix?: string;
  headingLevel?: 3 | 4;
  allowServing?: boolean;
  onAmountChange?: (value: string) => void;
}) {
  const form = useFormContext();
  const [detailsOpen] = useState(
    () =>
      !!(
        form.getValues(prefix + "brand") ||
        form.getValues(prefix + "restaurant")
      ),
  );
  const amount = useWatch({ name: prefix + "servingAmount" });
  const measure = useWatch({ name: prefix + "servingUnit" });
  const Heading = headingLevel === 4 ? "h4" : "h3";
  const unit =
    measure === "item"
      ? amount === 1
        ? "item"
        : "items"
      : measure === "serving"
        ? amount === 1
          ? "serving"
          : "servings"
        : measure;
  const basis =
    Number.isFinite(amount) && amount > 0 ? `${amount} ${unit}` : "your amount";
  return (
    <>
      <section className="form-stack" aria-label="Food information">
        <Field name={prefix + "name"} label="Food name" required />
        <Disclosure label="Food details (optional)" open={detailsOpen}>
          <div className="food-form-grid">
            <Field name={prefix + "brand"} label="Brand (optional)" optional />
            <Field
              name={prefix + "restaurant"}
              label="Restaurant (optional)"
              optional
            />
          </div>
        </Disclosure>
      </section>
      <section className="food-meal-section" aria-label="Nutrition definition">
        <div className="food-meal-section-heading">
          <Heading>Nutrition</Heading>
          <span className="muted">For {basis}</span>
        </div>
        <div className="food-amount-controls">
          <Field
            name={prefix + "servingAmount"}
            label={prefix ? "Nutrition amount" : "Amount"}
            onChange={onAmountChange}
            type="number"
            min="0.001"
            max={100000}
            step="any"
          />
          <ChoiceSelectField
            name={prefix + "servingUnit"}
            label={prefix ? "Nutrition measure" : "Measure"}
            options={[
              { value: "g", label: "Grams" },
              { value: "ml", label: "Millilitres" },
              { value: "item", label: "Items" },
              ...(allowServing || prefix
                ? [{ value: "serving", label: "Portions" }]
                : []),
            ]}
          />
        </div>
        <NutritionLabelEditor
          prefix={prefix}
          headingLevel={headingLevel === 4 ? 5 : 4}
        />
      </section>
    </>
  );
}
export function FoodEditor({
  item,
  onSaved,
  onCancel,
  headingLevel = 2,
  backHref,
  backLabel = "Back to Foods",
}: {
  item?: Food;
  backHref?: string;
  backLabel?: string;
  onSaved: (food: Food) => void;
  onCancel?: () => void;
  headingLevel?: 2 | 3;
}) {
  const form = useZodForm(
    foodInput,
    item ?? {
      name: "",
      servingAmount: 100,
      servingUnit: "g",
      calories: null,
      additionalNutrients: {},
      proteinG: null,
      carbsG: null,
      fatG: null,
      fiberG: null,
      favourite: false,
    },
  );
  const cache = useQueryClient();
  const favourite = useWatch({ control: form.control, name: "favourite" });
  const writePending = useFoodWritePending();
  useFoodDirty(form.formState.isDirty);
  return (
    <Form
      form={form}
      disabled={writePending}
      footer={
        onCancel ? (
          <>
            <button type="button" className="button" onClick={onCancel}>
              Cancel
            </button>
            <Submit>{item ? "Save food" : "Create food"}</Submit>
          </>
        ) : undefined
      }
      onSubmit={async (v, key) => {
        const saved = item
          ? await api.updateFood(item.id, v, item.version, key)
          : await api.createFood(v, key);
        await invalidateFood(cache);
        onSaved(saved);
      }}
    >
      <EditorHeading
        title={item ? "Edit food" : "Create food"}
        level={headingLevel}
        back={
          backHref ? (
            <EditorBack
              label={backLabel}
              href={backHref}
              disabled={writePending}
            />
          ) : undefined
        }
      >
        <EditorFavourite
          value={!!favourite}
          disabled={writePending}
          onChange={(value) =>
            form.setValue("favourite", value, { shouldDirty: true })
          }
        />
      </EditorHeading>
      <FoodFields
        headingLevel={headingLevel === 3 ? 4 : 3}
        allowServing={item?.servingUnit === "serving"}
      />
      {!onCancel && <Submit>{item ? "Save food" : "Create food"}</Submit>}
    </Form>
  );
}
