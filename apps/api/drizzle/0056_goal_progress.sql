CREATE TABLE "goal_routines" (
	"user_id" uuid NOT NULL,
	"goal_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	CONSTRAINT "goal_routines_user_id_goal_id_item_id_pk" PRIMARY KEY("user_id","goal_id","item_id")
);
--> statement-breakpoint
CREATE TABLE "goal_tasks" (
	"user_id" uuid NOT NULL,
	"goal_id" uuid NOT NULL,
	"item_id" uuid NOT NULL,
	CONSTRAINT "goal_tasks_user_id_goal_id_item_id_pk" PRIMARY KEY("user_id","goal_id","item_id")
);
--> statement-breakpoint
ALTER TABLE "routines" ADD CONSTRAINT "routines_owner_id" UNIQUE("user_id","id");--> statement-breakpoint
ALTER TABLE "goals" ADD COLUMN "milestones" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "goal_routines" ADD CONSTRAINT "goal_routines_user_id_goal_id_goals_user_id_id_fk" FOREIGN KEY ("user_id","goal_id") REFERENCES "public"."goals"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_routines" ADD CONSTRAINT "goal_routines_user_id_item_id_routines_user_id_id_fk" FOREIGN KEY ("user_id","item_id") REFERENCES "public"."routines"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_tasks" ADD CONSTRAINT "goal_tasks_user_id_goal_id_goals_user_id_id_fk" FOREIGN KEY ("user_id","goal_id") REFERENCES "public"."goals"("user_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "goal_tasks" ADD CONSTRAINT "goal_tasks_user_id_item_id_tasks_user_id_id_fk" FOREIGN KEY ("user_id","item_id") REFERENCES "public"."tasks"("user_id","id") ON DELETE cascade ON UPDATE no action;
