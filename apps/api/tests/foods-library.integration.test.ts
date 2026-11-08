import { randomUUID } from "node:crypto";
import { beforeAll, expect, it } from "vitest";
import request from "supertest";
import { testApp, origin, commandHeaders } from "./helpers.js";
import {
  importCnf,
  readCnfDataset,
} from "../src/modules/nutrition/catalogue-import.repository.js";
const { app, deps, signUp } = testApp("core");
beforeAll(async () => {
  await importCnf(deps.db, await readCnfDataset());
});
async function member() {
  const { cookie } = await signUp();
  return {
    get: (path: string) =>
      request(app).get(`/api/v1/${path}`).set("Cookie", cookie),
    write: (
      path: string,
      data: object,
      version = 1,
      key = randomUUID(),
      method: "post" | "put" = "post",
    ) =>
      request(app)
        [method](`/api/v1/${path}`)
        .set("Cookie", cookie)
        .set("Origin", origin)
        .set({ ...commandHeaders(version), "Idempotency-Key": key })
        .send(data),
  };
}
it("browse/search and catalogue favourites are account-private, revision checked and idempotent without copying foods", async () => {
  const a = await member(),
    b = await member();
  await request(app).get("/api/v1/food-catalogue?browse=true").expect(401);
  const first = (await a.get("food-catalogue?browse=true&limit=3").expect(200))
    .body;
  const next = (
    await a.get("food-catalogue?browse=true&limit=3&offset=3").expect(200)
  ).body;
  expect(first.total).toBe(5993);
  expect(
    new Set([...first.items, ...next.items].map((f: { id: string }) => f.id))
      .size,
  ).toBe(6);
  const source = first.items[0];
  expect(source).toMatchObject({ favourite: false, favouriteVersion: 1 });
  const key = randomUUID();
  const changed = (
    await a
      .write(
        `food-catalogue/${source.id}/favourite`,
        { favourite: true },
        1,
        key,
      )
      .expect(200)
  ).body;
  expect(changed).toMatchObject({ favourite: true, version: 2 });
  expect(
    (
      await a
        .write(
          `food-catalogue/${source.id}/favourite`,
          { favourite: true },
          1,
          key,
        )
        .expect(200)
    ).body,
  ).toEqual(changed);
  await a
    .write(`food-catalogue/${source.id}/favourite`, { favourite: false }, 1)
    .expect(409);
  const ownedPreference = (
    await a.get(`food-catalogue/${source.id}`).expect(200)
  ).body;
  expect(ownedPreference).toMatchObject({
    favourite: true,
    favouriteVersion: 2,
    version: source.version,
    calories: source.calories,
  });
  expect((await b.get(`food-catalogue/${source.id}`)).body).toMatchObject({
    favourite: false,
    favouriteVersion: 1,
  });
  expect(
    (await a.get("food-catalogue?browse=true&favourite=true")).body.items.map(
      (f: { id: string }) => f.id,
    ),
  ).toEqual([source.id]);
  expect(
    (await b.get("food-catalogue?browse=true&favourite=true")).body.total,
  ).toBe(0);
  expect((await a.get("foods?kind=food")).body.items).toEqual([]);
  await a
    .write(`food-catalogue/${source.id}/favourite`, { favourite: false }, 2)
    .expect(200);
  await a
    .write(`food-catalogue/${source.id}/favourite`, { favourite: true }, 1)
    .expect(409);
  expect((await a.get(`food-catalogue/${source.id}`)).body).toMatchObject({
    favourite: false,
    favouriteVersion: 3,
  });
  await a
    .write(`food-catalogue/${randomUUID()}/favourite`, { favourite: true })
    .expect(404);
  await a.get("food-catalogue?browse=true&limit=1000").expect(422);
});
it("brand and restaurant foods search and log with unknown nutrition, isolate owners and preserve metadata snapshots", async () => {
  const a = await member(),
    b = await member();
  const input = {
    name: "Burger order",
    brand: "Example brand",
    restaurant: "Corner diner",
    servingAmount: 1,
    servingUnit: "item",
    calories: 450,
    proteinG: null,
    carbsG: 0,
    fatG: 18,
    fiberG: null,
  };
  const food = (await a.write("foods", input).expect(201)).body;
  for (const query of ["Burger", "Example brand", "Corner diner"]) {
    expect(
      (
        await a.get(`foods?kind=food&search=${encodeURIComponent(query)}`)
      ).body.items.map((f: { id: string }) => f.id),
    ).toContain(food.id);
    expect(
      (await b.get(`foods?kind=food&search=${encodeURIComponent(query)}`)).body
        .items,
    ).toEqual([]);
  }
  await b.get(`foods/${food.id}`).expect(404);
  await b
    .write(`foods/${food.id}`, input, food.version, randomUUID(), "put")
    .expect(404);
  const entry = (
    await a
      .write("food-entries", {
        foodId: food.id,
        foodVersion: food.version,
        quantity: 2,
        consumedAt: "2026-11-07T18:00:00Z",
      })
      .expect(201)
  ).body;
  expect(entry).toMatchObject({
    brandSnapshot: "Example brand",
    restaurantSnapshot: "Corner diner",
    caloriesSnapshot: 450,
    proteinGSnapshot: null,
    carbsGSnapshot: 0,
  });
  const copied = (
    await a
      .write(`food-entries/${entry.id}/repeat`, {
        quantity: 1,
        consumedAt: "2026-11-08T18:00:00Z",
      })
      .expect(201)
  ).body;
  expect(copied).toMatchObject({
    brandSnapshot: "Example brand",
    restaurantSnapshot: "Corner diner",
    caloriesSnapshot: 450,
  });
  const meal = (
    await a
      .write("food-preparations", {
        name: "Restaurant lunch",
        kind: "meal",
        ingredients: [{ foodId: food.id, quantity: 1 }],
      })
      .expect(201)
  ).body;
  expect(meal.ingredients[0]).toMatchObject({
    brand: "Example brand",
    restaurant: "Corner diner",
    proteinG: null,
    carbsG: 0,
  });
  await a
    .write(
      `foods/${food.id}`,
      { ...input, brand: "New brand", restaurant: "New diner", calories: 600 },
      food.version,
      randomUUID(),
      "put",
    )
    .expect(200);
  expect((await a.get(`food-entries/${entry.id}`)).body).toMatchObject({
    brandSnapshot: "Example brand",
    restaurantSnapshot: "Corner diner",
    caloriesSnapshot: 450,
  });
  expect((await a.get(`foods/${meal.id}`)).body.ingredients[0]).toMatchObject({
    restaurant: "Corner diner",
    calories: 450,
  });
  await a.write("foods", { ...input, brand: " ".repeat(2) }).expect(422);
  await a.write("foods", { ...input, restaurant: "x".repeat(121) }).expect(422);
});
