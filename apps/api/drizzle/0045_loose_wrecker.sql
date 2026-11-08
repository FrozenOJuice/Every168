CREATE TABLE "food_catalogue_favourites" (
	"user_id" uuid NOT NULL,
	"catalogue_id" uuid NOT NULL,
	"favourite" boolean NOT NULL,
	"version" integer DEFAULT 2 NOT NULL,
	CONSTRAINT "food_catalogue_favourites_user_id_catalogue_id_pk" PRIMARY KEY("user_id","catalogue_id"),
	CONSTRAINT "catalogue_favourite_version" CHECK ("food_catalogue_favourites"."version">1)
);
--> statement-breakpoint
ALTER TABLE "food_catalogue" ADD COLUMN "brand" text;--> statement-breakpoint
ALTER TABLE "food_catalogue" ADD COLUMN "restaurant" text;--> statement-breakpoint
ALTER TABLE "food_entries" ADD COLUMN "brand_snapshot" text;--> statement-breakpoint
ALTER TABLE "food_entries" ADD COLUMN "restaurant_snapshot" text;--> statement-breakpoint
ALTER TABLE "foods" ADD COLUMN "brand" text;--> statement-breakpoint
ALTER TABLE "foods" ADD COLUMN "restaurant" text;--> statement-breakpoint
ALTER TABLE "food_catalogue_favourites" ADD CONSTRAINT "food_catalogue_favourites_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "food_catalogue_favourites" ADD CONSTRAINT "food_catalogue_favourites_catalogue_id_food_catalogue_id_fk" FOREIGN KEY ("catalogue_id") REFERENCES "public"."food_catalogue"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "foods" ADD CONSTRAINT "food_brand_bounds" CHECK ("foods"."brand" is null or char_length(btrim("foods"."brand")) between 1 and 120);--> statement-breakpoint
ALTER TABLE "foods" ADD CONSTRAINT "food_restaurant_bounds" CHECK ("foods"."restaurant" is null or char_length(btrim("foods"."restaurant")) between 1 and 120);