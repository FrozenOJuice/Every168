import { foodUnitLabel } from "./food-amount";
export function FoodMeasureValue({
  unit,
  label = "Measure",
}: {
  unit: string;
  label?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <output className="food-measure-value" aria-label={label}>
        {foodUnitLabel(unit)}
      </output>
    </label>
  );
}
