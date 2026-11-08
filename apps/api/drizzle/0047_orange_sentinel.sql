CREATE TABLE "meal_series" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"food_id" uuid NOT NULL,
	"quantity" double precision NOT NULL,
	"rule" jsonb NOT NULL,
	"excluded_dates" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "meal_series_owner_id" UNIQUE("user_id","id"),
	CONSTRAINT "meal_series_bounds" CHECK ("meal_series"."version">0 and "meal_series"."quantity">0 and "meal_series"."quantity"<=1000 and jsonb_typeof("meal_series"."rule")='object' and jsonb_typeof("meal_series"."excluded_dates")='array')
);
--> statement-breakpoint
ALTER TABLE "meal_plans" ADD COLUMN "series_id" uuid;--> statement-breakpoint
ALTER TABLE "meal_plans" ADD COLUMN "occurrence_date" date;--> statement-breakpoint
ALTER TABLE "meal_plans" ADD COLUMN "is_exception" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "meal_series" ADD CONSTRAINT "meal_series_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_series" ADD CONSTRAINT "meal_series_user_id_food_id_foods_user_id_id_fk" FOREIGN KEY ("user_id","food_id") REFERENCES "public"."foods"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_plans" ADD CONSTRAINT "meal_plans_user_id_series_id_meal_series_user_id_id_fk" FOREIGN KEY ("user_id","series_id") REFERENCES "public"."meal_series"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "meal_plans" ADD CONSTRAINT "meal_plan_series_date" UNIQUE("series_id","occurrence_date");--> statement-breakpoint
ALTER TABLE "meal_plans" ADD CONSTRAINT "meal_plan_series_reference" CHECK (("meal_plans"."series_id" is null and "meal_plans"."occurrence_date" is null and not "meal_plans"."is_exception") or ("meal_plans"."series_id" is not null and "meal_plans"."occurrence_date" is not null));