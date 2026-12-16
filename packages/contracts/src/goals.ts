import { z } from "zod";
import {
  recordSchema,
  titleSchema,
  notesSchema,
  idSchema,
  dateSchema,
  instantSchema,
  pageQuerySchema,
} from "./common";
export const goalStatus = z.enum(["active", "completed", "paused", "archived"]);
const milestone = z
  .object({ id: idSchema, title: titleSchema, completed: z.boolean() })
  .strict();
const milestones = z
  .array(milestone)
  .max(100)
  .refine(
    (items) => new Set(items.map((item) => item.id)).size === items.length,
    "Milestones must have unique IDs.",
  );
export const goalWorkInput = z
  .object({ kind: z.enum(["task", "routine"]), itemId: idSchema })
  .strict();
export type GoalWorkInput = z.infer<typeof goalWorkInput>;
export type GoalWork = {
  tasks: {
    id: string;
    title: string;
    status: import("./tasks").Task["status"];
    archived: boolean;
  }[];
  routines: {
    id: string;
    name: string;
    checkedCount: number;
    stepCount: number;
    runCount: number;
  }[];
};
export const goalInput = z
  .object({
    milestones: milestones.optional(),
    title: titleSchema,
    description: notesSchema,
    categoryId: idSchema.nullable().default(null),
    targetDate: dateSchema.nullable().default(null),
    status: goalStatus.default("active"),
  })
  .strict();
export const goalSchema = recordSchema.extend({
  ...goalInput.shape,
  milestones,
  completedAt: instantSchema.nullable(),
});
export const goalsQuery = pageQuerySchema.extend({
  status: goalStatus.optional(),
});
export type GoalInput = z.infer<typeof goalInput>;
export type Goal = z.infer<typeof goalSchema>;
export type GoalsQuery = z.infer<typeof goalsQuery>;
