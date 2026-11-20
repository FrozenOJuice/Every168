import { describe, expect, it } from "vitest";
import { foodMeasureGrams, foodMeasures } from "./food-measures";

describe("Every168 food measures", () => {
  it("removes weight presets and generic servings while preserving original source records", () => {
    const source = [
      { id: "867", label: "1 serving", grams: 20 },
      { id: "990", label: "50 g", grams: 50 },
    ];
    expect(foodMeasures(source)).toEqual([
      {
        id: "g",
        kind: "weight",
        label: "Grams",
        grams: 1,
        sourcePortionIds: [],
      },
      {
        id: "measure:oz",
        kind: "weight",
        label: "Ounces",
        grams: 28.349523125,
        sourcePortionIds: [],
      },
    ]);
    expect(source[0]).toEqual({ id: "867", label: "1 serving", grams: 20 });
    expect(source[1]!.label).toBe("50 g");
  });
  it("omits generic portions and retains identifiable items without food-guide annotations", () => {
    const measures = foodMeasures([
      { id: "serving", label: "2 servings", grams: 40 },
      { id: "portion", label: "1 unprepared portion", grams: 30 },
      { id: "slice", label: "1 slice = food guide portion", grams: 25 },
      { id: "bagel", label: "1/2 bagel = 1 food guide serving", grams: 40 },
      { id: "egg", label: "1 egg", grams: 50 },
    ]);
    expect(
      measures.filter((m) => m.kind === "portion").map((m) => m.label),
    ).toEqual(["Bagel (80 g)", "Egg (50 g)", "Slice (25 g)"]);
  });
  it("derives one explicit metric volume system from consistent documented density", () => {
    const source = [
      { id: "341", label: "100 ml", grams: 40.152 },
      { id: "383", label: "125 ml", grams: 50.19 },
      { id: "415", label: "250 ml", grams: 100.38 },
    ];
    const measures = foodMeasures(source);
    expect(measures).toHaveLength(6);
    expect(measures.find((m) => m.label === "Millilitres")?.grams).toBeCloseTo(
      0.40152,
    );
    expect(measures.find((m) => m.label === "Cup (250 ml)")?.grams).toBeCloseTo(
      100.38,
    );
    expect(
      measures.find((m) => m.label === "Tablespoon (15 ml)")?.grams,
    ).toBeCloseTo(6.0228);
    expect(foodMeasures([...source].reverse())).toEqual(measures);
    expect(foodMeasureGrams(source, "measure:cup:341")).toBeCloseTo(100.38);
    expect(foodMeasureGrams(source, "measure:oz")).toBe(28.349523125);
    expect(foodMeasureGrams(source, "invented")).toBeUndefined();
  });
  it("maps explicit SI labels from another provider into the same metric volume choices", () => {
    const measures = foodMeasures([
      { id: "litre", label: "1 litre", grams: 800 },
      { id: "ml", label: "500 milliliters", grams: 400 },
      { id: "weight", label: "1 kg", grams: 1000 },
    ]);
    expect(measures.find((m) => m.label === "Millilitres")?.grams).toBeCloseTo(
      0.8,
    );
    expect(measures.find((m) => m.label === "Cup (250 ml)")?.grams).toBeCloseTo(
      200,
    );
    expect(measures.some((m) => m.kind === "portion")).toBe(false);
  });

  it("keeps preparation-dependent densities separate and never guesses a bowl or cup volume", () => {
    const measures = foodMeasures([
      { id: "a", label: "100 ml chopped", grams: 30 },
      { id: "b", label: "100 ml diced", grams: 40 },
      { id: "c", label: "1 bowl", grams: 90 },
      { id: "d", label: "Cup", grams: 80 },
    ]);
    expect(
      measures.find((m) => m.label === "Millilitres · chopped")?.grams,
    ).toBe(0.3);
    expect(measures.find((m) => m.label === "Millilitres · diced")?.grams).toBe(
      0.4,
    );
    expect(measures.some((m) => m.label === "Millilitres")).toBe(false);
    expect(measures.find((m) => m.label === "Bowl (90 g)")?.kind).toBe(
      "portion",
    );
  });
  it("retains explicit portions when volume references disagree, without extrapolating density", () => {
    const measures = foodMeasures([
      { id: "a", label: "100 ml", grams: 10 },
      { id: "b", label: "250 ml", grams: 50 },
    ]);
    expect(measures.some((m) => m.kind === "volume")).toBe(false);
    expect(measures.filter((m) => m.kind === "portion")).toHaveLength(2);
  });
  it("normalizes counted and fractional portions and excludes contradictory weight labels", () => {
    const measures = foodMeasures([
      { id: "a", label: "3 cookies", grams: 60 },
      { id: "b", label: "1/2 bird", grams: 200 },
      { id: "c", label: "1 food guide serving = 75g", grams: 75 },
      { id: "d", label: "0.5g", grams: 50 },
    ]);
    expect(measures.find((m) => m.label === "Cookies (20 g)")?.grams).toBe(20);
    expect(measures.find((m) => m.label === "Bird (400 g)")?.grams).toBe(400);
    expect(measures.some((m) => /serving/i.test(m.label))).toBe(false);
    expect(measures.some((m) => m.sourcePortionIds.includes("d"))).toBe(false);
  });
});
