import {
  pgTable,
  text,
  jsonb,
  date,
  index,
  check,
  unique,
  foreignKey,
  uuid,
} from "drizzle-orm/pg-core";
import { timeBlocks } from "../planning/planning.table.js";
import { sql } from "drizzle-orm";
import type { GroceryItem } from "@168hours/contracts";
import { ownedColumns } from "../../infrastructure/database/columns.js";
export const groceryLists = pgTable(
  "grocery_lists",
  {
    ...ownedColumns(),
    name: text("name").notNull(),
    items: jsonb("items").$type<GroceryItem[]>().notNull().default([]),
    from: date("from_date"),
    to: date("to_date"),
  },
  (t) => [
    unique("grocery_lists_owner_id").on(t.userId, t.id),
    index("grocery_lists_owner_created").on(t.userId, t.createdAt, t.id),
    check(
      "grocery_list_bounds",
      sql`${t.version}>0 and char_length(btrim(${t.name})) between 1 and 160 and jsonb_typeof(${t.items})='array' and jsonb_array_length(${t.items})<=200 and ((${t.from} is null and ${t.to} is null) or (${t.from} is not null and ${t.to} is not null and ${t.to}>=${t.from} and ${t.to}-${t.from}<31))`,
    ),
  ],
);

export const groceryTrips = pgTable(
  "grocery_trips",
  {
    ...ownedColumns(),
    groceryListId: uuid("grocery_list_id").notNull(),
    timeBlockId: uuid("time_block_id").references(() => timeBlocks.id, {
      onDelete: "set null",
    }),
  },
  (t) => [
    foreignKey({
      columns: [t.userId, t.groceryListId],
      foreignColumns: [groceryLists.userId, groceryLists.id],
    }).onDelete("cascade"),
    foreignKey({
      columns: [t.userId, t.timeBlockId],
      foreignColumns: [timeBlocks.userId, timeBlocks.id],
    }),
    unique("grocery_trip_block").on(t.timeBlockId),
    index("grocery_trip_owner_list").on(t.userId, t.groceryListId),
    check(
      "grocery_trip_revision",
      sql`${t.version}>0 and isfinite(${t.createdAt}) and isfinite(${t.updatedAt})`,
    ),
  ],
);
