import type { ReactNode } from "react";
import { summaryNutrients } from "@168hours/domain-utils";
import { number } from "@/lib/format";
import { FullNutrition, type NutritionValues } from "./full-nutrition";

export function NutritionFacts({
  label,
  basis,
  values,
  children,
}: {
  label: string;
  basis: string;
  values: NutritionValues | null;
  children?: ReactNode;
}) {
  return (
    <section className="panel form-stack" aria-label={label}>
      <div className="section-heading food-detail-section-heading">
        <h3>Nutrition</h3>
        <span className="muted">{basis}</span>
      </div>
      {children}
      <dl className="food-detail-nutrition food-facts-grid">
        {summaryNutrients.map((n) => {
          const value = values?.[n.id];
          return (
            <div key={n.id}>
              <dt>{n.label}</dt>
              <dd>
                {!values
                  ? "—"
                  : value == null
                    ? "Unknown"
                    : `${number(value)} ${n.unit}`}
              </dd>
            </div>
          );
        })}
      </dl>
      {values && <FullNutrition values={values} />}
    </section>
  );
}
