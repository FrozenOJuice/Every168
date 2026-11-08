import { randomUUID } from "node:crypto";
import sharp from "sharp";
import request from "supertest";
import { expect, it } from "vitest";
import { testApp, origin, commandHeaders } from "./helpers.js";
const { app, signUp } = testApp();
async function member() {
  const { cookie } = await signUp();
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
it("keeps photos private, excludes bytes from food/snapshot DTOs and atomically replays, replaces, retains and removes them", async () => {
  const a = await member(),
    b = await member();
  const original = await sharp({
    create: { width: 20, height: 12, channels: 3, background: "green" },
  })
    .jpeg()
    .withMetadata({ exif: { IFD0: { Artist: "Private metadata" } } })
    .toBuffer();
  const source = (
    await a
      .write("foods", {
        name: "Photo grain",
        servingAmount: 100,
        servingUnit: "g",
        calories: 100,
      })
      .expect(201)
  ).body;
  const input = {
    name: "Photo bowl",
    kind: "meal",
    ingredients: [{ foodId: source.id, quantity: 4 }],
    recipe: {
      yieldServings: 2,
      instructions: "Cook.\n\nDivide.",
      steps: ["Cook.\n\nStir.", "Divide."],
    },
    photo: `data:image/jpeg;base64,${original.toString("base64")}`,
  };
  const key = randomUUID();
  const meal = (
    await a.write("food-preparations", input, 1, "post", key).expect(201)
  ).body;
  expect(meal.hasPhoto).toBe(true);
  expect(meal.recipe).toMatchObject({
    instructions: "Cook.\n\nStir.\n\nDivide.",
    steps: ["Cook.\n\nStir.", "Divide."],
  });
  expect(meal.photo).toBeUndefined();
  expect(
    (await a.write("food-preparations", input, 1, "post", key).expect(201))
      .body,
  ).toEqual(meal);
  expect((await a.get("foods?kind=meal")).body.items).toHaveLength(1);
  const photo = await a.get(`foods/${meal.id}/photo`).expect(200);
  expect(photo.headers["content-type"]).toMatch(/^image\/jpeg/);
  expect(photo.headers["cache-control"]).toBe("private, no-store");
  const meta = await sharp(photo.body).metadata();
  expect(meta.exif).toBeUndefined();
  expect(meta.width).toBe(20);
  await b.get(`foods/${meal.id}/photo`).expect(404);
  await request(app).get(`/api/v1/foods/${meal.id}/photo`).expect(401);
  await b
    .write(`food-preparations/${meal.id}`, input, meal.version, "put")
    .expect(404);
  const entry = (
    await a
      .write("food-entries", {
        foodId: meal.id,
        quantity: 1,
        consumedAt: "2026-11-07T12:00:00Z",
      })
      .expect(201)
  ).body;
  const { photo: omitted, ...withoutPhoto } = input;
  expect(omitted).toBeTruthy();
  const retained = (
    await a
      .write(
        `food-preparations/${meal.id}`,
        { ...withoutPhoto, name: "Renamed bowl" },
        meal.version,
        "put",
      )
      .expect(200)
  ).body;
  expect(retained.hasPhoto).toBe(true);
  expect((await a.get(`foods/${meal.id}`)).body.photo).toBeUndefined();
  expect(
    (await a.get("foods")).body.items.every(
      (f: { photo?: string }) => f.photo === undefined,
    ),
  ).toBe(true);
  await a
    .write(
      `food-preparations/${meal.id}`,
      { ...withoutPhoto, photo: null },
      meal.version,
      "put",
    )
    .expect(409);
  expect((await a.get(`foods/${meal.id}/photo`)).body).toEqual(photo.body);
  const replacement = await sharp({
    create: { width: 30, height: 20, channels: 3, background: "red" },
  })
    .jpeg()
    .toBuffer();
  const replaced = (
    await a
      .write(
        `food-preparations/${meal.id}`,
        {
          ...withoutPhoto,
          photo: `data:image/jpeg;base64,${replacement.toString("base64")}`,
        },
        retained.version,
        "put",
      )
      .expect(200)
  ).body;
  expect(
    (await sharp((await a.get(`foods/${meal.id}/photo`)).body).metadata())
      .width,
  ).toBe(30);
  const removed = (
    await a
      .write(
        `food-preparations/${meal.id}`,
        { ...withoutPhoto, photo: null },
        replaced.version,
        "put",
      )
      .expect(200)
  ).body;
  expect(removed.hasPhoto).toBe(false);
  await a.get(`foods/${meal.id}/photo`).expect(404);
  const historical = (await a.get(`food-entries/${entry.id}`)).body;
  expect(historical.caloriesSnapshot).toBe(200);
  expect(historical).not.toHaveProperty("photo");
});
it("rejects corrupt, oversized and disguised files without creating a meal", async () => {
  const a = await member();
  const source = (
    await a
      .write("foods", {
        name: "Image test",
        servingAmount: 1,
        servingUnit: "item",
      })
      .expect(201)
  ).body;
  const input = {
    name: "Invalid photo",
    kind: "meal",
    ingredients: [{ foodId: source.id, quantity: 1 }],
  };
  const huge = await sharp({
    create: { width: 1100, height: 1100, channels: 3, background: "white" },
  })
    .jpeg()
    .toBuffer();
  const disguised = await sharp({
    create: { width: 10, height: 10, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  for (const photo of [
    `data:image/jpeg;base64,${disguised.toString("base64")}`,
    "data:image/svg+xml;base64,PHN2Zz4=",
    "data:image/jpeg;base64,bm90IGFuIGltYWdl",
    `data:image/jpeg;base64,${huge.toString("base64")}`,
    `data:image/jpeg;base64,${"a".repeat(160000)}`,
  ]) {
    await a.write("food-preparations", { ...input, photo }).expect(422);
  }
  for (const steps of [
    [""],
    Array.from({ length: 51 }, () => "Step"),
    ["a".repeat(3000), "b".repeat(3000)],
  ]) {
    await a
      .write("food-preparations", {
        ...input,
        recipe: { yieldServings: 1, steps },
      })
      .expect(422);
  }
  expect((await a.get("foods?kind=meal")).body.items).toEqual([]);
});
