CREATE TABLE "meal_plans" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"food_id" uuid NOT NULL,
	"name" text NOT NULL,
	"scheduled_at" timestamp (3) with time zone NOT NULL,
	"quantity" double precision NOT NULL,
	CONSTRAINT "meal_plan_bounds" CHECK ("meal_plans"."quantity">0 and "meal_plans"."quantity"<=1000 and isfinite("meal_plans"."scheduled_at") and "meal_plans"."version">0 and char_length(btrim("meal_plans"."name")) between 1 and 160)
);
--> statement-breakpoint
ALTER TABLE "meal_plans" ADD CONSTRAINT "meal_plans_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_plans" ADD CONSTRAINT "meal_plans_user_id_food_id_foods_user_id_id_fk" FOREIGN KEY ("user_id","food_id") REFERENCES "public"."foods"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "meal_plan_owner_date" ON "meal_plans" USING btree ("user_id","scheduled_at");