import { foreignKey, pgTable, primaryKey, uuid } from "drizzle-orm/pg-core";
import { goals } from "./goals.table.js";
import { tasks } from "../tasks/tasks.table.js";
import { routines } from "../routines/routines.table.js";
export const goalTasks = pgTable(
  "goal_tasks",
  {
    userId: uuid("user_id").notNull(),
    goalId: uuid("goal_id").notNull(),
    itemId: uuid("item_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.goalId, t.itemId] }),
    foreignKey({
      columns: [t.userId, t.goalId],
      foreignColumns: [goals.userId, goals.id],
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.userId, t.itemId],
      foreignColumns: [tasks.userId, tasks.id],
    }).onDelete("cascade"),
  ],
);
export const goalRoutines = pgTable(
  "goal_routines",
  {
    userId: uuid("user_id").notNull(),
    goalId: uuid("goal_id").notNull(),
    itemId: uuid("item_id").notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.goalId, t.itemId] }),
    foreignKey({
      columns: [t.userId, t.goalId],
      foreignColumns: [goals.userId, goals.id],
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.userId, t.itemId],
      foreignColumns: [routines.userId, routines.id],
    }).onDelete("cascade"),
  ],
);
