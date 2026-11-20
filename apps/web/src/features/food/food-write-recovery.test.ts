import { afterEach, beforeEach, expect, it, vi } from "vitest";
const owner = "00000000-0000-4000-8000-000000000001",
  key = "00000000-0000-4000-8000-000000000002",
  other = "00000000-0000-4000-8000-000000000003";
let storage: Record<string, string>;
const input = {
  name: "Test food",
  servingAmount: 100,
  servingUnit: "g" as const,
  calories: 0,
  proteinG: null,
  carbsG: null,
  fatG: null,
  fiberG: null,
};
const food = {
  ...input,
  id: other,
  version: 1,
  createdAt: "2026-10-23T12:00:00Z",
  updatedAt: "2026-10-23T12:00:00Z",
  kind: "food",
  favourite: false,
  archivedAt: null,
  ingredients: [],
  yieldServings: 1,
  notes: null,
  recipe: null,
  hasPhoto: false,
};
beforeEach(() => {
  vi.resetModules();
  storage = {};
  vi.stubGlobal("window", { dispatchEvent: () => true });
  vi.stubGlobal("sessionStorage", {
    getItem: (k: string) => storage[k] ?? null,
    setItem: (k: string, v: string) => {
      storage[k] = v;
    },
    removeItem: (k: string) => {
      delete storage[k];
    },
  });
});
afterEach(() => vi.unstubAllGlobals());
it("replays the exact canonical body, key and revision after refresh", async () => {
  let recovery = await import("./food-write-recovery");
  recovery.setFoodWriteOwner(owner);
  const fetch = vi.fn().mockRejectedValueOnce(new Error("lost response"));
  vi.stubGlobal("fetch", fetch);
  await expect(
    recovery.foodApi.updateFood(other, input, 7, key),
  ).rejects.toThrow();
  expect(recovery.pendingFoodWrite()).toMatchObject({
    key,
    version: '"7"',
    method: "PUT",
  });
  vi.resetModules();
  recovery = await import("./food-write-recovery");
  recovery.setFoodWriteOwner(owner);
  fetch
    .mockResolvedValueOnce(Response.json({ user: { id: owner } }))
    .mockResolvedValueOnce(Response.json(food));
  await recovery.retryFoodWrite();
  expect(fetch.mock.calls[2]![1].body).toBe(fetch.mock.calls[0]![1].body);
  expect(fetch.mock.calls[2]![1].headers).toMatchObject({
    "Idempotency-Key": key,
    "If-Match": '"7"',
  });
  expect(recovery.pendingFoodWrite()).toBeNull();
});
it("blocks sending when the recovery receipt cannot be retained", async () => {
  const recovery = await import("./food-write-recovery");
  recovery.setFoodWriteOwner(owner);
  vi.stubGlobal("sessionStorage", {
    getItem: () => null,
    setItem: () => {
      throw new Error("storage unavailable");
    },
  });
  const fetch = vi.fn();
  vi.stubGlobal("fetch", fetch);
  await expect(recovery.foodApi.createFood(input, key)).rejects.toThrow();
  expect(fetch).not.toHaveBeenCalled();
});
it("isolates accounts and checks the active server account before replaying", async () => {
  const recovery = await import("./food-write-recovery");
  recovery.setFoodWriteOwner(owner);
  const fetch = vi
    .fn()
    .mockResolvedValueOnce(Response.json({}, { status: 503 }));
  vi.stubGlobal("fetch", fetch);
  await expect(recovery.foodApi.createFood(input, key)).rejects.toThrow();
  recovery.setFoodWriteOwner(other);
  expect(recovery.pendingFoodWrite()).toBeNull();
  recovery.setFoodWriteOwner(owner);
  fetch.mockResolvedValueOnce(Response.json({ user: { id: other } }));
  await expect(recovery.retryFoodWrite()).rejects.toThrow("original account");
  expect(fetch).toHaveBeenCalledTimes(2);
  expect(recovery.pendingFoodWrite()?.key).toBe(key);
  expect(Object.values(storage).join(" ")).not.toMatch(
    /cookie|authorization|password/i,
  );
});
it("retains unknown successful responses and clears definitive conflicts", async () => {
  const recovery = await import("./food-write-recovery");
  recovery.setFoodWriteOwner(owner);
  const fetch = vi.fn().mockResolvedValueOnce(new Response(""));
  vi.stubGlobal("fetch", fetch);
  await expect(recovery.foodApi.createFood(input, key)).rejects.toThrow();
  expect(recovery.pendingFoodWrite()?.key).toBe(key);
  fetch.mockResolvedValueOnce(
    Response.json(
      { error: { code: "STALE_REVISION", message: "stale" } },
      { status: 409 },
    ),
  );
  await expect(recovery.foodApi.createFood(input, key)).rejects.toThrow(
    "stale",
  );
  expect(recovery.pendingFoodWrite()).toBeNull();
});
it("rejects unsafe recovered routes, invalid payloads and missing update revisions", async () => {
  const { parseFoodWrite } = await import("./food-write-recovery");
  const pending = {
    owner,
    key,
    path: "/api/v1/foods",
    method: "POST",
    version: null,
    body: JSON.stringify(input),
  };
  expect(parseFoodWrite(pending)).toEqual(pending);
  for (const bad of [
    { ...pending, path: "https://evil.invalid/api/v1/foods" },
    { ...pending, path: "/api/v1/tasks" },
    { ...pending, body: '{"name":"invalid"}' },
    { ...pending, path: `/api/v1/foods/${other}`, method: "PUT" },
  ])
    expect(() => parseFoodWrite(bad)).toThrow();
});
it("retains direct catalogue references and goal revisions in recovery", async () => {
  const recovery = await import("./food-write-recovery");
  recovery.setFoodWriteOwner(owner);
  const fetch = vi.fn().mockRejectedValueOnce(new Error("lost response"));
  vi.stubGlobal("fetch", fetch);
  await expect(
    recovery.foodApi.saveNutritionGoals(
      { calories: 2000, proteinG: null, carbsG: null, fatG: null, fiberG: 30 },
      1,
      key,
    ),
  ).rejects.toThrow();
  expect(recovery.pendingFoodWrite()).toMatchObject({
    path: "/api/v1/nutrition-goals",
    version: '"1"',
    key,
  });
  fetch
    .mockResolvedValueOnce(Response.json({ user: { id: owner } }))
    .mockResolvedValueOnce(
      Response.json({
        version: 2,
        calories: 2000,
        proteinG: null,
        carbsG: null,
        fatG: null,
        fiberG: 30,
      }),
    );
  expect(JSON.parse(recovery.pendingFoodWrite()!.body!).fiberG).toBe(30);
  expect(await recovery.retryFoodWrite()).toEqual({ view: "day" });
  expect(recovery.pendingFoodWrite()).toBeNull();
  expect(
    recovery.parseFoodWrite({
      owner,
      path: "/api/v1/food-entries",
      method: "POST",
      key,
      version: null,
      body: JSON.stringify({
        catalogueId: other,
        quantity: 50,
        portionId: "g",
        consumedAt: "2026-11-03T12:00:00Z",
      }),
    }).path,
  ).toBe("/api/v1/food-entries");
});

