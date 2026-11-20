CREATE FUNCTION nutrition_values_valid(values_map jsonb) RETURNS boolean
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
  SELECT CASE WHEN jsonb_typeof(values_map) <> 'object' THEN false ELSE
    (SELECT count(*) <= 200 AND coalesce(bool_and(
      length(key) BETWEEN 1 AND 160 AND CASE
        WHEN jsonb_typeof(value) = 'null' THEN true
        WHEN jsonb_typeof(value) = 'number' THEN (value::text)::numeric BETWEEN 0 AND 100000
        ELSE false END), true)
     FROM jsonb_each(values_map)) END
$$;
--> statement-breakpoint
ALTER TABLE "food_entries" ADD COLUMN "additional_nutrients_snapshot" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "foods" ADD COLUMN "additional_nutrients" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "food_entries" ADD CONSTRAINT "food_entry_additional_nutrients_valid" CHECK (nutrition_values_valid("food_entries"."additional_nutrients_snapshot"));--> statement-breakpoint
ALTER TABLE "foods" ADD CONSTRAINT "food_additional_nutrients_valid" CHECK (nutrition_values_valid("foods"."additional_nutrients"));