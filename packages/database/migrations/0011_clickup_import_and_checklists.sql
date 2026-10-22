CREATE TABLE "peregrine"."checklist_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issue_id" uuid NOT NULL,
	"text" text NOT NULL,
	"checked" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE "peregrine"."clickup_import_tasks" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"external_id" text NOT NULL,
	"issue_id" uuid,
	"source_url" text,
	"imported_by" uuid NOT NULL,
	"imported_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "clickup_import_tasks_team_id_external_id_unique" UNIQUE("team_id","external_id")
);
--> statement-breakpoint
ALTER TABLE "peregrine"."checklist_items" ADD CONSTRAINT "checklist_items_issue_id_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "peregrine"."issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."clickup_import_tasks" ADD CONSTRAINT "clickup_import_tasks_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "peregrine"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."clickup_import_tasks" ADD CONSTRAINT "clickup_import_tasks_issue_id_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "peregrine"."issues"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."clickup_import_tasks" ADD CONSTRAINT "clickup_import_tasks_imported_by_users_id_fk" FOREIGN KEY ("imported_by") REFERENCES "peregrine"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "checklist_items_issue_id_idx" ON "peregrine"."checklist_items" USING btree ("issue_id");