it("catalogue favourite recovery accepts only the exact revision-checked preference command", async () => {
  const recovery = await import("./food-write-recovery");
  const pending = {
    owner,
    path: `/api/v1/food-catalogue/${crypto.randomUUID()}/favourite`,
    method: "POST",
    key: crypto.randomUUID(),
    version: '"1"',
    body: JSON.stringify({ favourite: true }),
  };
  expect(recovery.parseFoodWrite(pending)).toEqual(pending);
  expect(() =>
    recovery.parseFoodWrite({ ...pending, version: null }),
  ).toThrow();
  expect(() =>
    recovery.parseFoodWrite({ ...pending, method: "PUT" }),
  ).toThrow();
  expect(() =>
    recovery.parseFoodWrite({
      ...pending,
      body: JSON.stringify({ favourite: true, calories: 99 }),
    }),
  ).toThrow();
});

it("retains and replays scheduled meals and validates versioned plan operations", async () => {
  const recovery = await import("./food-write-recovery");
  recovery.setFoodWriteOwner(owner);
  const input = {
    foodId: other,
    scheduledAt: "2026-11-08T01:00:00Z",
    quantity: 2,
  };
  const fetch = vi.fn().mockRejectedValueOnce(new Error("lost response"));
  vi.stubGlobal("fetch", fetch);
  await expect(recovery.foodApi.scheduleMeal(input, key)).rejects.toThrow();
  expect(recovery.pendingFoodWrite()).toMatchObject({
    path: "/api/v1/meal-plans",
    key,
    version: null,
  });
  fetch
    .mockResolvedValueOnce(Response.json({ user: { id: owner } }))
    .mockResolvedValueOnce(
      Response.json({
        ...input,
        id: other,
        version: 1,
        name: "Dinner",
        createdAt: input.scheduledAt,
        updatedAt: input.scheduledAt,
      }),
    );
  await expect(recovery.retryFoodWrite()).resolves.toEqual({
    view: "day",
    at: input.scheduledAt,
  });
  expect(fetch.mock.calls[2]![1].body).toBe(fetch.mock.calls[0]![1].body);
  const base = {
    owner,
    key,
    path: `/api/v1/meal-plans/${other}/log`,
    method: "POST",
    version: '"3"',
    body: JSON.stringify({
      quantity: 1,
      consumedAt: input.scheduledAt,
      mealType: "other",
    }),
  };
  expect(recovery.parseFoodWrite(base)).toEqual(base);
  const copy = {
    ...base,
    path: `/api/v1/meal-plans/${other}/copy`,
    body: JSON.stringify({ scheduledAt: input.scheduledAt, quantity: 2 }),
  };
  expect(recovery.parseFoodWrite(copy)).toEqual(copy);
  expect(() => recovery.parseFoodWrite({ ...copy, version: null })).toThrow();

  const repeating = {
    ...copy,
    method: "PUT",
    path: `/api/v1/meal-plans/${other}`,
    body: JSON.stringify({
      scheduledAt: input.scheduledAt,
      quantity: 2,
      scope: "following",
      seriesVersion: 3,
      repeat: {
        timezone: "America/Edmonton",
        startDate: "2026-11-02",
        untilDate: "2026-11-30",
        startMinute: 1080,
        frequency: "weekly",
        interval: 1,
        weekdays: [1, 3],
      },
    }),
  };
  expect(recovery.parseFoodWrite(repeating)).toEqual(repeating);
  const removal = {
    ...repeating,
    method: "DELETE",
    body: JSON.stringify({ scope: "all", seriesVersion: 3 }),
  };
  expect(recovery.parseFoodWrite(removal)).toEqual(removal);
  expect(() =>
    recovery.parseFoodWrite({
      ...removal,
      body: JSON.stringify({ scope: "all" }),
    }),
  ).toThrow();
  const adjusted = {
    ...base,
    body: JSON.stringify({
      quantity: 1,
      consumedAt: input.scheduledAt,
      foodVersion: 4,
      ingredientQuantities: [2],
    }),
  };
  expect(recovery.parseFoodWrite(adjusted)).toEqual(adjusted);
  expect(() =>
    recovery.parseFoodWrite({
      ...base,
      body: JSON.stringify({
        quantity: 1,
        consumedAt: input.scheduledAt,
        ingredientQuantities: [2],
      }),
    }),
  ).toThrow();
  expect(() => recovery.parseFoodWrite({ ...base, version: null })).toThrow();
  expect(() => recovery.parseFoodWrite({ ...base, method: "PUT" })).toThrow();
  expect(
    recovery.parseFoodWrite({
      ...base,
      path: `/api/v1/meal-plans/${other}`,
      method: "DELETE",
      body: null,
    }),
  ).toMatchObject({ method: "DELETE" });
});

