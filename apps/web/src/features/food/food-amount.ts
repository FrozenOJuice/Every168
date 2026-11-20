/** Canonical transport: catalogue amounts use grams/source portions; owned amounts use basis multipliers. */
export type FoodAmount = { quantity: number; portionId?: string };
export function foodUnitLabel(unit: string) {
  return (
    (
      {
        g: "Grams",
        ml: "Millilitres",
        item: "Items",
        serving: "Portions",
      } as Record<string, string>
    )[unit] ?? unit
  );
}
/** Only the save/preview boundary converts visible units to canonical basis multipliers. */
export function foodMultiplier(amount: number | undefined, basis: number) {
  if (
    !Number.isFinite(amount) ||
    amount! <= 0 ||
    !Number.isFinite(basis) ||
    basis <= 0
  )
    return undefined;
  const value = amount! / basis;
  return value > 0 && value <= 1000 ? value : undefined;
}
