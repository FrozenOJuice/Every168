ALTER TABLE "tasks" DROP COLUMN "inbox";
--> statement-breakpoint
-- Remove the retired field from stored recurrence inputs as well as the row shape.
UPDATE "tasks" SET "repeat_template" = "repeat_template" - 'inbox'
WHERE "repeat_template" ? 'inbox';
