import { expect, it } from "vitest";
import { foodMultiplier } from "./food-amount";
it("converts visible weight, volume, items and portions to the captured basis exactly once", () => {
  expect(foodMultiplier(250, 100)).toBe(2.5);
  expect(foodMultiplier(350, 200)).toBe(1.75);
  expect(foodMultiplier(2, 1)).toBe(2);
  expect(foodMultiplier(1.5, 1)).toBe(1.5);
  const captured = { quantity: 0.5, basis: 100 };
  expect(
    foodMultiplier(captured.quantity * captured.basis, captured.basis),
  ).toBe(0.5);
});
it("rejects invalid amounts and enforces the canonical limit independently of display units", () => {
  for (const amount of [undefined, NaN, Infinity, 0, -1, 100001])
    expect(foodMultiplier(amount, 100)).toBeUndefined();
  expect(foodMultiplier(100000, 100)).toBe(1000);
  expect(foodMultiplier(1, 0)).toBeUndefined();
});
