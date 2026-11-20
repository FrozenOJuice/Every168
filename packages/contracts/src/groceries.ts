import { blockSchema, validInterval } from "./planning";
import { instantSchema, notesSchema } from "./common";
import { z } from "zod";
import {
  dateSchema,
  idSchema,
  recordSchema,
  titleSchema,
  pageQuerySchema,
} from "./common";
export const groceryItemInput = z
  .object({
    id: idSchema,
    name: titleSchema,
    quantity: z.number().finite().positive().max(1e12).nullable(),
    unit: z.string().trim().max(40),
    checked: z.boolean(),
  })
  .strict();
export const groceryListInput = z
  .object({
    name: titleSchema,
    items: z
      .array(groceryItemInput)
      .max(200)
      .refine(
        (items) => new Set(items.map((i) => i.id)).size === items.length,
        "Items must have unique identifiers.",
      ),
  })
  .strict();
export const groceryGenerateInput = z
  .object({ name: titleSchema, from: dateSchema, to: dateSchema })
  .strict()
  .refine(
    (v) =>
      v.to >= v.from && Date.parse(v.to) - Date.parse(v.from) < 31 * 86400000,
    { path: ["to"], message: "Choose a range of up to 31 days." },
  );
export const groceryListSchema = recordSchema.extend({
  ...groceryListInput.shape,
  from: dateSchema.nullable(),
  to: dateSchema.nullable(),
});
export type GroceryItem = z.infer<typeof groceryItemInput>;
export type GroceryListInput = z.infer<typeof groceryListInput>;
export type GroceryGenerateInput = z.infer<typeof groceryGenerateInput>;
export type GroceryList = z.infer<typeof groceryListSchema>;

export const groceryTripInput = z
  .object({
    startsAt: instantSchema,
    endsAt: instantSchema,
    notes: notesSchema,
  })
  .strict()
  .refine(validInterval, {
    path: ["endsAt"],
    message: "End must be after start and within 31 days.",
  });
export const groceryTripSchema = recordSchema.extend({
  groceryListId: idSchema,
  timeBlockId: idSchema,
  listName: titleSchema,
  block: blockSchema,
});
export type GroceryTripInput = z.infer<typeof groceryTripInput>;
export type GroceryTrip = z.infer<typeof groceryTripSchema>;

export const groceryListQuery = pageQuerySchema.extend({
  search: z.string().trim().max(160).default(""),
});
export type GroceryListQuery = z.infer<typeof groceryListQuery>;
