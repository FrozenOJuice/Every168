"use client";
import { useRef, useState } from "react";
import { useFormContext, useWatch } from "react-hook-form";
import { Plus, Trash2 } from "lucide-react";
import {
  additionalNutrientDefinitions,
  nutrientDefinitions,
  nutrientGroups,
  summaryNutrients,
} from "@168hours/domain-utils";
import { Field } from "@/components/ui/form";
import { SearchField } from "@/components/ui/search-field";
import { TooltipButton } from "@/components/ui/tooltip-button";

export function NutritionLabelEditor({
  prefix = "",
  headingLevel = 4,
}: {
  prefix?: string;
  headingLevel?: 4 | 5;
}) {
  const form = useFormContext();
  const pickerRef = useRef<HTMLElement>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const focusSearch = () =>
    requestAnimationFrame(() =>
      pickerRef.current
        ?.querySelector<HTMLInputElement>('input[type="search"]')
        ?.focus({ preventScroll: true }),
    );
  const extra = useWatch({ name: prefix + "additionalNutrients" }) as
    Record<string, number | null> | undefined;
  const [adding, setAdding] = useState(false);
  const [search, setSearch] = useState("");
  const [limit, setLimit] = useState(20);
  const Heading = headingLevel === 5 ? "h5" : "h4";
  const definitions = nutrientDefinitions.filter(
    (n) => summaryNutrients.some((s) => s.id === n.id) || n.id in (extra ?? {}),
  );
  const available = additionalNutrientDefinitions.filter(
    (n) =>
      !(n.id in (extra ?? {})) &&
      `${n.label} ${nutrientGroups.find((g) => g.id === n.group)?.label}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
  );
  function removeNutrient(id: string) {
    const next = { ...extra };
    delete next[id];
    form.unregister(prefix + `additionalNutrients.${id}`);
    form.setValue(prefix + "additionalNutrients", next, { shouldDirty: true });
    requestAnimationFrame(() => addRef.current?.focus({ preventScroll: true }));
  }
  return (
    <div className="form-stack">
      <NutritionLabelRows
        definitions={summaryNutrients}
        prefix={prefix}
        onRemove={removeNutrient}
      />
      {nutrientGroups.map((group) => {
        const items = definitions.filter(
          (n) => !n.summary && n.group === group.id,
        );
        if (!items.length) return null;
        return (
          <section
            key={group.id}
            className="nutrition-group"
            aria-label={`${group.label} inputs`}
          >
            <Heading>{group.label}</Heading>
            <NutritionLabelRows
              definitions={items}
              prefix={prefix}
              onRemove={removeNutrient}
            />
          </section>
        );
      })}
      <div className="action-row">
        <button
          type="button"
          className="button"
          ref={addRef}
          aria-expanded={adding}
          onClick={() => {
            setAdding((v) => !v);
            if (!adding) focusSearch();
          }}
        >
          <Plus size={18} aria-hidden="true" />
          {adding ? "Done adding nutrients" : "Add nutrient"}
        </button>
      </div>
      {adding && (
        <section
          ref={pickerRef}
          className="panel form-stack"
          aria-label="Add nutrients"
        >
          <SearchField
            label="Search nutrients"
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setLimit(20);
            }}
            placeholder="Search nutrients…"
          />
          <ul className="food-picker">
            {available.slice(0, limit).map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  className="button food-picker-choice"
                  onClick={() => {
                    form.setValue(
                      prefix + `additionalNutrients.${n.id}`,
                      null,
                      { shouldDirty: true },
                    );
                    focusSearch();
                  }}
                >
                  <span>{n.label}</span>
                  <small>
                    {n.unit} ·{" "}
                    {nutrientGroups.find((g) => g.id === n.group)?.label}
                  </small>
                  <Plus size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          {!available.length && (
            <p className="muted">No additional nutrients match.</p>
          )}
          {available.length > limit && (
            <button
              type="button"
              className="button"
              onClick={() => setLimit((v) => v + 20)}
            >
              More nutrients
            </button>
          )}
        </section>
      )}
    </div>
  );
}

function NutritionLabelRows({
  definitions,
  prefix,
  onRemove,
}: {
  definitions: readonly (typeof nutrientDefinitions)[number][];
  prefix: string;
  onRemove: (id: string) => void;
}) {
  return (
    <div className="nutrition-label nutrition-label-editor">
      {definitions.map((n) => (
        <div className="nutrition-label-row" key={n.id}>
          <span aria-hidden="true">{n.label}</span>
          <Field
            name={prefix + (n.summary ? n.id : `additionalNutrients.${n.id}`)}
            label={`${n.label} (${n.unit})`}
            hideLabel
            placeholder="Unknown"
            type="number"
            optional
            min={0}
            max={100000}
            step="any"
          />
          <span className="muted" aria-hidden="true">
            {n.unit}
          </span>
          {!n.summary && (
            <TooltipButton
              type="button"
              className="icon-button"
              tooltip={`Remove ${n.label}`}
              aria-label={`Remove ${n.label}`}
              onClick={() => onRemove(n.id)}
            >
              <Trash2 size={18} aria-hidden="true" />
            </TooltipButton>
          )}
        </div>
      ))}
    </div>
  );
}
