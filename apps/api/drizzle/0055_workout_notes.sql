ALTER TABLE "strength_sets" ADD COLUMN "live_note" text;--> statement-breakpoint
ALTER TABLE "strength_sets" ADD COLUMN "show_next_time" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "strength_workout_exercises" ADD COLUMN "live_note" text;--> statement-breakpoint
ALTER TABLE "strength_workout_exercises" ADD COLUMN "show_next_time" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "strength_sets" ADD CONSTRAINT "strengthSets_live_note" CHECK (char_length("strength_sets"."live_note") <= 4000 and (not "strength_sets"."show_next_time" or nullif(btrim("strength_sets"."live_note"), '') is not null));--> statement-breakpoint
ALTER TABLE "strength_workout_exercises" ADD CONSTRAINT "workoutExercises_live_note" CHECK (char_length("strength_workout_exercises"."live_note") <= 4000 and (not "strength_workout_exercises"."show_next_time" or nullif(btrim("strength_workout_exercises"."live_note"), '') is not null));