it("validates grocery generation and scoped list saves and restores the created list destination", async () => {
  const recovery = await import("./food-write-recovery");
  recovery.setFoodWriteOwner(owner);
  const command = {
    owner,
    key,
    path: "/api/v1/grocery-lists/from-plans",
    method: "POST",
    version: null,
    body: JSON.stringify({
      name: "Shopping",
      from: "2026-11-02",
      to: "2026-11-08",
    }),
  };
  expect(recovery.parseFoodWrite(command)).toEqual(command);
  const saved = {
    id: other,
    version: 1,
    name: "Shopping",
    items: [],
    from: "2026-11-02",
    to: "2026-11-08",
    createdAt: "2026-11-02T18:00:00Z",
    updatedAt: "2026-11-02T18:00:00Z",
  };
  const fetch = vi.fn().mockRejectedValueOnce(new TypeError("offline"));
  vi.stubGlobal("fetch", fetch);
  await expect(
    recovery.foodApi.generateGroceries(JSON.parse(command.body), key),
  ).rejects.toThrow();
  fetch
    .mockResolvedValueOnce(Response.json({ user: { id: owner } }))
    .mockResolvedValueOnce(Response.json(saved));
  await expect(recovery.retryFoodWrite()).resolves.toEqual({
    view: "groceries",
    groceryId: other,
  });
  const update = {
    ...command,
    path: `/api/v1/grocery-lists/${other}`,
    method: "PUT",
    version: '"1"',
    body: JSON.stringify({ name: "Shopping", items: [] }),
  };
  expect(recovery.parseFoodWrite(update)).toEqual(update);
  expect(() => recovery.parseFoodWrite({ ...update, version: null })).toThrow();
  fetch.mockRejectedValueOnce(new TypeError("offline"));
  await expect(
    recovery.foodApi.deleteGroceryList(
      other,
      1,
      "00000000-0000-4000-8000-000000000004",
    ),
  ).rejects.toThrow();
  fetch
    .mockResolvedValueOnce(Response.json({ user: { id: owner } }))
    .mockResolvedValueOnce(Response.json({ ok: true }));
  await expect(recovery.retryFoodWrite()).resolves.toEqual({
    view: "groceries",
    groceryId: null,
  });
});

it("retains a revision-checked grocery trip and rejects invalid replay commands", async () => {
  const recovery = await import("./food-write-recovery");
  const command = {
    owner,
    path: `/api/v1/grocery-lists/${crypto.randomUUID()}/trips`,
    method: "POST",
    key: crypto.randomUUID(),
    version: '\"1\"',
    body: JSON.stringify({
      startsAt: "2026-11-07T18:00:00Z",
      endsAt: "2026-11-07T19:00:00Z",
      notes: null,
    }),
  };
  expect(recovery.parseFoodWrite(command)).toEqual(command);
  expect(() =>
    recovery.parseFoodWrite({ ...command, version: null }),
  ).toThrow();
  expect(() =>
    recovery.parseFoodWrite({ ...command, method: "PUT" }),
  ).toThrow();
  expect(() =>
    recovery.parseFoodWrite({
      ...command,
      body: JSON.stringify({
        startsAt: "2026-11-07T19:00:00Z",
        endsAt: "2026-11-07T18:00:00Z",
        notes: null,
      }),
    }),
  ).toThrow();
});
