import type { GoalWork, GoalWorkInput } from "@168hours/contracts";
import type { TransactionContext } from "../../shared/transactions.js";
import { found } from "../../shared/errors/app-error.js";
import type { TasksService } from "../tasks/tasks.service.js";
import type { RoutinesService } from "../routines/routines.service.js";
import type { goalsRepository } from "./goals.repository.js";

export function goalWorkService(
  repo: ReturnType<typeof goalsRepository>,
  tasks: TasksService,
  routines: RoutinesService,
) {
  return {
    async list(u: string, id: string): Promise<GoalWork> {
      found(await repo.get(u, id));
      const [taskRows, routineRows] = await Promise.all([
        repo.workIds(u, id, "task").then((ids) => tasks.goalWork(u, ids)),
        repo.workIds(u, id, "routine").then((ids) => routines.goalWork(u, ids)),
      ]);
      return { tasks: taskRows, routines: routineRows };
    },
    async set(
      u: string,
      id: string,
      input: GoalWorkInput,
      linked: boolean,
      ctx: TransactionContext,
    ) {
      found(await repo.get(u, id, ctx));
      if (linked) {
        const source = input.kind === "task" ? tasks : routines;
        found((await source.goalWork(u, [input.itemId], ctx))[0]);
      }
      return repo.setWork(u, id, input, linked, ctx);
    },
  };
}
export type GoalWorkService = ReturnType<typeof goalWorkService>;
