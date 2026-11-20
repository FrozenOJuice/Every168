export type SourceFoodPortion = { id: string; label: string; grams: number };
export type FoodMeasure = {
  id: string;
  kind: "weight" | "volume" | "portion";
  label: string;
  grams: number;
  sourcePortionIds: string[];
};
const display = (n: number) =>
  new Intl.NumberFormat("en-CA", { maximumFractionDigits: 2 }).format(n);
const amountPattern = "(\\d+(?:\\.\\d+)?(?:/\\d+)?)";
function amount(value: string) {
  const [n, d] = value.split("/").map(Number);
  return n! / (d ?? 1);
}
const close = (a: number, b: number) =>
  Math.abs(a - b) <= Math.max(0.00001, Math.max(a, b) * 0.005);

/** Provider adapters retain source records; this projection owns Every168's selectable measures.
 * Metric volume units are explicit: cup=250 ml, tablespoon=15 ml, teaspoon=5 ml.
 * Never infer volume from a generic cup/bowl label or from another food's density.
 */
export function foodMeasures(
  portions: readonly SourceFoodPortion[],
): FoodMeasure[] {
  const result: FoodMeasure[] = [
    { id: "g", kind: "weight", label: "Grams", grams: 1, sourcePortionIds: [] },
    {
      id: "measure:oz",
      kind: "weight",
      label: "Ounces",
      grams: 28.349523125,
      sourcePortionIds: [],
    },
  ];
  const volumeGroups = new Map<
    string,
    { source: SourceFoodPortion; ml: number }[]
  >();
  const namedPortions = new Map<string, FoodMeasure>();
  const addPortion = (p: SourceFoodPortion, label: string, grams = p.grams) => {
    const identity = `${label.toLowerCase()}|${grams}`;
    const duplicate = namedPortions.get(identity);
    if (duplicate) {
      duplicate.sourcePortionIds.push(p.id);
      return;
    }
    const measure: FoodMeasure = {
      id: `measure:portion:${p.id}`,
      kind: "portion",
      label: `${label} (${display(grams)} g)`,
      grams,
      sourcePortionIds: [p.id],
    };
    namedPortions.set(identity, measure);
    result.push(measure);
  };
  for (const p of [...portions].sort((a, b) =>
    a.id.localeCompare(b.id, "en", { numeric: true }),
  )) {
    if (!Number.isFinite(p.grams) || p.grams <= 0) continue;
    const label = p.label
      .trim()
      .replace(/\s+/g, " ")
      .replace(
        /\s*=\s*(?:\d+(?:\/\d+)?\s+)?(?:food guide\s+)?(?:serving|portion)\b.*$/i,
        "",
      );
    // A provider's suggested serving is not a physical measure.
    if (/\b(servings?|portions?|helpings?)\b/i.test(label)) continue;
    // Weight presets are redundant. Contradictory weight labels are not selectable conversions.
    if (
      new RegExp(
        `^${amountPattern}\\s*(?:g|grams?|kg|kilograms?|mg|milligrams?|oz|ounces?)$`,
        "i",
      ).test(label)
    )
      continue;
    const volume = label.match(
      new RegExp(
        `^${amountPattern}\\s*(ml|millilitres?|milliliters?|l|litres?|liters?)(?:\\s+(.*))?$`,
        "i",
      ),
    );
    if (volume && amount(volume[1]!) > 0) {
      const qualifier = (volume[3] ?? "").trim().toLowerCase();
      const volumeUnit = volume[2]!.toLowerCase();
      const ml =
        amount(volume[1]!) *
        (volumeUnit === "l" || /^lit/.test(volumeUnit) ? 1000 : 1);
      const group = volumeGroups.get(qualifier) ?? [];
      group.push({ source: p, ml });
      volumeGroups.set(qualifier, group);
      continue;
    }
    const count = label.match(new RegExp(`^${amountPattern}\\s+(.+)$`));
    if (count && amount(count[1]!) > 0) {
      const name = count[2]!;
      addPortion(
        p,
        name.charAt(0).toUpperCase() + name.slice(1),
        p.grams / amount(count[1]!),
      );
    } else addPortion(p, label.charAt(0).toUpperCase() + label.slice(1));
  }
  for (const [qualifier, group] of volumeGroups) {
    // Use the largest documented volume to reduce source rounding error. Reject conflicting densities.
    const basis = [...group].sort(
      (a, b) => b.ml - a.ml || a.source.id.localeCompare(b.source.id),
    )[0]!;
    const density = basis.source.grams / basis.ml;
    if (!group.every((p) => close(p.source.grams / p.ml, density))) {
      for (const p of group)
        addPortion(p.source, `Portion: ${p.source.label.trim()}`);
      continue;
    }
    for (const [unit, label, ml] of [
      ["ml", "Millilitres", 1],
      ["cup", "Cup (250 ml)", 250],
      ["tbsp", "Tablespoon (15 ml)", 15],
      ["tsp", "Teaspoon (5 ml)", 5],
    ] as const) {
      result.push({
        id: `measure:${unit}:${group[0]!.source.id}`,
        kind: "volume",
        label: qualifier ? `${label} · ${qualifier}` : label,
        grams: density * ml,
        sourcePortionIds: group.map((p) => p.source.id),
      });
    }
  }
  return result;
}

/** Resolve both the standard projection and an explicit original source portion. */
export function foodMeasureGrams(
  portions: readonly SourceFoodPortion[],
  id: string,
): number | undefined {
  return (
    foodMeasures(portions).find((m) => m.id === id)?.grams ??
    portions.find((p) => p.id === id)?.grams
  );
}
