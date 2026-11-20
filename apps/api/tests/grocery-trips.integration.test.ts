import { dayRange } from "@168hours/domain-utils";
import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import request from "supertest";
import { groceryTripSchema } from "@168hours/contracts";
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
it("owns grocery trips, replays exact scheduling, follows Calendar edits and restores links on undo", async () => {
  const a = await member(),
    b = await member();
  const list = (
    await a
      .write("post", "grocery-lists", { name: "Shopping", items: [] })
      .expect(201)
  ).body;
  const midnight = Date.parse(
    dayRange("2026-11-02", "America/Edmonton").startsAt,
  );
  const timing = {
    startsAt: new Date(midnight - 1800000).toISOString(),
    endsAt: new Date(midnight + 1800000).toISOString(),
    notes: null,
  };
  await b.write("post", `grocery-lists/${list.id}/trips`, timing).expect(404);
  await a
    .write("post", `grocery-lists/${list.id}/trips`, timing, 99)
    .expect(409);
  await a
    .write("post", `grocery-lists/${list.id}/trips`, {
      ...timing,
      endsAt: timing.startsAt,
    })
    .expect(422);
  const key = randomUUID();
  const trip = (
    await a
      .write(
        "post",
        `grocery-lists/${list.id}/trips`,
        timing,
        list.version,
        key,
      )
      .expect(201)
  ).body;
  groceryTripSchema.parse(trip);
  expect(
    (
      await a
        .write(
          "post",
          `grocery-lists/${list.id}/trips`,
          timing,
          list.version,
          key,
        )
        .expect(201)
    ).body,
  ).toEqual(trip);
  expect(
    (await a.get(`grocery-lists/${list.id}/trips`).expect(200)).body,
  ).toHaveLength(1);
  await b.get(`grocery-lists/${list.id}/trips`).expect(404);
  expect(
    (await b.get(`grocery-trips/for-block/${trip.timeBlockId}`).expect(200))
      .body,
  ).toBeNull();
  expect(
    (await b.get("grocery-trips?date=2026-11-01").expect(200)).body.trips,
  ).toEqual([]);
  // Cross account-local midnight using the project’s pinned timezone rules.
  for (const date of ["2026-11-01", "2026-11-02"])
    expect(
      (await a.get(`grocery-trips?date=${date}`).expect(200)).body.trips.map(
        (t: { id: string }) => t.id,
      ),
    ).toEqual([trip.id]);
  const week = (await a.get("weeks/2026-11-02").expect(200)).body;
  expect(
    week.blocks.filter((x: { id: string }) => x.id === trip.timeBlockId),
  ).toHaveLength(1);
  expect(week.entries).toHaveLength(0);
  const moved = (
    await a
      .write(
        "put",
        `time-blocks/${trip.timeBlockId}`,
        {
          title: "Shop later",
          startsAt: "2026-11-03T19:00:00Z",
          endsAt: "2026-11-03T20:00:00Z",
        },
        trip.block.version,
      )
      .expect(200)
  ).body;
  expect(
    (await a.get("grocery-trips?date=2026-11-01")).body.trips,
  ).toHaveLength(0);
  expect(
    (await a.get("grocery-trips?date=2026-11-03")).body.trips[0].block.id,
  ).toBe(moved.id);
  const deletion = (
    await a
      .write("delete", `time-blocks/${moved.id}`, {}, moved.version)
      .expect(200)
  ).body;
  expect((await a.get(`grocery-trips/for-block/${moved.id}`)).body).toBeNull();
  await a
    .write("post", `time-block-deletions/${deletion.undoId}/undo`)
    .expect(200);
  const restored = (
    await a.get(`grocery-trips/for-block/${moved.id}`).expect(200)
  ).body;
  expect(restored.groceryListId).toBe(list.id);
  // Deleting a list doesn't remove Calendar time; its private link disappears.
  await a
    .write("delete", `grocery-lists/${list.id}`, {}, list.version)
    .expect(200);
  expect((await a.get(`grocery-trips/for-block/${moved.id}`)).body).toBeNull();
  await a.get(`time-blocks/${moved.id}`).expect(200);
});

it("searches all owned grocery lists with literal wildcard names and stable pagination", async () => {
  const a = await member(),
    b = await member();
  for (const name of ["Store 50% first", "Store 50% second", "Store 50x third"])
    await a.write("post", "grocery-lists", { name, items: [] }).expect(201);
  const first = (await a.get("grocery-lists?search=50%25&limit=1").expect(200))
    .body;
  expect(first.items).toHaveLength(1);
  expect(first.items[0].name).toContain("50%");
  expect(first.nextCursor).toBeTruthy();
  const next = (
    await a
      .get(
        `grocery-lists?search=50%25&limit=1&cursor=${encodeURIComponent(first.nextCursor)}`,
      )
      .expect(200)
  ).body;
  expect(next.items).toHaveLength(1);
  expect(next.items[0].id).not.toBe(first.items[0].id);
  expect(next.items[0].name).toContain("50%");
  expect(next.nextCursor).toBeNull();
  expect(
    (await b.get("grocery-lists?search=50%25").expect(200)).body.items,
  ).toEqual([]);
});
