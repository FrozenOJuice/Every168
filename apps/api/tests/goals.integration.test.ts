import { commandHeaders } from "./helpers.js";
import { it, expect } from "vitest";
import request from "supertest";
import { testApp, origin } from "./helpers.js";
const { app, signUp } = testApp();
it("creates, edits, completes/reopens goals, enforces goal/category links and composes dashboard", async () => {
  const a = await signUp(),
    b = await signUp();
  const post = (path: string, input: object, cookie = a.cookie) =>
    request(app)
      .post("/api/v1/" + path)
      .set("Cookie", cookie)
      .set("Origin", origin)
      .set(commandHeaders())
      .send(input);
  const category = await post("categories", { name: "Learning" }).expect(201);
  const input = {
    title: "Read a book",
    categoryId: category.body.id,
    targetDate: "2026-10-01",
    description: "Read a little each week",
    status: "active",
  };
  const goal = await post("goals", input).expect(201);
  await request(app)
    .get("/api/v1/goals/" + goal.body.id)
    .set("Cookie", b.cookie)
    .expect(404);
  await request(app)
    .put("/api/v1/goals/" + goal.body.id)
    .set("Cookie", b.cookie)
    .set("Origin", origin)
    .set(commandHeaders())
    .send(input)
    .expect(404);
  await post("goals", input, b.cookie).expect(404);
  await post(
    "time-blocks",
    {
      title: "Reading",
      goalId: goal.body.id,
      startsAt: "2026-09-12T10:00:00Z",
      endsAt: "2026-09-12T11:00:00Z",
    },
    b.cookie,
  ).expect(404);
  const completed = await request(app)
    .put("/api/v1/goals/" + goal.body.id)
    .set("Cookie", a.cookie)
    .set("Origin", origin)
    .set(commandHeaders())
    .send({ ...input, status: "completed" })
    .expect(200);
  expect(completed.body.completedAt).toBeTruthy();
  const reopened = await request(app)
    .put("/api/v1/goals/" + goal.body.id)
    .set("Cookie", a.cookie)
    .set("Origin", origin)
    .set(commandHeaders(completed.body.version))
    .send(input)
    .expect(200);
  expect(reopened.body.completedAt).toBeNull();
  const dashboard = await request(app)
    .get("/api/v1/dashboard")
    .set("Cookie", a.cookie)
    .expect(200);
  expect(dashboard.body.goals[0].title).toBe(input.title);
});

it("keeps milestones independent and resolves private supporting work from its source", async () => {
  const a = await signUp(),
    b = await signUp();
  const write = (
    method: "post" | "put" | "delete",
    path: string,
    data: object,
    cookie = a.cookie,
    version = 1,
  ) =>
    request(app)
      [method]("/api/v1/" + path)
      .set("Cookie", cookie)
      .set("Origin", origin)
      .set(commandHeaders(version))
      .send(data);
  const read = (path: string, cookie = a.cookie) =>
    request(app)
      .get("/api/v1/" + path)
      .set("Cookie", cookie);
  const milestones = [
    { id: crypto.randomUUID(), title: "First draft", completed: false },
  ];
  const goal = (
    await write("post", "goals", { title: "Publish", milestones }).expect(201)
  ).body;
  const path = "goals/" + goal.id,
    work = path + "/work";
  const task = (await write("post", "tasks", { title: "Write" }).expect(201))
    .body;
  const routine = (
    await write("post", "routines", { name: "Review", steps: ["Read"] }).expect(
      201,
    )
  ).body;
  for (const [kind, itemId] of [
    ["task", task.id],
    ["routine", routine.id],
  ]) {
    const link = { kind, itemId };
    await write("post", work, link, b.cookie).expect(404);
    const foreignGoal = (
      await write("post", "goals", { title: "Private" }, b.cookie).expect(201)
    ).body;
    await write(
      "post",
      "goals/" + foreignGoal.id + "/work",
      link,
      b.cookie,
    ).expect(404);
    await write("post", work, link).expect(200);
    await write("post", work, link).expect(200);
  }
  await read(work, b.cookie).expect(404);
  const updated = (
    await write("put", path, {
      title: "Publish",
      milestones: [{ ...milestones[0], completed: true }],
    }).expect(200)
  ).body;
  expect(updated.status).toBe("active");
  await write("put", path, { title: "Stale", milestones: [] }).expect(409);
  const edit = (
    await write(
      "put",
      path,
      { title: "Publish soon" },
      a.cookie,
      updated.version,
    ).expect(200)
  ).body;
  expect(edit.milestones[0].completed).toBe(true);
  await write("put", "tasks/" + task.id + "/state", { status: "done" }).expect(
    200,
  );
  const progress = (
    await write("put", "routines/" + routine.id + "/progress", {
      checked: [0],
    }).expect(200)
  ).body;
  const data = (await read(work).expect(200)).body;
  expect(data.tasks).toMatchObject([{ id: task.id, status: "done" }]);
  expect(data.routines).toMatchObject([
    { id: routine.id, checkedCount: 1, stepCount: 1 },
  ]);
  await write("delete", work, { kind: "task", itemId: task.id }).expect(200);
  await read("tasks/" + task.id).expect(200);
  await write(
    "delete",
    "routines/" + routine.id,
    {},
    a.cookie,
    progress.version,
  ).expect(200);
  expect((await read(work).expect(200)).body).toEqual({
    tasks: [],
    routines: [],
  });
});
