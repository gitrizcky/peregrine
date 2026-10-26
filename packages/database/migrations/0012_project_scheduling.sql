CREATE TABLE "peregrine"."schedule_dependencies" (
	"project_id" uuid NOT NULL,
	"successor_id" uuid NOT NULL,
	"predecessor_id" uuid NOT NULL,
	"type" text NOT NULL,
	"lag_minutes" integer NOT NULL,
	CONSTRAINT "schedule_dependencies_project_id_successor_id_predecessor_id_pk" PRIMARY KEY("project_id","successor_id","predecessor_id"),
	CONSTRAINT "schedule_link_valid" CHECK ("peregrine"."schedule_dependencies"."type" IN ('FS','SS','FF','SF') AND "peregrine"."schedule_dependencies"."successor_id" <> "peregrine"."schedule_dependencies"."predecessor_id"),
	CONSTRAINT "schedule_lag_valid" CHECK ("peregrine"."schedule_dependencies"."lag_minutes" BETWEEN -1752000 AND 1752000)
);
--> statement-breakpoint
CREATE TABLE "peregrine"."schedule_drafts" (
	"project_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"base_revision" integer NOT NULL,
	"draft_revision" integer DEFAULT 1 NOT NULL,
	"plan" jsonb NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "schedule_drafts_project_id_user_id_pk" PRIMARY KEY("project_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "peregrine"."task_schedules" (
	"issue_id" uuid PRIMARY KEY NOT NULL,
	"project_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"duration_minutes" integer NOT NULL,
	"mode" text NOT NULL,
	"manual_start" text,
	"manual_finish" text,
	CONSTRAINT "task_schedules_project_issue_unique" UNIQUE("project_id","issue_id"),
	CONSTRAINT "schedule_duration_valid" CHECK ("peregrine"."task_schedules"."duration_minutes" BETWEEN 0 AND 1752000),
	CONSTRAINT "schedule_mode_valid" CHECK ("peregrine"."task_schedules"."mode" IN ('auto','manual'))
);
--> statement-breakpoint
ALTER TABLE "peregrine"."projects" ADD COLUMN "schedule_revision" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "peregrine"."projects" ADD COLUMN "schedule_calendar" jsonb;--> statement-breakpoint
ALTER TABLE "peregrine"."schedule_dependencies" ADD CONSTRAINT "schedule_dependencies_project_id_successor_id_task_schedules_project_id_issue_id_fk" FOREIGN KEY ("project_id","successor_id") REFERENCES "peregrine"."task_schedules"("project_id","issue_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."schedule_dependencies" ADD CONSTRAINT "schedule_dependencies_project_id_predecessor_id_task_schedules_project_id_issue_id_fk" FOREIGN KEY ("project_id","predecessor_id") REFERENCES "peregrine"."task_schedules"("project_id","issue_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."schedule_drafts" ADD CONSTRAINT "schedule_drafts_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "peregrine"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."schedule_drafts" ADD CONSTRAINT "schedule_drafts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "peregrine"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."task_schedules" ADD CONSTRAINT "task_schedules_issue_id_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "peregrine"."issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."task_schedules" ADD CONSTRAINT "task_schedules_project_id_projects_id_fk" FOREIGN KEY ("project_id") REFERENCES "peregrine"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "task_schedules_project_idx" ON "peregrine"."task_schedules" USING btree ("project_id");--> statement-breakpoint
CREATE FUNCTION peregrine.bump_task_schedule_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND (NEW.title,NEW.parent_id,NEW.project_id,NEW.planned_start,NEW.due_date) IS NOT DISTINCT FROM (OLD.title,OLD.parent_id,OLD.project_id,OLD.planned_start,OLD.due_date) THEN RETURN NEW; END IF;
  IF TG_OP <> 'INSERT' AND OLD.project_id IS NOT NULL THEN
    UPDATE peregrine.projects SET schedule_revision=schedule_revision+1 WHERE id=OLD.project_id;
  END IF;
  IF TG_OP <> 'DELETE' AND NEW.project_id IS NOT NULL AND (TG_OP='INSERT' OR NEW.project_id IS DISTINCT FROM OLD.project_id) THEN
    UPDATE peregrine.projects SET schedule_revision=schedule_revision+1 WHERE id=NEW.project_id;
  END IF;
  IF TG_OP='DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER scheduling_task_revision AFTER INSERT OR UPDATE OR DELETE ON peregrine.issues FOR EACH ROW EXECUTE FUNCTION peregrine.bump_task_schedule_revision();
--> statement-breakpoint
CREATE FUNCTION peregrine.bump_project_schedule_revision() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF (NEW.planned_start,NEW.target_date,NEW.schedule_calendar) IS DISTINCT FROM (OLD.planned_start,OLD.target_date,OLD.schedule_calendar) THEN NEW.schedule_revision=GREATEST(NEW.schedule_revision,OLD.schedule_revision+1); END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER scheduling_project_revision BEFORE UPDATE ON peregrine.projects FOR EACH ROW EXECUTE FUNCTION peregrine.bump_project_schedule_revision();
--> statement-breakpoint
CREATE FUNCTION peregrine.check_schedule_membership() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM peregrine.issues WHERE id=NEW.issue_id AND project_id=NEW.project_id) THEN RAISE EXCEPTION 'Scheduled task must belong to its project'; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER scheduling_membership BEFORE INSERT OR UPDATE ON peregrine.task_schedules FOR EACH ROW EXECUTE FUNCTION peregrine.check_schedule_membership();
--> statement-breakpoint
CREATE FUNCTION peregrine.clean_moved_schedule_task() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.project_id IS DISTINCT FROM OLD.project_id THEN DELETE FROM peregrine.task_schedules WHERE issue_id=OLD.id; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER scheduling_moved_task BEFORE UPDATE OF project_id ON peregrine.issues FOR EACH ROW EXECUTE FUNCTION peregrine.clean_moved_schedule_task();
