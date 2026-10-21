CREATE TABLE "peregrine"."reporting_events" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"workspace_id" uuid NOT NULL,
	"entity_id" uuid NOT NULL,
	"entity_type" text NOT NULL,
	"kind" text NOT NULL,
	"occurred_at" timestamp with time zone DEFAULT now() NOT NULL,
	"data" jsonb NOT NULL
);
--> statement-breakpoint
ALTER TABLE "peregrine"."issues" ADD COLUMN "planned_start" date;--> statement-breakpoint
ALTER TABLE "peregrine"."projects" ADD COLUMN "planned_start" date;--> statement-breakpoint
ALTER TABLE "peregrine"."workspaces" ADD COLUMN "reporting_timezone" text DEFAULT 'Asia/Jakarta' NOT NULL;--> statement-breakpoint
ALTER TABLE "peregrine"."workspaces" ADD COLUMN "tracking_started_at" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE INDEX "reporting_workspace_time_idx" ON "peregrine"."reporting_events" USING btree ("workspace_id","occurred_at");--> statement-breakpoint
CREATE INDEX "reporting_entity_time_idx" ON "peregrine"."reporting_events" USING btree ("entity_id","occurred_at","id");--> statement-breakpoint
ALTER TABLE peregrine.issues ADD CONSTRAINT issue_planned_dates CHECK (planned_start IS NULL OR due_date IS NULL OR planned_start <= due_date) NOT VALID;
ALTER TABLE peregrine.projects ADD CONSTRAINT project_planned_dates CHECK (planned_start IS NULL OR planned_start <= target_date) NOT VALID;
ALTER TABLE peregrine.cycles ADD CONSTRAINT cycle_planned_dates CHECK (starts_at <= ends_at) NOT VALID;
--> statement-breakpoint
CREATE FUNCTION peregrine.record_issue_snapshot(item jsonb, reason text) RETURNS void LANGUAGE plpgsql AS $$
DECLARE
  snapshot jsonb; previous jsonb; category text; workspace uuid; clock timestamptz := statement_timestamp();
BEGIN
  SELECT data, workspace_id INTO previous, workspace FROM peregrine.reporting_events WHERE entity_id = (item->>'id')::uuid AND entity_type = 'task' ORDER BY occurred_at DESC, id DESC LIMIT 1;
  workspace := COALESCE((SELECT t.workspace_id FROM peregrine.teams t WHERE t.id = (item->>'team_id')::uuid),workspace);
  IF workspace IS NULL THEN RETURN; END IF;
  SELECT s.type::text INTO category FROM peregrine.statuses s WHERE s.id = (item->>'status_id')::uuid;
  category := COALESCE(category,previous->>'statusType');
  snapshot := jsonb_build_object(
    'id', item->>'id', 'identifier', item->>'identifier', 'title', item->>'title',
    'teamId', item->>'team_id', 'teamName', COALESCE((SELECT name FROM peregrine.teams WHERE id=(item->>'team_id')::uuid),previous->>'teamName'),
    'projectId', item->'project_id', 'projectName', COALESCE((SELECT name FROM peregrine.projects WHERE id=(item->>'project_id')::uuid),previous->>'projectName'), 'parentId', item->'parent_id',
    'statusType', category, 'statusId', item->>'status_id', 'priority', item->>'priority',
    'assigneeIds', CASE WHEN jsonb_array_length(COALESCE(item->'assignee_ids', '[]')) > 0 THEN item->'assignee_ids'
      WHEN item->>'assignee_id' IS NOT NULL THEN jsonb_build_array(item->>'assignee_id') ELSE '[]'::jsonb END,
    'dueDate', item->'due_date', 'plannedStart', item->'planned_start', 'createdAt', item->>'created_at',
    'cycleIds', COALESCE((SELECT jsonb_agg(cycle_id::text ORDER BY cycle_id) FROM peregrine.cycle_issues WHERE issue_id = (item->>'id')::uuid), '[]'),
    'deleted', reason = 'deleted'
  );
  IF previous IS NOT NULL AND snapshot = previous - ARRAY['firstStartedAt','currentStartedAt','completedAt','completionCycleIds','unknownStart'] THEN RETURN; END IF;
  snapshot := snapshot || jsonb_build_object(
    'firstStartedAt', previous->'firstStartedAt', 'currentStartedAt', previous->'currentStartedAt',
    'completedAt', previous->'completedAt', 'completionCycleIds', COALESCE(previous->'completionCycleIds','[]'),
    'unknownStart', COALESCE((previous->>'unknownStart')::boolean, reason = 'baseline' AND category = 'started')
  );
  IF reason = 'baseline' THEN
    snapshot := snapshot || jsonb_build_object('firstStartedAt',NULL,'currentStartedAt',NULL,'completedAt',NULL);
  ELSIF reason <> 'deleted' THEN
    IF category <> 'started' THEN snapshot := snapshot || jsonb_build_object('currentStartedAt',NULL); END IF;
    IF category <> 'completed' THEN snapshot := snapshot || jsonb_build_object('completedAt',NULL,'completionCycleIds','[]'::jsonb); END IF;
    IF reason IN ('created','updated') THEN
      IF category = 'started' AND COALESCE(previous->>'statusType','') <> 'started' THEN
        snapshot := snapshot || jsonb_build_object('currentStartedAt',clock,'firstStartedAt',COALESCE(previous->>'firstStartedAt',clock::text));
      END IF;
      IF category = 'completed' AND COALESCE(previous->>'statusType','') <> 'completed' THEN
        snapshot := snapshot || jsonb_build_object('completedAt',clock,'completionCycleIds',snapshot->'cycleIds');
      END IF;
    END IF;
  END IF;
  INSERT INTO peregrine.reporting_events(workspace_id,entity_id,entity_type,kind,occurred_at,data)
    VALUES(workspace,(item->>'id')::uuid,'task',reason,clock,snapshot);
