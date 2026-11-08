import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import request from "supertest";
import { mealPlanSchema } from "@168hours/contracts";
import { testApp, origin, commandHeaders } from "./helpers.js";
const { app, signUp } = testApp();
async function member() {
  const { cookie } = await signUp();
  await request(app).get("/api/v1/me").set("Cookie", cookie).expect(200);
  await request(app)
    .put("/api/v1/preferences")
    .set("Cookie", cookie)
    .set("Origin", origin)
    .set(commandHeaders(1))
    .send({
      timezone: "America/Edmonton",
      weekStartsOn: 1,
      weightUnit: "kg",
      distanceUnit: "km",
    })
    .expect(200);
  return {
    get: (p: string) => request(app).get(`/api/v1/${p}`).set("Cookie", cookie),
    write: (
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
        .send(data),
  };
}
it("schedules private meals across clock changes, separates planned nutrition, and atomically logs snapshots with replay protection", async () => {
  const a = await member(),
    b = await member();
  const f = (
    await a
      .write("post", "foods", {
        name: "Oats",
        servingAmount: 100,
        servingUnit: "g",
        calories: 200,
        fatG: 0,
      })
      .expect(201)
  ).body;
  const mealInput = {
    kind: "meal",
    name: "Oat bowl",
    ingredients: [{ foodId: f.id, quantity: 2 }],
    recipe: { yieldServings: 2, instructions: "Cook" },
  };
  const meal = (
    await a.write("post", "food-preparations", mealInput).expect(201)
  ).body;
  const input = {
    foodId: meal.id,
    scheduledAt: "2026-11-02T01:00:00Z",
    quantity: 1,
  }; // Nov 1, 19:00 under the shared Edmonton timezone rules
  const key = randomUUID();
  const plan = mealPlanSchema.parse(
    (await a.write("post", "meal-plans", input, 1, key).expect(201)).body,
  );
  expect(
    (await a.write("post", "meal-plans", input, 1, key).expect(201)).body.id,
  ).toBe(plan.id);
  expect(
    (await a.get("meal-plans?date=2026-11-01").expect(200)).body,
  ).toHaveLength(1);
  expect((await a.get("meal-plans?date=2026-11-02").expect(200)).body).toEqual(
    [],
  );
  expect((await b.get("meal-plans?date=2026-11-01").expect(200)).body).toEqual(
    [],
  );
  await b.write("post", "meal-plans", input).expect(404);
  await a.write("post", "meal-plans", { ...input, foodId: f.id }).expect(422);
  await request(app).get("/api/v1/meal-plans?date=2026-11-01").expect(401);
  const day = (await a.get("nutrition/daily?date=2026-11-01").expect(200)).body;
  expect(day.count).toBe(0);
  const activity = (
    await a.get("calendar/activity?from=2026-11-01&to=2026-11-01").expect(200)
  ).body;
  expect(activity.entries).toContainEqual(
    expect.objectContaining({
      source: { type: "meal_plan", id: plan.id },
      status: "planned",
      occurredAt: input.scheduledAt.replace("Z", ".000Z"),
    }),
  );
  const movedInput = { scheduledAt: "2026-11-03T01:00:00Z", quantity: 2 };
  await b.write("put", `meal-plans/${plan.id}`, movedInput).expect(404);
  const moved = mealPlanSchema.parse(
    (await a.write("put", `meal-plans/${plan.id}`, movedInput).expect(200))
      .body,
  );
  expect(moved.version).toBe(2);
  await a.write("put", `meal-plans/${plan.id}`, movedInput).expect(409);
  const log = {
    quantity: 1.5,
    foodVersion: meal.version,
    ingredientQuantities: [3],
    consumedAt: moved.scheduledAt,
    mealType: "other",
  };
  await a.write("post", `meal-plans/${plan.id}/log`, log).expect(409);
  await b
    .write("post", `meal-plans/${plan.id}/log`, log, moved.version)
    .expect(404);
  await a
    .write(
      "post",
      `meal-plans/${plan.id}/log`,
      { ...log, foodVersion: meal.version + 1 },
      moved.version,
    )
    .expect(409);
  await a
    .write(
      "post",
      `meal-plans/${plan.id}/log`,
      { ...log, ingredientQuantities: [1, 2] },
      moved.version,
    )
    .expect(422);
  expect((await a.get("meal-plans?date=2026-11-02")).body).toHaveLength(1);
  const logKey = randomUUID();
  const [first, replay] = await Promise.all([
    a.write("post", `meal-plans/${plan.id}/log`, log, moved.version, logKey),
    a.write("post", `meal-plans/${plan.id}/log`, log, moved.version, logKey),
  ]);
  expect(first.status).toBe(201);
  expect(replay.status).toBe(201);
  expect(replay.body.id).toBe(first.body.id);
  await a
    .write("post", `meal-plans/${plan.id}/log`, log, moved.version)
    .expect(404);
  expect((await a.get("meal-plans?date=2026-11-02")).body).toEqual([]);
  await a
    .write(
      "put",
      `food-preparations/${meal.id}`,
      { ...mealInput, ingredients: [{ foodId: f.id, quantity: 4 }] },
      meal.version,
    )
    .expect(200);
  const logged = (await a.get("nutrition/daily?date=2026-11-02").expect(200))
    .body;
  expect(logged.count).toBe(1);
  expect(logged.totals.calories.value).toBe(450);
  expect(logged.totals.fatG.value).toBe(0);
  expect(logged.totals.fiberG.value).toBeNull();
  expect(logged.entries[0].ingredientsSnapshot[0].quantity).toBe(3);
  const removed = (await a.write("post", "meal-plans", input).expect(201)).body;
  await b.write("delete", `meal-plans/${removed.id}`).expect(404);
  await a.write("delete", `meal-plans/${removed.id}`).expect(200);
  await a.get(`foods/${meal.id}`).expect(200);
});
it("keeps a plan when logging fails, and rejects archived meals", async () => {
  const a = await member();
  const f = (
    await a
      .write("post", "foods", {
        name: "Rice",
        servingAmount: 100,
        servingUnit: "g",
      })
      .expect(201)
  ).body;
  const meal = (
    await a
      .write("post", "food-preparations", {
        kind: "meal",
        name: "Rice bowl",
        ingredients: [{ foodId: f.id, quantity: 1 }],
      })
      .expect(201)
  ).body;
  const input = {
    foodId: meal.id,
    scheduledAt: "2026-11-08T01:00:00Z",
    quantity: 1,
  };
  const plan = (await a.write("post", "meal-plans", input).expect(201)).body;
  await a
    .write("post", `foods/${meal.id}/archive`, {}, meal.version)
    .expect(200);
  await a.write("post", "meal-plans", input).expect(422);
  await a
    .write("post", `meal-plans/${plan.id}/log`, {
      consumedAt: input.scheduledAt,
      quantity: 1,
    })
    .expect(422);
  expect((await a.get("meal-plans?date=2026-11-07")).body).toHaveLength(1);
  expect((await a.get("nutrition/daily?date=2026-11-07")).body.count).toBe(0);
});

it("reviews private weekly planned nutrition, copies exactly once, and follows account week boundaries", async () => {
  const a = await member(),
    b = await member();
  const f = (
    await a
      .write("post", "foods", {
        name: "Planner oats",
        servingAmount: 100,
        servingUnit: "g",
        calories: 200,
        fatG: 0,
      })
      .expect(201)
  ).body;
  const meal = (
    await a
      .write("post", "food-preparations", {
        kind: "meal",
        name: "Planner bowl",
        ingredients: [{ foodId: f.id, quantity: 1 }],
      })
      .expect(201)
  ).body;
  const plan = (
    await a
      .write("post", "meal-plans", {
        foodId: meal.id,
        scheduledAt: "2026-11-04T18:00:00Z",
        quantity: 2,
      })
      .expect(201)
  ).body;
  const before = (await a.get("meal-plans/week?date=2026-11-04").expect(200))
    .body;
  expect(before.weekStart).toBe("2026-11-02");
  expect(before.days).toHaveLength(7);
  expect(before.totals.calories).toEqual({ value: 400, unknownCount: 0 });
  expect(before.totals.fatG.value).toBe(0);
  expect(before.totals.fiberG).toEqual({ value: null, unknownCount: 1 });
  expect(before.days[0].totals.calories.value).toBe(0);
  expect(
    (await b.get("meal-plans/week?date=2026-11-04")).body.days.every(
      (d: { plans: unknown[] }) => d.plans.length === 0,
    ),
  ).toBe(true);
  const copy = { scheduledAt: "2026-11-05T18:00:00Z", quantity: 1 };
  await b.write("post", `meal-plans/${plan.id}/copy`, copy).expect(404);
  await a.write("post", `meal-plans/${plan.id}/copy`, copy, 99).expect(409);
  const key = randomUUID();
  const copied = (
    await a
      .write("post", `meal-plans/${plan.id}/copy`, copy, plan.version, key)
      .expect(201)
  ).body;
  expect(
    (
      await a
        .write("post", `meal-plans/${plan.id}/copy`, copy, plan.version, key)
        .expect(201)
    ).body.id,
  ).toBe(copied.id);
  const after = (await a.get("meal-plans/week?date=2026-11-04")).body;
  expect(after.totals.calories.value).toBe(600);
  expect(after.days.flatMap((d: { plans: unknown[] }) => d.plans)).toHaveLength(
    2,
  );
  expect((await a.get("nutrition/daily?date=2026-11-04")).body.count).toBe(0);
  await a
    .write(
      "put",
      `meal-plans/${copied.id}`,
      { ...copy, scheduledAt: "2026-11-09T18:00:00Z" },
      copied.version,
    )
    .expect(200);
  expect(
    (await a.get("meal-plans/week?date=2026-11-09")).body.totals.calories.value,
  ).toBe(200);
  await a
    .write(
      "put",
      "preferences",
      {
        timezone: "America/Denver",
        weekStartsOn: 0,
        weightUnit: "kg",
        distanceUnit: "km",
      },
      2,
    )
    .expect(200);
  const sunday = (await a.get("meal-plans/week?date=2026-11-04")).body;
  expect(sunday.weekStart).toBe("2026-11-01");
  expect(sunday.timezone).toBe("America/Denver");
  await a
    .write("post", `foods/${meal.id}/archive`, {}, meal.version)
    .expect(200);
  expect(
    (await a.get("meal-plans/week?date=2026-11-04")).body.days[3].plans[0]
      .archived,
  ).toBe(true);
  await a
    .write("post", `meal-plans/${plan.id}/copy`, copy, plan.version)
    .expect(422);
  await request(app).get("/api/v1/meal-plans/week?date=2026-11-04").expect(401);
});

it("repeats meals with scoped edits, exclusions, private revisions and immutable consumed snapshots", async () => {
  const a = await member(),
    b = await member();
  const f = (
    await a
      .write("post", "foods", {
        name: "Repeat oats",
        servingAmount: 100,
        servingUnit: "g",
        calories: 200,
        fatG: 0,
      })
      .expect(201)
  ).body;
  const meal = (
    await a
      .write("post", "food-preparations", {
        kind: "meal",
        name: "Daily bowl",
        ingredients: [{ foodId: f.id, quantity: 1 }],
      })
      .expect(201)
  ).body;
  const rule = {
    timezone: "America/Edmonton",
    startDate: "2026-11-02",
    untilDate: "2026-11-08",
    startMinute: 720,
    frequency: "daily",
    interval: 1,
    weekdays: [1],
  };
  const input = {
    foodId: meal.id,
    scheduledAt: "2026-11-02T18:00:00Z",
    quantity: 1,
    repeat: rule,
  };
  const key = randomUUID();
  const first = mealPlanSchema.parse(
    (await a.write("post", "meal-plans", input, 1, key).expect(201)).body,
  );
  expect(
    (await a.write("post", "meal-plans", input, 1, key).expect(201)).body.id,
  ).toBe(first.id);
  const get = async (date: string) =>
    mealPlanSchema.parse(
      (await a.get(`meal-plans?date=${date}`).expect(200)).body[0],
    );
  const series = async (id: string) =>
    (await a.get(`meal-series/${id}`).expect(200)).body;
  const parent = await series(first.seriesId!);
  await b.get(`meal-series/${first.seriesId}`).expect(404);
  await b
    .write(
      "put",
      `meal-plans/${first.id}`,
      {
        scheduledAt: first.scheduledAt,
        quantity: 2,
        scope: "all",
        seriesVersion: parent.version,
        repeat: rule,
      },
      first.version,
    )
    .expect(404);
  const log = { consumedAt: first.scheduledAt, quantity: 1 };
  await a
    .write("post", `meal-plans/${first.id}/log`, log, first.version)
    .expect(201);
  const third = await get("2026-11-03");
  await a
    .write("delete", `meal-plans/${third.id}`, {}, third.version)
    .expect(200);
  let fourth = await get("2026-11-04");
  await a
    .write(
      "put",
      `meal-plans/${fourth.id}`,
      { scheduledAt: fourth.scheduledAt, quantity: 3 },
      fourth.version,
    )
    .expect(200);
  let fifth = await get("2026-11-05");
  const edit = {
    scheduledAt: fifth.scheduledAt,
    quantity: 2,
    scope: "all",
    seriesVersion: parent.version,
    repeat: rule,
  };
  await a
    .write("put", `meal-plans/${fifth.id}`, edit, fifth.version)
    .expect(409);
  const fresh = await series(first.seriesId!);
  await a
    .write(
      "put",
      `meal-plans/${fifth.id}`,
      { ...edit, seriesVersion: fresh.version },
      fifth.version,
    )
    .expect(200);
  expect((await a.get("meal-plans?date=2026-11-02")).body).toEqual([]);
  expect((await a.get("meal-plans?date=2026-11-03")).body).toEqual([]);
  fourth = await get("2026-11-04");
  expect(fourth.quantity).toBe(3);
  expect(fourth.isException).toBe(true);
  fifth = await get("2026-11-05");
  expect(fifth.quantity).toBe(2);
  const snapshot = (await a.get("nutrition/daily?date=2026-11-02")).body;
  expect(snapshot.count).toBe(1);
  expect(snapshot.totals.calories.value).toBe(200);
  expect(snapshot.totals.fiberG.value).toBeNull();
  const nextRule = {
    ...rule,
    startDate: "2026-11-05",
    untilDate: "2026-11-19",
    frequency: "weekly",
    weekdays: [4],
  };
  const next = mealPlanSchema.parse(
    (
      await a
        .write(
          "put",
          `meal-plans/${fifth.id}`,
          {
            scheduledAt: fifth.scheduledAt,
            quantity: 4,
            scope: "following",
            seriesVersion: (await series(first.seriesId!)).version,
            repeat: nextRule,
          },
          fifth.version,
        )
        .expect(200)
    ).body,
  );
  expect(next.seriesId).not.toBe(first.seriesId);
  expect((await get("2026-11-04")).seriesId).toBe(first.seriesId);
  expect((await a.get("meal-plans?date=2026-11-06")).body).toEqual([]);
  const twelfth = await get("2026-11-12");
  expect(twelfth.quantity).toBe(4);
  const copy = (
    await a
      .write(
        "post",
        `meal-plans/${twelfth.id}/copy`,
        { scheduledAt: "2026-11-13T18:00:00Z", quantity: 1 },
        twelfth.version,
      )
      .expect(201)
  ).body;
  expect(copy.seriesId).toBeNull();
  await a
    .write(
      "delete",
      `meal-plans/${twelfth.id}`,
      {
        scope: "following",
        seriesVersion: (await series(next.seriesId!)).version,
      },
      twelfth.version,
    )
    .expect(200);
  expect((await a.get("meal-plans?date=2026-11-19")).body).toEqual([]);
  const left = await get("2026-11-05");
  await a
    .write(
      "delete",
      `meal-plans/${left.id}`,
      { scope: "all", seriesVersion: (await series(next.seriesId!)).version },
      left.version,
    )
    .expect(200);
  expect((await a.get("meal-plans?date=2026-11-05")).body).toEqual([]);
  const exception = await get("2026-11-04");
  expect(exception.quantity).toBe(3);
  const originalParent = await series(first.seriesId!);
  const changed = mealPlanSchema.parse(
    (
      await a
        .write(
          "put",
          `meal-plans/${exception.id}`,
          {
            scheduledAt: exception.scheduledAt,
            quantity: 4,
            scope: "all",
            seriesVersion: originalParent.version,
            repeat: originalParent.rule,
          },
          exception.version,
        )
        .expect(200)
    ).body,
  );
  expect(changed.quantity).toBe(4);
  expect(changed.isException).toBe(false);
  const finalParent = await series(first.seriesId!);
  await a
    .write(
      "put",
      `meal-plans/${changed.id}`,
      {
        scheduledAt: changed.scheduledAt,
        quantity: 4,
        scope: "all",
        seriesVersion: finalParent.version,
        repeat: null,
      },
      changed.version,
    )
    .expect(200);
  expect((await get("2026-11-04")).seriesId).toBeNull();
  expect((await a.get("nutrition/daily?date=2026-11-02")).body.count).toBe(1);
});

it("uses Calendar recurrence clock rules and validates bounded schedules and standalone conversion", async () => {
  const a = await member();
  await a
    .write(
      "put",
      "preferences",
      {
        timezone: "America/Denver",
        weekStartsOn: 1,
        weightUnit: "kg",
        distanceUnit: "km",
      },
      2,
    )
    .expect(200);
  const food = (
    await a
      .write("post", "foods", {
        name: "Breakfast",
        servingAmount: 1,
        servingUnit: "serving",
      })
      .expect(201)
  ).body;
  const meal = (
    await a
      .write("post", "food-preparations", {
        kind: "meal",
        name: "Breakfast meal",
        ingredients: [{ foodId: food.id, quantity: 1 }],
      })
      .expect(201)
  ).body;
  const rule = {
    timezone: "America/Denver",
    startDate: "2026-03-07",
    untilDate: "2026-03-10",
    startMinute: 150,
    frequency: "daily",
    interval: 1,
    weekdays: [6],
  };
  const input = {
    foodId: meal.id,
    scheduledAt: "2026-03-07T09:30:00Z",
    quantity: 1,
    repeat: rule,
  };
  await a
    .write("post", "meal-plans", {
      ...input,
      repeat: { ...rule, untilDate: "2027-03-08" },
    })
    .expect(422);
  await a
    .write("post", "meal-plans", {
      ...input,
      repeat: { ...rule, frequency: "weekly", weekdays: [] },
    })
    .expect(422);
  await a
    .write("post", "meal-plans", {
      ...input,
      repeat: { ...rule, timezone: "America/Edmonton" },
    })
    .expect(422);
  const plain = mealPlanSchema.parse(
    (
      await a
        .write("post", "meal-plans", {
          foodId: meal.id,
          scheduledAt: input.scheduledAt,
          quantity: 1,
        })
        .expect(201)
    ).body,
  );
  const repeated = mealPlanSchema.parse(
    (
      await a
        .write(
          "put",
          `meal-plans/${plain.id}`,
          { scheduledAt: input.scheduledAt, quantity: 1, repeat: rule },
          plain.version,
        )
        .expect(200)
    ).body,
  );
  expect(repeated.id).toBe(plain.id);
  expect((await a.get("meal-plans?date=2026-03-08")).body).toEqual([]);
  const ninth = mealPlanSchema.parse(
    (await a.get("meal-plans?date=2026-03-09")).body[0],
  );
  expect(ninth.scheduledAt).toBe("2026-03-09T08:30:00.000Z");
  const standalone = mealPlanSchema.parse(
    (
      await a
        .write(
          "put",
          `meal-plans/${ninth.id}`,
          { scheduledAt: ninth.scheduledAt, quantity: 2, repeat: null },
          ninth.version,
        )
        .expect(200)
    ).body,
  );
  expect(standalone.seriesId).toBeNull();
  const parent = (await a.get(`meal-series/${repeated.seriesId}`)).body;
  await a
    .write(
      "put",
      `meal-plans/${repeated.id}`,
      {
        scheduledAt: repeated.scheduledAt,
        quantity: 3,
        scope: "all",
        seriesVersion: parent.version,
        repeat: rule,
      },
      repeated.version,
    )
    .expect(200);
  expect((await a.get("meal-plans?date=2026-03-09")).body).toHaveLength(1);
  expect((await a.get("meal-plans?date=2026-03-09")).body[0].id).toBe(
    standalone.id,
  );
  const tenth = mealPlanSchema.parse(
    (await a.get("meal-plans?date=2026-03-10")).body[0],
  );
  await a
    .write(
      "put",
      `meal-plans/${tenth.id}`,
      { scheduledAt: "2026-03-10T10:00:00Z", quantity: 4 },
      tenth.version,
    )
    .expect(200);
  const anchor = mealPlanSchema.parse(
    (await a.get("meal-plans?date=2026-03-07")).body[0],
  );
  const ending = (await a.get(`meal-series/${anchor.seriesId}`)).body;
  await a
    .write(
      "put",
      `meal-plans/${anchor.id}`,
      {
        scheduledAt: anchor.scheduledAt,
        quantity: anchor.quantity,
        repeat: null,
        scope: "all",
        seriesVersion: ending.version,
      },
      anchor.version,
    )
    .expect(200);
  const independent = mealPlanSchema.parse(
    (await a.get("meal-plans?date=2026-03-10")).body[0],
  );
  expect(independent.seriesId).toBeNull();
  expect(independent.quantity).toBe(4);
  expect(independent.scheduledAt).toBe("2026-03-10T10:00:00.000Z");
});
