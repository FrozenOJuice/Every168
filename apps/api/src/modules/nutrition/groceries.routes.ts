import { Router } from "express";
import {
  groceryListInput,
  groceryGenerateInput,
  pageQuerySchema,
  idSchema,
} from "@168hours/contracts";
import { currentUser } from "../../shared/auth/middleware.js";
import { mutation, emptyInput } from "../../shared/http/mutation.js";
import type { WritesService } from "../../infrastructure/writes/writes.service.js";
import type { groceriesService } from "./groceries.service.js";
export function groceriesRoutes(
  s: ReturnType<typeof groceriesService>,
  writes: WritesService,
) {
  const r = Router();
  r.get("/grocery-lists", async (req, res) =>
    res.json(
      await s.list(currentUser(res).id, pageQuerySchema.parse(req.query)),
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
