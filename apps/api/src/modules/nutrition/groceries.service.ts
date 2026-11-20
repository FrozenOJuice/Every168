import { randomUUID } from "node:crypto";
import type {
  GroceryGenerateInput,
  GroceryListInput,
  GroceryListQuery,
} from "@168hours/contracts";
import { addDays, dayRange } from "@168hours/domain-utils";
import type { TransactionContext } from "../../shared/transactions.js";
import { found, AppError } from "../../shared/errors/app-error.js";
import type { IdentityService } from "../identity/identity.service.js";
import type { groceriesRepository } from "./groceries.repository.js";
import { groceryIngredients } from "./groceries.calculations.js";
export function groceriesService(
  repo: ReturnType<typeof groceriesRepository>,
  identity: IdentityService,
) {
  return {
    list: (u: string, q: GroceryListQuery) => repo.list(u, q),
    get: async (u: string, id: string) => found(await repo.get(u, id)),
    create: (u: string, v: GroceryListInput, tx: TransactionContext) =>
      repo.create(u, v, tx),
    update: (
      u: string,
      id: string,
      v: GroceryListInput,
      version: number,
      tx: TransactionContext,
    ) => repo.update(u, id, v, version, tx),
    remove: (u: string, id: string, version: number, tx: TransactionContext) =>
      repo.remove(u, id, version, tx),
    async generate(u: string, v: GroceryGenerateInput, tx: TransactionContext) {
      const { timezone } = await identity.getPreferences(u, tx);
      const sources = await repo.plannedSources(
        u,
        dayRange(v.from, timezone).startsAt,
        dayRange(addDays(v.to, 1), timezone).startsAt,
        tx,
      );
      if (!sources.plans.length)
        throw new AppError(
          422,
          "NO_PLANNED_MEALS",
          "No meals are scheduled in this range. Choose other dates or create an empty list.",
        );
      return repo.create(
        u,
        {
          name: v.name,
          from: v.from,
          to: v.to,
          items: groceryIngredients(sources.plans, sources.foods, randomUUID),
        },
        tx,
      );
    },
  };
}
