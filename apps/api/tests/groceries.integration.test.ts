import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import request from "supertest";
import { groceryListSchema } from "@168hours/contracts";
import { testApp, origin, commandHeaders } from "./helpers.js";
const { app, signUp } = testApp();
async function member() {
  const { cookie } = await signUp();
  await request(app).get("/api/v1/me").set("Cookie", cookie).expect(200);
  const write = (
    method: "post" | "put" | "delete",
    p: string,
    data: object = {},
    version = 1,
    key = randomUUID(),
  ) =>
    request(app)
      [method](`/api/v1/${p}`)
      .set("Cookie", cookie)
      .set("Origin", origin)
      .set({ ...commandHeaders(version), "Idempotency-Key": key })
      .send(data);
  await write("put", "preferences", {
    timezone: "America/Edmonton",
    weekStartsOn: 1,
    weightUnit: "kg",
    distanceUnit: "km",
  }).expect(200);
  return {
    write,
    get: (p: string) => request(app).get(`/api/v1/${p}`).set("Cookie", cookie),
  };
}
it("generates private stable groceries from repeating meals and nested batch portions with exact retries", async () => {
  const a = await member(),
    b = await member();
  const rice = (
    await a
      .write("post", "foods", {
        name: "Rice",
        servingAmount: 100,
        servingUnit: "g",
        calories: null,
      })
      .expect(201)
  ).body;
  const sauce = (
    await a
      .write("post", "food-preparations", {
        kind: "meal",
        name: "Sauce",
        ingredients: [{ foodId: rice.id, quantity: 2 }],
        recipe: { yieldServings: 2, instructions: "Cook" },
      })
      .expect(201)
  ).body;
  const input = {
    kind: "meal",
    name: "Bowl",
    ingredients: [
      { foodId: rice.id, quantity: 2 },
      { foodId: sauce.id, quantity: 2 },
    ],
    recipe: { yieldServings: 4, instructions: "Mix" },
  };
  const meal = (await a.write("post", "food-preparations", input).expect(201))
    .body;
  await a
    .write("post", "meal-plans", {
      foodId: meal.id,
      quantity: 2,
      scheduledAt: "2026-11-02T18:00:00Z",
      repeat: {
        timezone: "America/Edmonton",
        startDate: "2026-11-02",
        untilDate: "2026-11-03",
        startMinute: 720,
        frequency: "daily",
        interval: 1,
        weekdays: [1],
      },
    })
    .expect(201);
  // Outside the account-local range: Nov 1 just before midnight.
  await a
    .write("post", "meal-plans", {
      foodId: meal.id,
      quantity: 100,
      scheduledAt: "2026-11-02T05:59:00Z",
    })
    .expect(201);
  const generate = {
      name: "Weekly groceries",
      from: "2026-11-02",
      to: "2026-11-03",
    },
    key = randomUUID();
  const list = groceryListSchema.parse(
    (
      await a
        .write("post", "grocery-lists/from-plans", generate, 1, key)
        .expect(201)
    ).body,
  );
  expect(list.items).toHaveLength(1);
  expect(list.items[0]).toMatchObject({
    name: "Rice",
    quantity: 400,
    unit: "g",
    checked: false,
  });
  expect(
    (
      await a
        .write("post", "grocery-lists/from-plans", generate, 1, key)
        .expect(201)
    ).body.id,
  ).toBe(list.id);
  expect((await a.get("grocery-lists")).body.items).toHaveLength(1);
  expect((await b.get("grocery-lists")).body.items).toEqual([]);
  await b.get(`grocery-lists/${list.id}`).expect(404);
  await b
    .write(
      "put",
      `grocery-lists/${list.id}`,
      { name: list.name, items: [] },
      list.version,
    )
    .expect(404);
  await b
    .write("delete", `grocery-lists/${list.id}`, {}, list.version)
    .expect(404);
  await b.write("post", "grocery-lists/from-plans", generate).expect(422);
  await request(app).get("/api/v1/grocery-lists").expect(401);
  const checked = {
    name: list.name,
    items: list.items.map((i) => ({ ...i, checked: true })),
  };
  const updateKey = randomUUID();
  const updated = groceryListSchema.parse(
    (
      await a
        .write(
          "put",
          `grocery-lists/${list.id}`,
          checked,
          list.version,
          updateKey,
        )
        .expect(200)
    ).body,
  );
  expect(
    (
      await a
        .write(
          "put",
          `grocery-lists/${list.id}`,
          checked,
          list.version,
          updateKey,
        )
        .expect(200)
    ).body.version,
  ).toBe(updated.version);
  await a
    .write("put", `grocery-lists/${list.id}`, checked, list.version)
    .expect(409);
  await a
    .write(
      "put",
      `food-preparations/${meal.id}`,
      { ...input, ingredients: [{ foodId: rice.id, quantity: 10 }] },
      meal.version,
    )
    .expect(200);
  const retained = groceryListSchema.parse(
    (await a.get(`grocery-lists/${list.id}`)).body,
  );
  expect(retained.items[0]).toMatchObject({ quantity: 400, checked: true });
  const fresh = (
    await a.write("post", "grocery-lists/from-plans", generate).expect(201)
  ).body;
  expect(fresh.items[0].quantity).toBe(1000);
  expect((await a.get("nutrition/daily?date=2026-11-02")).body.count).toBe(0);
  await a
    .write("delete", `grocery-lists/${list.id}`, {}, updated.version)
    .expect(200);
  await a.get(`grocery-lists/${list.id}`).expect(404);
  expect((await a.get("meal-plans?date=2026-11-02")).body).toHaveLength(1);
});
it("supports manual lists and rejects invalid ranges, duplicate item identities and empty-plan generation", async () => {
  const a = await member();
  const item = {
    id: randomUUID(),
    name: "Dish soap",
    quantity: null,
    unit: "",
    checked: false,
  };
  const list = (
    await a
      .write("post", "grocery-lists", { name: "Shopping", items: [item] })
      .expect(201)
  ).body;
  expect(list.items[0].quantity).toBeNull();
  await a
    .write(
      "put",
      `grocery-lists/${list.id}`,
      { name: "Shopping", items: [item, item] },
      list.version,
    )
    .expect(422);
  await a
    .write("post", "grocery-lists", {
      name: "Shopping",
      items: [{ ...item, quantity: 0 }],
    })
    .expect(422);
  await a
    .write("post", "grocery-lists/from-plans", {
      name: "Long",
      from: "2026-11-01",
      to: "2026-12-02",
    })
    .expect(422);
  await a
    .write("post", "grocery-lists/from-plans", {
      name: "Empty",
      from: "2026-11-01",
      to: "2026-11-02",
    })
    .expect(422);
  expect((await a.get("grocery-lists?limit=1")).body.items).toHaveLength(1);
});