END $$;
--> statement-breakpoint
CREATE FUNCTION peregrine.track_issue() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN PERFORM peregrine.record_issue_snapshot(to_jsonb(OLD),'deleted'); RETURN OLD; END IF;
  PERFORM peregrine.record_issue_snapshot(to_jsonb(NEW), CASE WHEN TG_OP = 'INSERT' THEN 'created' ELSE 'updated' END);
  RETURN NEW;
END $$;
CREATE TRIGGER reporting_issue AFTER INSERT OR UPDATE OR DELETE ON peregrine.issues FOR EACH ROW EXECUTE FUNCTION peregrine.track_issue();
--> statement-breakpoint
CREATE FUNCTION peregrine.track_membership() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE item peregrine.issues; task_id uuid;
BEGIN
  task_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.issue_id ELSE NEW.issue_id END;
  SELECT * INTO item FROM peregrine.issues WHERE id = task_id FOR UPDATE;
  IF FOUND THEN PERFORM peregrine.record_issue_snapshot(to_jsonb(item),'membership'); END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER reporting_membership AFTER INSERT OR DELETE ON peregrine.cycle_issues FOR EACH ROW EXECUTE FUNCTION peregrine.track_membership();
--> statement-breakpoint
CREATE FUNCTION peregrine.track_status_configuration() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE item peregrine.issues;
BEGIN
  IF OLD.type IS DISTINCT FROM NEW.type THEN
    FOR item IN SELECT * FROM peregrine.issues WHERE status_id = NEW.id FOR UPDATE LOOP
      PERFORM peregrine.record_issue_snapshot(to_jsonb(item),'reclassified');
    END LOOP;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER reporting_status AFTER UPDATE ON peregrine.statuses FOR EACH ROW EXECUTE FUNCTION peregrine.track_status_configuration();
--> statement-breakpoint
CREATE FUNCTION peregrine.track_cycle() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE item jsonb; workspace uuid;
BEGIN
  IF TG_OP = 'UPDATE' AND to_jsonb(OLD) = to_jsonb(NEW) THEN RETURN NEW; END IF;
  item := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  SELECT workspace_id INTO workspace FROM peregrine.teams WHERE id = (item->>'team_id')::uuid;
  IF workspace IS NULL THEN SELECT workspace_id INTO workspace FROM peregrine.reporting_events WHERE entity_id=(item->>'id')::uuid ORDER BY id DESC LIMIT 1; END IF;
  INSERT INTO peregrine.reporting_events(workspace_id,entity_id,entity_type,kind,occurred_at,data)
  VALUES(workspace,(item->>'id')::uuid,'cycle',CASE WHEN TG_OP='UPDATE' AND (OLD.starts_at IS DISTINCT FROM NEW.starts_at OR OLD.ends_at IS DISTINCT FROM NEW.ends_at) THEN 'schedule' ELSE lower(TG_OP) END,statement_timestamp(),item);
  RETURN NULL;
END $$;
CREATE TRIGGER reporting_cycle AFTER INSERT OR UPDATE OR DELETE ON peregrine.cycles FOR EACH ROW EXECUTE FUNCTION peregrine.track_cycle();
--> statement-breakpoint
SELECT peregrine.record_issue_snapshot(to_jsonb(i),'baseline') FROM peregrine.issues i;
INSERT INTO peregrine.reporting_events(workspace_id,entity_id,entity_type,kind,data)
SELECT t.workspace_id,c.id,'cycle','baseline',to_jsonb(c) FROM peregrine.cycles c JOIN peregrine.teams t ON t.id=c.team_id;
