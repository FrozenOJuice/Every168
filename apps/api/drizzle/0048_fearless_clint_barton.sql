CREATE TABLE "grocery_lists" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"name" text NOT NULL,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"from_date" date,
	"to_date" date,
	CONSTRAINT "grocery_list_bounds" CHECK ("grocery_lists"."version">0 and char_length(btrim("grocery_lists"."name")) between 1 and 160 and jsonb_typeof("grocery_lists"."items")='array' and jsonb_array_length("grocery_lists"."items")<=200 and (("grocery_lists"."from_date" is null and "grocery_lists"."to_date" is null) or ("grocery_lists"."from_date" is not null and "grocery_lists"."to_date" is not null and "grocery_lists"."to_date">="grocery_lists"."from_date" and "grocery_lists"."to_date"-"grocery_lists"."from_date"<31)))
);
--> statement-breakpoint
ALTER TABLE "grocery_lists" ADD CONSTRAINT "grocery_lists_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "grocery_lists_owner_created" ON "grocery_lists" USING btree ("user_id","created_at","id");