import {
  nutrientDefinitions,
  nutrientGroups,
  summaryNutrients,
  type AdditionalNutrients,
  type SummaryNutrientKey,
} from "@168hours/domain-utils";
import type { NutritionTotals } from "@168hours/contracts";
import { Disclosure } from "@/components/ui/disclosure";
const nutritionNumber = new Intl.NumberFormat("en-CA", {
  maximumSignificantDigits: 6,
});
export type NutritionValues = Record<SummaryNutrientKey, number | null> & {
  additionalNutrients?: AdditionalNutrients;
};

/** All read surfaces use the registry's identities, units and groups. */
type NutritionTableProps = {
  values?: NutritionValues;
  totals?: NutritionTotals;
  empty?: boolean;
  headingLevel?: 3 | 4 | 5;
};

export function FullNutrition(props: NutritionTableProps) {
  return (
    <Disclosure label="Full nutrition" className="full-nutrition">
      <NutritionTable {...props} />
    </Disclosure>
  );
}

/** Use directly when a parent already controls visibility. */
export function NutritionTable({
  values,
  totals,
  empty = false,
  headingLevel = 4,
}: NutritionTableProps) {
  const Heading = headingLevel === 3 ? "h3" : headingLevel === 5 ? "h5" : "h4";
  const additional =
    values?.additionalNutrients ?? totals?.additionalNutrients ?? {};
  const visible = nutrientDefinitions.filter(
    (n) => summaryNutrients.some((s) => s.id === n.id) || n.id in additional,
  );
  return (
    <div className="form-stack">
      {nutrientGroups.map((group) => {
        const items = visible.filter((n) => n.group === group.id);
        if (!items.length) return null;
        return (
          <section
            key={group.id}
            role="group"
            aria-label={group.label}
            className="nutrition-group"
          >
            <Heading>{group.label}</Heading>
            <dl className="nutrition-label">
              {items.map((n) => {
                const primary = summaryNutrients.find((s) => s.id === n.id);
                const total = primary
                  ? totals?.[primary.id]
                  : totals?.additionalNutrients?.[n.id];
                const value = empty
                  ? 0
                  : total
                    ? total.value
                    : primary
                      ? values?.[primary.id]
                      : values?.additionalNutrients?.[
                          n.id as keyof AdditionalNutrients
                        ];
                return (
                  <div key={n.id}>
                    <dt>{n.label}</dt>
                    <dd>
                      {value == null
                        ? "Unknown"
                        : `${nutritionNumber.format(value)} ${n.unit}`}
                      {!!total?.unknownCount && (
                        <small className="muted">
                          {total.unknownCount}{" "}
                          {total.unknownCount === 1 ? "entry" : "entries"}{" "}
                          unknown{value != null ? " · partial total" : ""}
                        </small>
                      )}
                    </dd>
                  </div>
                );
              })}
            </dl>
          </section>
        );
      })}
      {!Object.keys(additional).length && (
        <p className="muted text-small">No additional nutrients recorded.</p>
      )}
    </div>
  );
}
