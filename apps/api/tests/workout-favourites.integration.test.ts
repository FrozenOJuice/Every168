import { randomUUID } from "node:crypto";
import { expect, it } from "vitest";
import request from "supertest";
import { strengthPlanSchema } from "@168hours/contracts";
import { testApp, origin, commandHeaders } from "./helpers.js";
const { app, signUp } = testApp("core");
function client(cookie: string) {
  return {
    get: (path: string) =>
      request(app).get(`/api/v1/${path}`).set("Cookie", cookie),
    put: (path: string, body: object, version: number, key = randomUUID()) =>
      request(app)
        .put(`/api/v1/${path}`)
        .set("Cookie", cookie)
        .set("Origin", origin)
        .set({ ...commandHeaders(version), "Idempotency-Key": key })
        .send(body),
    post: (path: string, body: object, version = 1) =>
      request(app)
        .post(`/api/v1/${path}`)
        .set("Cookie", cookie)
        .set("Origin", origin)
        .set(commandHeaders(version))
        .send(body),
  };
}
it("keeps workout favourites private, revisioned and idempotent, filtering before pagination", async () => {
  const owner = await signUp();
  const a = client(owner.cookie),
    b = client((await signUp()).cookie);
  const draft = { title: "Older favourite", isDraft: true, exercises: [] };
  const older = (await a.post("strength-plans", draft).expect(201)).body;
  expect(strengthPlanSchema.parse(older).favourite).toBe(false);
  const key = randomUUID();
  const changed = (
    await a
      .put(
        `strength-plans/${older.id}/favourite`,
        { favourite: true },
        older.version,
        key,
      )
      .expect(200)
  ).body;
  expect(changed.favourite).toBe(true);
  expect(changed.version).toBe(older.version + 1);
  expect(
    (
      await a
        .put(
          `strength-plans/${older.id}/favourite`,
          { favourite: true },
          older.version,
          key,
        )
        .expect(200)
    ).body,
  ).toEqual(changed);
  await a
    .put(
      `strength-plans/${older.id}/favourite`,
      { favourite: false },
      older.version,
      key,
    )
    .expect(409);
  await a
    .put(
      `strength-plans/${older.id}/favourite`,
      { favourite: false },
      older.version,
    )
    .expect(409);
  await b.get(`strength-plans/${older.id}`).expect(404);
  await b
    .put(
      `strength-plans/${older.id}/favourite`,
      { favourite: false },
      changed.version,
    )
    .expect(404);
  await a
    .put(
      `strength-plans/${older.id}/favourite`,
      { favourite: "yes" },
      changed.version,
    )
    .expect(422);
  await a
    .put(
      `strength-plans/${older.id}/favourite`,
      { favourite: true, title: "Injected" },
      changed.version,
    )
    .expect(422);
  await request(app)
    .put(`/api/v1/strength-plans/${older.id}/favourite`)
    .set("Cookie", owner.cookie)
    .set("Origin", origin)
    .set("Idempotency-Key", randomUUID())
    .send({ favourite: false })
    .expect(428);
  const edited = (
    await a
      .put(
        `strength-plans/${older.id}`,
        { ...draft, title: "Older favourite edited" },
        changed.version,
      )
      .expect(200)
  ).body;
  expect(edited.favourite).toBe(true); // Other definition writers can omit the preference.
  await a
    .post("strength-plans", { ...draft, title: "Not starred" })
    .expect(201);
  const newer = (
    await a
      .post("strength-plans", {
        ...draft,
        title: "Newer favourite",
        favourite: true,
      })
      .expect(201)
  ).body;
  await b
    .post("strength-plans", {
      ...draft,
      title: "Other account",
      favourite: true,
    })
    .expect(201);
  const page = (
    await a.get("strength-plans?favourites=true&limit=1").expect(200)
  ).body;
  expect(page.items.map((row: { id: string }) => row.id)).toEqual([newer.id]);
  const next = (
    await a
      .get(
        `strength-plans?favourites=true&limit=1&cursor=${encodeURIComponent(page.nextCursor)}`,
      )
      .expect(200)
  ).body;
  expect(next.items.map((row: { id: string }) => row.id)).toEqual([older.id]);
  expect(next.nextCursor).toBeNull();
  expect(
    (await a.get("strength-plans?favourites=true&search=Older")).body.items,
  ).toHaveLength(1);
  expect(
    (await a.get("strength-plans?favourites=true&readyOnly=true")).body.items,
  ).toHaveLength(0);
  const unstarred = (
    await a
      .put(
        `strength-plans/${older.id}/favourite`,
        { favourite: false },
        edited.version,
      )
      .expect(200)
  ).body;
  expect(unstarred.favourite).toBe(false);
  expect(
    (await a.get("strength-plans?favourites=true")).body.items.map(
      (row: { id: string }) => row.id,
    ),
  ).toEqual([newer.id]);
});
it("does not copy favourites into scheduled plans or alter recorded sessions", async () => {
  const a = client((await signUp()).cookie);
  const exercise = (
    await a.post("exercises", { name: "Favourite press" }).expect(201)
  ).body;
  const plan = (
    await a
      .post("strength-plans", {
        title: "Favourite workout",
        favourite: true,
        exercises: [{ exerciseId: exercise.id, sets: [{ targetReps: 8 }] }],
      })
      .expect(201)
  ).body;
  const scheduled = (
    await a
      .post(
        `strength-plans/${plan.id}/schedule`,
        { startsAt: "2026-11-08T15:00:00Z", endsAt: "2026-11-08T16:00:00Z" },
        plan.version,
      )
      .expect(201)
  ).body;
  expect(scheduled.favourite).toBe(false);
  await a
    .put(
      `strength-plans/${scheduled.id}/favourite`,
      { favourite: true },
      scheduled.version,
    )
    .expect(422);
  const session = (
    await a
      .post(
        `strength-plans/${plan.id}/begin`,
        { startedAt: "2026-11-07T15:00:00Z" },
        plan.version,
      )
      .expect(201)
  ).body;
  expect(session).not.toHaveProperty("favourite");
  const snapshot = (await a.get(`strength-workouts/${session.id}`).expect(200))
    .body;
  await a
    .put(
      `strength-plans/${plan.id}/favourite`,
      { favourite: false },
      plan.version,
    )
    .expect(200);
  expect(
    (await a.get(`strength-workouts/${session.id}`).expect(200)).body,
  ).toEqual(snapshot);
  expect(
    (await a.get(`strength-plans/${scheduled.id}`).expect(200)).body.favourite,
  ).toBe(false);
});
