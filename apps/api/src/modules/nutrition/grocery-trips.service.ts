import {
  groceryTripInput,
  groceryTripSchema,
  type GroceryTripInput,
} from "@168hours/contracts";
import { dayRange } from "@168hours/domain-utils";
import type { TransactionContext } from "../../shared/transactions.js";
import { AppError, found } from "../../shared/errors/app-error.js";
import { assertRevision } from "../../shared/errors/revision.js";
import type {
  PlanningService,
  BlockSourceLink,
} from "../planning/planning.service.js";
import type { groceryTripsRepository } from "./grocery-trips.repository.js";
export function groceryTripsService(
  repo: ReturnType<typeof groceryTripsRepository>,
  planning: PlanningService,
) {
  async function project(
    u: string,
    rows: Awaited<ReturnType<typeof repo.list>>,
    knownBlocks?: Awaited<ReturnType<PlanningService["blocksByIds"]>>,
  ) {
    const ids = rows.flatMap((r) =>
      r.trip.timeBlockId ? [r.trip.timeBlockId] : [],
    );
    const batches = Array.from(
      { length: Math.ceil(ids.length / 100) },
      (_, i) => ids.slice(i * 100, (i + 1) * 100),
    );
    const blocks =
      knownBlocks ??
      (
        await Promise.all(
          batches.map((batch) => planning.blocksByIds(u, batch)),
        )
      ).flat();
    const byId = new Map(blocks.map((block) => [block.id, block]));
    return rows
      .flatMap(({ trip, listName }) => {
        const block = byId.get(trip.timeBlockId!);
        return block
          ? [
              groceryTripSchema.parse(
                JSON.parse(JSON.stringify({ ...trip, block, listName })),
              ),
            ]
          : [];
      })
      .sort(
        (a, b) =>
          Date.parse(a.block.startsAt) - Date.parse(b.block.startsAt) ||
          a.id.localeCompare(b.id),
      );
  }
  return {
    async list(u: string, listId: string) {
      found(await repo.getList(u, listId));
      return project(u, await repo.list(u, { listId }));
    },
    async day(u: string, date: string) {
      const week = await planning.getWeek(u, date);
      const range = dayRange(date, week.timezone);
      const ids = week.blocks
        .filter(
          (b) =>
            b.startsAt.getTime() < Date.parse(range.endsAt) &&
            b.endsAt.getTime() > Date.parse(range.startsAt),
        )
        .map((b) => b.id);
      const rows = await repo.list(u, { blockIds: ids });
      return {
        trips: (await project(u, rows, week.blocks)).slice(0, 200),
        truncated: rows.length > 200,
      };
    },
    async forBlock(u: string, blockId: string) {
      return (await project(u, await repo.list(u, { blockId })))[0] ?? null;
    },
    async schedule(
      u: string,
      listId: string,
      v: GroceryTripInput,
      version: number,
      tx: TransactionContext,
    ) {
      v = groceryTripInput.parse(v);
      const list = assertRevision(await repo.lockList(u, listId, tx), version);
      if ((await repo.list(u, { listId }, tx)).length >= 100)
        throw new AppError(
          422,
          "LIMIT_REACHED",
          "A grocery list can have up to 100 shopping trips.",
        );
      const block = await planning.createBlock(
        u,
        {
          title: `Shop: ${list.name}`.slice(0, 160),
          categoryId: null,
          goalId: null,
          notes: v.notes,
          startsAt: v.startsAt,
          endsAt: v.endsAt,
        },
        tx,
      );
      const trip = await repo.create(u, listId, block.id, tx);
      return groceryTripSchema.parse(
        JSON.parse(JSON.stringify({ ...trip, block, listName: list.name })),
      );
    },
    capturePlanLinks: repo.capture,
    async restorePlanLinks(
      u: string,
      blockId: string,
      links: BlockSourceLink[],
      tx: TransactionContext,
    ) {
      for (const link of links.filter((x) => x.kind === "grocery-trip")) {
        if (!(await repo.restore(u, blockId, link, tx)))
          throw new AppError(
            409,
            "UNDO_CONFLICT",
            "This shopping trip changed after deletion.",
          );
      }
    },
  };
}
