import { expect, it } from "vitest";
import {
  cnfAdditionalNutrients,
  nutrientDefinitions,
  summaryNutrients,
  preparationAdditionalNutrients,
  scaleAdditionalNutrients,
} from "./nutrient-definitions";
it("defines unique provider-independent identities and explicit canonical units", () => {
  expect(nutrientDefinitions).toHaveLength(173);
  expect(new Set(nutrientDefinitions.map((n) => n.id)).size).toBe(173);
  expect(
    nutrientDefinitions.every((n) => n.id.length <= 160 && !/^\d/.test(n.id)),
  ).toBe(true);
  expect(summaryNutrients.map((n) => n.id)).toEqual([
    "calories",
    "proteinG",
    "carbsG",
    "fatG",
    "fiberG",
  ]);
  expect(nutrientDefinitions.find((n) => n.id === "sodiumMg")).toMatchObject({
    unit: "mg",
    cnfCode: "307",
    cnfUnit: "Milligram",
    group: "minerals",
  });
});
it("maps source values without fabricating missing values, converting zero to unknown or duplicating summary nutrients", () => {
  expect(
    cnfAdditionalNutrients({ "307": 12, "401": 0, "203": 5, "303": null }),
  ).toEqual({ sodiumMg: 12, vitaminCMg: 0, ironMg: null });
  expect(
    scaleAdditionalNutrients({ sodiumMg: 10, vitaminCMg: 0, ironMg: null }, 2),
  ).toEqual({ sodiumMg: 20, vitaminCMg: 0, ironMg: null });
});
it("aggregates preparation nutrients with yield and preserves incomplete measurements", () => {
  expect(
    preparationAdditionalNutrients(
      [
        {
          quantity: 2,
          additionalNutrients: { sodiumMg: 10, ironMg: null, vitaminCMg: 0 },
        },
        { quantity: 1, additionalNutrients: { sodiumMg: 20, vitaminCMg: 0 } },
      ],
      4,
    ),
  ).toEqual({ sodiumMg: 10, ironMg: null, vitaminCMg: 0 });
  expect(
    preparationAdditionalNutrients(
      [{ quantity: 1, additionalNutrients: { sodiumMg: 10 } }, { quantity: 1 }],
      1,
    ),
  ).toEqual({ sodiumMg: null });
  expect(preparationAdditionalNutrients([], 1)).toEqual({});
});
