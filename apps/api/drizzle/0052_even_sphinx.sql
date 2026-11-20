CREATE TABLE "grocery_trips" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) with time zone DEFAULT now() NOT NULL,
	"grocery_list_id" uuid NOT NULL,
	"time_block_id" uuid,
	CONSTRAINT "grocery_trip_block" UNIQUE("time_block_id"),
	CONSTRAINT "grocery_trip_revision" CHECK ("grocery_trips"."version">0 and isfinite("grocery_trips"."created_at") and isfinite("grocery_trips"."updated_at"))
);
--> statement-breakpoint
ALTER TABLE "grocery_lists" ADD CONSTRAINT "grocery_lists_owner_id" UNIQUE("user_id","id");
--> statement-breakpoint
ALTER TABLE "grocery_trips" ADD CONSTRAINT "grocery_trips_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grocery_trips" ADD CONSTRAINT "grocery_trips_time_block_id_time_blocks_id_fk" FOREIGN KEY ("time_block_id") REFERENCES "public"."time_blocks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grocery_trips" ADD CONSTRAINT "grocery_trips_user_id_grocery_list_id_grocery_lists_user_id_id_fk" FOREIGN KEY ("user_id","grocery_list_id") REFERENCES "public"."grocery_lists"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "grocery_trips" ADD CONSTRAINT "grocery_trips_user_id_time_block_id_time_blocks_user_id_id_fk" FOREIGN KEY ("user_id","time_block_id") REFERENCES "public"."time_blocks"("user_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "grocery_trip_owner_list" ON "grocery_trips" USING btree ("user_id","grocery_list_id");--> statement-breakpoint

--> statement-breakpoint
CREATE TRIGGER grocery_trips_revision BEFORE UPDATE ON grocery_trips FOR EACH ROW EXECUTE FUNCTION advance_record_revision();
