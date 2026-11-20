import { dayRange } from "@168hours/domain-utils";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { foodInput, catalogueFoodSchema } from "@168hours/contracts";
import {
  readCnfDataset,
  importCnf,
} from "../src/modules/nutrition/catalogue-import.repository.js";
import { testApp, origin, commandHeaders } from "./helpers.js";
const { app, deps, signUp } = testApp("core");
async function member() {
  const { cookie } = await signUp();
  await request(app).get("/api/v1/me").set("Cookie", cookie).expect(200);
  return {
    get: (path: string) =>
      request(app).get(`/api/v1/${path}`).set("Cookie", cookie),
    write: (
      path: string,
      data: object,
      version = 1,
      method: "post" | "put" = "post",
      key = randomUUID(),
    ) =>
      request(app)
        [method](`/api/v1/${path}`)
        .set("Cookie", cookie)
        .set("Origin", origin)
        .set({ ...commandHeaders(version), "Idempotency-Key": key })
        .send(data),
  };
}
const definition = {
  name: "Full nutrition food",
  servingAmount: 100,
  servingUnit: "g",
  calories: 100,
  proteinG: 0,
  carbsG: null,
  fatG: 0,
  fiberG: 0,
  additionalNutrients: {
    sodiumMg: 10,
    sugarsG: 5,
    vitaminCMg: 0,
    ironMg: null,
  },
};
it("validates registered nutrients, canonical units and database numeric integrity", async () => {
  const a = await member();
  for (const additionalNutrients of [
    { unsupported: 1 },
    { calories: 1 },
    { sodiumMg: -1 },
    { sodiumMg: 100001 },
  ]) {
    expect(
      foodInput.safeParse({ ...definition, additionalNutrients }).success,
    ).toBe(false);
    await a.write("foods", { ...definition, additionalNutrients }).expect(422);
  }
  const food = (await a.write("foods", definition).expect(201)).body;
  await expect(
    deps.db.execute(
      sql`update foods set additional_nutrients='{"sodiumMg": -1}'::jsonb where id=${food.id}`,
    ),
  ).rejects.toThrow();
  await expect(
    deps.db.execute(
      sql`update foods set additional_nutrients='[]'::jsonb where id=${food.id}`,
    ),
  ).rejects.toThrow();
  expect((await a.get(`foods/${food.id}`)).body.additionalNutrients).toEqual(
    definition.additionalNutrients,
  );
});
it("captures private snapshots, yields, reusable meals, partial daily totals and exact retries", async () => {
  const a = await member(),
    b = await member();
  await a
    .write(
      "preferences",
      {
        timezone: "America/Edmonton",
        weekStartsOn: 1,
        weightUnit: "kg",
        distanceUnit: "km",
      },
      1,
      "put",
    )
    .expect(200);
  expect((await a.get("me")).body.preferences.timezone).toBe(
    "America/Edmonton",
  );
  const range = dayRange("2026-11-07", "America/Edmonton");
  const food = (await a.write("foods", definition).expect(201)).body;
  await b.get(`foods/${food.id}`).expect(404);
  await b
    .write("food-preparations", {
      name: "Not mine",
      kind: "meal",
      ingredients: [{ foodId: food.id, quantity: 1 }],
    })
    .expect(404);
  const input = {
    foodId: food.id,
    quantity: 2,
    consumedAt: new Date(Date.parse(range.endsAt) - 30 * 60000).toISOString(),
  };
  const key = randomUUID();
  const entry = (
    await a.write("food-entries", input, 1, "post", key).expect(201)
  ).body;
  expect(entry.additionalNutrientsSnapshot).toEqual(
    definition.additionalNutrients,
  );
  expect(
    (await a.write("food-entries", input, 1, "post", key).expect(201)).body.id,
  ).toBe(entry.id);
  await b.get(`food-entries/${entry.id}`).expect(404);
  await a
    .write("food-entries/quick", {
      quantity: 1,
      consumedAt: new Date(Date.parse(range.endsAt) - 15 * 60000).toISOString(),
      food: { ...definition, name: "Unknown extras", additionalNutrients: {} },
    })
    .expect(201);
  const daily = (await a.get("nutrition/daily?date=2026-11-07")).body;
  expect(daily.count).toBe(2);
  expect(daily.totals.additionalNutrients).toMatchObject({
    sodiumMg: { value: 20, unknownCount: 1 },
    sugarsG: { value: 10, unknownCount: 1 },
    vitaminCMg: { value: 0, unknownCount: 1 },
    ironMg: { value: null, unknownCount: 2 },
  });
  expect((await a.get("nutrition/daily?date=2026-11-08")).body.count).toBe(0);
  expect((await b.get("nutrition/daily?date=2026-11-07")).body.count).toBe(0);
  const meal = (
    await a
      .write("food-preparations", {
        name: "Yielded meal",
        kind: "meal",
        ingredients: [{ foodId: food.id, quantity: 2 }],
        recipe: { yieldServings: 4 },
      })
      .expect(201)
  ).body;
  expect(meal.additionalNutrients).toEqual({
    sodiumMg: 5,
    sugarsG: 2.5,
    vitaminCMg: 0,
    ironMg: null,
  });
  const reused = (
    await a
      .write("food-preparations", {
        name: "Reused meal",
        kind: "meal",
        ingredients: [{ foodId: meal.id, quantity: 2 }],
      })
      .expect(201)
  ).body;
  expect(reused.additionalNutrients.sodiumMg).toBe(10);
  await a
    .write("meal-plans", {
      foodId: meal.id,
      scheduledAt: new Date(
        Date.parse(range.startsAt) + 12 * 3600000,
      ).toISOString(),
      quantity: 3,
    })
    .expect(201);
  const planned = (await a.get("meal-plans/week?date=2026-11-07")).body;
  expect(planned.totals.additionalNutrients.sodiumMg).toEqual({
    value: 15,
    unknownCount: 0,
  });

  await a
    .write(
      `foods/${food.id}`,
      { ...definition, additionalNutrients: { sodiumMg: 900 } },
      food.version,
      "put",
    )
    .expect(200);
  expect(
    (await a.get(`foods/${meal.id}`)).body.additionalNutrients.sodiumMg,
  ).toBe(5);
  expect(
    (await a.get(`food-entries/${entry.id}`)).body.additionalNutrientsSnapshot
      .sodiumMg,
  ).toBe(10);
  const copy = (
    await a
      .write(`food-entries/${entry.id}/repeat`, {
        quantity: 1,
        consumedAt: "2026-11-09T12:00:00Z",
      })
      .expect(201)
  ).body;
  expect(copy.additionalNutrientsSnapshot).toEqual(
    definition.additionalNutrients,
  );
});
it("exposes all mapped CNF nutrients and keeps logged additional values stable after reimport", async () => {
  const data = await readCnfDataset();
  await importCnf(deps.db, data);
  const a = await member();
  const food = catalogueFoodSchema.parse(
    (await a.get("food-catalogue?search=cheese%20souffle")).body.items.find(
      (f: { code: string }) => f.code === "2",
    ),
  );
  const source = data.foods.find((f) => f.code === food.code)!;
  expect(food.additionalNutrients?.sodiumMg).toBe(source.nutrients["307"]);
  expect(food.additionalNutrients?.vitaminCMg).toBe(source.nutrients["401"]);
  const entry = (
    await a
      .write("food-entries", {
        catalogueId: food.id,
        quantity: 50,
        portionId: "g",
        consumedAt: "2026-11-07T12:00:00Z",
      })
      .expect(201)
  ).body;
  expect(entry.additionalNutrientsSnapshot).toEqual(food.additionalNutrients);
  const changed = structuredClone(data);
  changed.foods.find((f) => f.code === food.code)!.nutrients["307"] = 999;
  try {
    await importCnf(deps.db, changed);
    expect(
      (await a.get(`food-catalogue/${food.id}`)).body.additionalNutrients
        .sodiumMg,
    ).toBe(999);
    const daily = (await a.get("nutrition/daily?date=2026-11-07")).body;
    expect(daily.totals.additionalNutrients.sodiumMg.value).toBeCloseTo(
      source.nutrients["307"]! * 0.5,
    );
  } finally {
    await importCnf(deps.db, data);
  }
});
