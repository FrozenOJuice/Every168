import { Router } from "express";
import {
  groceryListInput,
  groceryTripInput,
  dateQuerySchema,
  groceryGenerateInput,
  groceryListQuery,
  idSchema,
} from "@168hours/contracts";
import { currentUser } from "../../shared/auth/middleware.js";
import { mutation, emptyInput } from "../../shared/http/mutation.js";
import type { WritesService } from "../../infrastructure/writes/writes.service.js";
import type { groceriesService } from "./groceries.service.js";
export function groceriesRoutes(
  s: ReturnType<typeof groceriesService>,
  writes: WritesService,
  trips: ReturnType<
    typeof import("./grocery-trips.service.js").groceryTripsService
  >,
) {
  const r = Router();
  r.get("/grocery-trips", async (req, res) =>
    res.json(
      await trips.day(
        currentUser(res).id,
        dateQuerySchema.parse(req.query).date,
      ),
    ),
  );
  r.get("/grocery-trips/for-block/:id", async (req, res) =>
    res.json(
      await trips.forBlock(currentUser(res).id, idSchema.parse(req.params.id)),
    ),
  );
  r.get("/grocery-lists/:id/trips", async (req, res) => {
    const u = currentUser(res).id,
      id = idSchema.parse(req.params.id);
    res.json(await trips.list(u, id));
  });
  r.post(
    "/grocery-lists/:id/trips",
    mutation(
      writes,
      groceryTripInput,
      ({ userId, id, input, version, context }) =>
        trips.schedule(userId, id, input, version, context),
      { versioned: true, status: 201 },
    ),
  );

  r.get("/grocery-lists", async (req, res) =>
    res.json(
      await s.list(currentUser(res).id, groceryListQuery.parse(req.query)),
    ),
  );
  r.get("/grocery-lists/:id", async (req, res) =>
    res.json(await s.get(currentUser(res).id, idSchema.parse(req.params.id))),
  );
  r.post(
    "/grocery-lists",
    mutation(
      writes,
      groceryListInput,
      ({ userId, input, context }) => s.create(userId, input, context),
      { status: 201 },
    ),
  );
  r.post(
    "/grocery-lists/from-plans",
    mutation(
      writes,
      groceryGenerateInput,
      ({ userId, input, context }) => s.generate(userId, input, context),
      { status: 201 },
    ),
  );
  r.put(
    "/grocery-lists/:id",
    mutation(
      writes,
      groceryListInput,
      ({ userId, id, input, version, context }) =>
        s.update(userId, id, input, version, context),
      { versioned: true },
    ),
  );
  r.delete(
    "/grocery-lists/:id",
    mutation(
      writes,
      emptyInput,
      ({ userId, id, version, context }) =>
        s.remove(userId, id, version, context),
      { versioned: true },
    ),
  );
  return r;
}
