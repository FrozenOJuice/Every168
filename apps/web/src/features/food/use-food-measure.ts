"use client";
import { useRef } from "react";
import { foodMeasureGrams } from "@168hours/domain-utils";
import type { CatalogueFood } from "@168hours/contracts";

// Keep the unrounded edible weight while the user cycles through display units.
export function useFoodMeasureConversion() {
  const previous = useRef<{
    foodId: string;
    unit: string;
    display: number;
    grams: number;
  } | null>(null);
  return (food: CatalogueFood, amount: number, from: string, to: string) => {
    const fromGrams = foodMeasureGrams(food.portions, from);
    const toGrams = foodMeasureGrams(food.portions, to);
    if (!fromGrams || !toGrams || !Number.isFinite(amount) || amount <= 0) {
      previous.current = null;
      return undefined;
    }
    const last = previous.current;
    const grams =
      last?.foodId === food.id && last.unit === from && last.display === amount
        ? last.grams
        : amount * fromGrams;
    const display = Number((grams / toGrams).toPrecision(8));
    previous.current = { foodId: food.id, unit: to, display, grams };
    return display;
  };
}
