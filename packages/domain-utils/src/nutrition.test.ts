import { describe, expect, it } from "vitest";
import { preparationNutrients } from "./nutrition";
const rice = {
  quantity: 4,
  calories: 100,
  proteinG: 2,
  carbsG: 20,
  fatG: 0,
  fiberG: null,
};
describe("meal nutrition", () => {
  it("keeps an unfinished meal unknown and preserves explicit zeros", () => {
    expect(preparationNutrients([], 1)).toEqual({
      calories: null,
      proteinG: null,
      carbsG: null,
      fatG: null,
      fiberG: null,
    });
    expect(preparationNutrients([rice], 2)).toEqual({
      calories: 200,
      proteinG: 4,
      carbsG: 40,
      fatG: 0,
      fiberG: null,
    });
  });
  it("changes per-portion nutrition without mutating ingredient quantities", () => {
    expect(preparationNutrients([rice], 4).calories).toBe(100);
    expect(rice.quantity).toBe(4);
    expect(
      preparationNutrients([rice, { ...rice, calories: null }], 4).calories,
    ).toBeNull();
    expect(
      preparationNutrients([{ ...rice, quantity: NaN }], 4).calories,
    ).toBeNull();
  });
});
