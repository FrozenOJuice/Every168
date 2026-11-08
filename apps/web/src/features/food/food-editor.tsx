"use client";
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
import { invalidateFood, nutrients, useFoodDirty } from "./food-shared";
export function FoodFields({ prefix = "" }: { prefix?: string }) {
  return (
    <>
      <Field name={prefix + "name"} label="Food name" required />
      <div className="food-form-grid">
        <Field name={prefix + "brand"} label="Brand (optional)" optional />
        <Field
          name={prefix + "restaurant"}
          label="Restaurant (optional)"
          optional
        />
      </div>
      <div className="food-form-grid">
        <Field
          name={prefix + "servingAmount"}
          label="Serving amount"
          type="number"
          min="0.001"
          step="any"
        />
        <ChoiceSelectField
          name={prefix + "servingUnit"}
          label="Serving unit"
          options={["g", "ml", "item", "serving"].map((value) => ({
            value,
            label: value,
          }))}
        />
      </div>
      <p className="muted">
        Nutrition per serving. Leave anything you don’t know blank.
      </p>
      <div className="food-form-grid">
        {nutrients.map(([key, label, unit]) => (
          <Field
            key={key}
            name={prefix + key}
            label={`${label} (${unit})`}
            type="number"
            optional
            min={0}
            max={100000}
            step="any"
          />
        ))}
      </div>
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
      <FoodFields />
      {!onCancel && <Submit>{item ? "Save food" : "Create food"}</Submit>}
    </Form>
  );
}
