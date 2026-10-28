CREATE TABLE "peregrine"."issue_deliverables" (
	"issue_id" uuid NOT NULL,
	"deliverable_id" uuid NOT NULL,
	"state" text DEFAULT 'missing' NOT NULL,
	"attachment_id" uuid,
	"updated_by" uuid,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "issue_deliverables_issue_id_deliverable_id_pk" PRIMARY KEY("issue_id","deliverable_id"),
	CONSTRAINT "issue_deliverable_state_valid" CHECK ("peregrine"."issue_deliverables"."state" IN ('missing','in_progress','ready','signed'))
);
--> statement-breakpoint
CREATE TABLE "peregrine"."issue_field_values" (
	"issue_id" uuid NOT NULL,
	"field_id" uuid NOT NULL,
	"value" text NOT NULL,
	CONSTRAINT "issue_field_values_issue_id_field_id_pk" PRIMARY KEY("issue_id","field_id")
);
--> statement-breakpoint
CREATE TABLE "peregrine"."team_deliverables" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" integer NOT NULL,
	"ready_from_status_id" uuid,
	"signed_from_status_id" uuid,
	"condition" jsonb
);
--> statement-breakpoint
CREATE TABLE "peregrine"."team_fields" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"team_id" uuid NOT NULL,
	"name" text NOT NULL,
	"type" text NOT NULL,
	"options" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"position" integer NOT NULL,
	"required_from_status_id" uuid,
	CONSTRAINT "team_field_type_valid" CHECK ("peregrine"."team_fields"."type" IN ('text','select'))
);
--> statement-breakpoint
ALTER TABLE "peregrine"."teams" ADD COLUMN "workflow_template" text;--> statement-breakpoint
ALTER TABLE "peregrine"."teams" ADD COLUMN "task_checklist_template" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "peregrine"."issue_deliverables" ADD CONSTRAINT "issue_deliverables_issue_id_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "peregrine"."issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."issue_deliverables" ADD CONSTRAINT "issue_deliverables_deliverable_id_team_deliverables_id_fk" FOREIGN KEY ("deliverable_id") REFERENCES "peregrine"."team_deliverables"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."issue_deliverables" ADD CONSTRAINT "issue_deliverables_attachment_id_attachments_id_fk" FOREIGN KEY ("attachment_id") REFERENCES "peregrine"."attachments"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."issue_deliverables" ADD CONSTRAINT "issue_deliverables_updated_by_users_id_fk" FOREIGN KEY ("updated_by") REFERENCES "peregrine"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."issue_field_values" ADD CONSTRAINT "issue_field_values_issue_id_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "peregrine"."issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."issue_field_values" ADD CONSTRAINT "issue_field_values_field_id_team_fields_id_fk" FOREIGN KEY ("field_id") REFERENCES "peregrine"."team_fields"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."team_deliverables" ADD CONSTRAINT "team_deliverables_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "peregrine"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."team_deliverables" ADD CONSTRAINT "team_deliverables_ready_from_status_id_statuses_id_fk" FOREIGN KEY ("ready_from_status_id") REFERENCES "peregrine"."statuses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."team_deliverables" ADD CONSTRAINT "team_deliverables_signed_from_status_id_statuses_id_fk" FOREIGN KEY ("signed_from_status_id") REFERENCES "peregrine"."statuses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."team_fields" ADD CONSTRAINT "team_fields_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "peregrine"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."team_fields" ADD CONSTRAINT "team_fields_required_from_status_id_statuses_id_fk" FOREIGN KEY ("required_from_status_id") REFERENCES "peregrine"."statuses"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "team_deliverables_team_id_idx" ON "peregrine"."team_deliverables" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "team_fields_team_id_idx" ON "peregrine"."team_fields" USING btree ("team_id");