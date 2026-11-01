CREATE TABLE "peregrine"."classification_migrations" (
	"workspace_id" uuid PRIMARY KEY NOT NULL,
	"actor_id" uuid NOT NULL,
	"preview_hash" text NOT NULL,
	"audit" jsonb NOT NULL,
	"applied_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "peregrine"."issues" DROP CONSTRAINT "parent_task_estimates";--> statement-breakpoint
ALTER TABLE "peregrine"."issues" ADD COLUMN "work_type" text;--> statement-breakpoint
ALTER TABLE "peregrine"."issues" ADD COLUMN "wbs_parent_id" uuid;--> statement-breakpoint
ALTER TABLE "peregrine"."statuses" ADD COLUMN "workflow_scope" text DEFAULT 'delivery' NOT NULL;--> statement-breakpoint
ALTER TABLE "peregrine"."workspaces" ADD COLUMN "classification_activated_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "peregrine"."classification_migrations" ADD CONSTRAINT "classification_migrations_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "peregrine"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE peregrine.issues ADD CONSTRAINT parent_task_estimates CHECK (CASE WHEN work_type IS NULL THEN parent_id IS NULL OR (story_points IS NULL AND story_point_allocations='{}'::jsonb) ELSE work_type IN ('story','task','bug') OR (story_points IS NULL AND story_point_allocations='{}'::jsonb) END);
--> statement-breakpoint
-- Preserve the scheduling tree before work classification is activated.
UPDATE peregrine.issues SET wbs_parent_id = parent_id;
CREATE INDEX issues_parent_idx ON peregrine.issues(parent_id);
CREATE INDEX issues_wbs_parent_idx ON peregrine.issues(wbs_parent_id);
ALTER TABLE peregrine.issues ADD CONSTRAINT work_type_valid CHECK (work_type IS NULL OR work_type IN ('epic','story','task','bug','subtask'));
ALTER TABLE peregrine.statuses ADD CONSTRAINT workflow_scope_valid CHECK (workflow_scope IN ('delivery','epic'));

-- Deferred checks see the final state of subtree moves and migrations.
CREATE FUNCTION peregrine.check_work_hierarchy() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE i peregrine.issues; p peregrine.issues; scope text; active boolean;
BEGIN
 SELECT * INTO i FROM peregrine.issues WHERE id = COALESCE(NEW.id, OLD.id);
 IF NOT FOUND THEN
  IF EXISTS (SELECT 1 FROM peregrine.issues c JOIN peregrine.teams t ON t.id=c.team_id JOIN peregrine.workspaces w ON w.id=t.workspace_id WHERE c.parent_id=OLD.id AND w.classification_activated_at IS NOT NULL) THEN RAISE EXCEPTION 'Detach or promote surviving children before deleting work'; END IF;
  RETURN NULL;
 END IF;
 SELECT w.classification_activated_at IS NOT NULL INTO active FROM peregrine.workspaces w JOIN peregrine.teams t ON t.workspace_id=w.id WHERE t.id=i.team_id;
 IF NOT active THEN RETURN NULL; END IF;
 IF i.work_type IS NULL THEN RAISE EXCEPTION 'Work type is required after classification activation'; END IF;
 SELECT workflow_scope INTO scope FROM peregrine.statuses WHERE id=i.status_id AND team_id=i.team_id;
 IF scope IS DISTINCT FROM (CASE WHEN i.work_type='epic' THEN 'epic' ELSE 'delivery' END) THEN RAISE EXCEPTION 'Invalid workflow scope'; END IF;
 IF i.parent_id IS NOT NULL THEN
  SELECT * INTO p FROM peregrine.issues WHERE id=i.parent_id;
  IF NOT FOUND OR p.id=i.id OR p.team_id<>i.team_id OR p.project_id IS DISTINCT FROM i.project_id
    OR NOT ((i.work_type IN ('story','task','bug') AND p.work_type='epic') OR (i.work_type='subtask' AND p.work_type IN ('story','task','bug')))
  THEN RAISE EXCEPTION 'Invalid work parent'; END IF;
 ELSIF i.work_type='subtask' THEN RAISE EXCEPTION 'Subtasks require a delivery parent'; END IF;
 IF EXISTS(SELECT 1 FROM peregrine.issues c WHERE c.parent_id=i.id AND (c.team_id<>i.team_id OR c.project_id IS DISTINCT FROM i.project_id OR NOT ((i.work_type='epic' AND c.work_type IN ('story','task','bug')) OR (i.work_type IN ('story','task','bug') AND c.work_type='subtask')))) THEN RAISE EXCEPTION 'Invalid work children'; END IF;
 IF i.work_type IN ('epic','subtask') AND EXISTS(SELECT 1 FROM peregrine.cycle_issues WHERE issue_id=i.id) THEN RAISE EXCEPTION 'Only delivery work can be assigned to a sprint'; END IF;
 RETURN NULL;
END $$;
CREATE CONSTRAINT TRIGGER work_hierarchy_check AFTER INSERT OR UPDATE OR DELETE ON peregrine.issues DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION peregrine.check_work_hierarchy();
CREATE FUNCTION peregrine.check_work_cycle() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM peregrine.issues i JOIN peregrine.cycles c ON c.id=NEW.cycle_id WHERE i.id=NEW.issue_id AND (i.team_id<>c.team_id OR i.work_type IN ('epic','subtask'))) THEN RAISE EXCEPTION 'Invalid sprint assignment'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER work_cycle_check BEFORE INSERT OR UPDATE ON peregrine.cycle_issues FOR EACH ROW EXECUTE FUNCTION peregrine.check_work_cycle();

--> statement-breakpoint
CREATE OR REPLACE FUNCTION peregrine.record_issue_snapshot(item jsonb, reason text) RETURNS void LANGUAGE plpgsql AS $$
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
    'workType', item->'work_type', 'storyPoints', item->'story_points', 'storyPointAllocations', COALESCE(item->'story_point_allocations','{}'::jsonb),
    'statusType', category, 'statusId', item->>'status_id', 'priority', item->>'priority',
    'assigneeIds', CASE WHEN jsonb_array_length(COALESCE(item->'assignee_ids', '[]')) > 0 THEN item->'assignee_ids'
      WHEN item->>'assignee_id' IS NOT NULL THEN jsonb_build_array(item->>'assignee_id') ELSE '[]'::jsonb END,
    'dueDate', item->'due_date', 'plannedStart', item->'planned_start', 'createdAt', item->>'created_at',
    'cycleIds', COALESCE((SELECT jsonb_agg(cycle_id::text ORDER BY cycle_id) FROM peregrine.cycle_issues WHERE issue_id = (item->>'id')::uuid), '[]'),
    'deleted', reason = 'deleted'
  );
  IF previous IS NOT NULL AND snapshot = previous - ARRAY['firstStartedAt','currentStartedAt','completedAt','completionCycleIds','unknownStart','completionStoryPoints','completionPointAllocations'] THEN RETURN; END IF;
  snapshot := snapshot || jsonb_build_object(
    'firstStartedAt', previous->'firstStartedAt', 'currentStartedAt', previous->'currentStartedAt',
    'completedAt', previous->'completedAt', 'completionStoryPoints', previous->'completionStoryPoints', 'completionPointAllocations', previous->'completionPointAllocations', 'completionCycleIds', COALESCE(previous->'completionCycleIds','[]'),
    'unknownStart', COALESCE((previous->>'unknownStart')::boolean, reason = 'baseline' AND category = 'started')
  );
  IF reason = 'baseline' THEN
    snapshot := snapshot || jsonb_build_object('firstStartedAt',NULL,'currentStartedAt',NULL,'completedAt',NULL);
  ELSIF reason <> 'deleted' THEN
    IF category <> 'started' THEN snapshot := snapshot || jsonb_build_object('currentStartedAt',NULL); END IF;
    IF category <> 'completed' THEN snapshot := snapshot || jsonb_build_object('completedAt',NULL,'completionCycleIds','[]'::jsonb,'completionStoryPoints',NULL,'completionPointAllocations',NULL); END IF;
    IF reason IN ('created','updated') THEN
      IF category = 'started' AND COALESCE(previous->>'statusType','') <> 'started' THEN
        snapshot := snapshot || jsonb_build_object('currentStartedAt',clock,'firstStartedAt',COALESCE(previous->>'firstStartedAt',clock::text));
      END IF;
      IF category = 'completed' AND COALESCE(previous->>'statusType','') <> 'completed' THEN
        snapshot := snapshot || jsonb_build_object('completedAt',clock,'completionCycleIds',snapshot->'cycleIds','completionStoryPoints',snapshot->'storyPoints','completionPointAllocations',snapshot->'storyPointAllocations');
      END IF;
    END IF;
  END IF;
  INSERT INTO peregrine.reporting_events(workspace_id,entity_id,entity_type,kind,occurred_at,data)
    VALUES(workspace,(item->>'id')::uuid,'task',reason,clock,snapshot);
END $$;

--> statement-breakpoint
CREATE FUNCTION peregrine.protect_epic_status() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.workflow_scope='epic' AND EXISTS (SELECT 1 FROM peregrine.teams WHERE id=OLD.team_id) THEN
  IF NEW.name IS DISTINCT FROM OLD.name OR NEW.type IS DISTINCT FROM OLD.type OR NEW.workflow_scope IS DISTINCT FROM OLD.workflow_scope OR NEW.team_id IS DISTINCT FROM OLD.team_id THEN RAISE EXCEPTION 'Epic statuses are fixed'; END IF;
 END IF;
 IF TG_OP='UPDATE' AND EXISTS (SELECT 1 FROM peregrine.issues i WHERE i.status_id=NEW.id AND i.work_type IS NOT NULL AND (i.team_id<>NEW.team_id OR (CASE WHEN i.work_type='epic' THEN 'epic' ELSE 'delivery' END)<>NEW.workflow_scope)) THEN RAISE EXCEPTION 'Status scope conflicts with existing work'; END IF;
 RETURN CASE WHEN TG_OP='DELETE' THEN OLD ELSE NEW END;
END $$;
CREATE TRIGGER protect_epic_status BEFORE UPDATE ON peregrine.statuses FOR EACH ROW EXECUTE FUNCTION peregrine.protect_epic_status();

--> statement-breakpoint
-- Existing corrupt legacy links are reported by the activation preview. New
-- writes must always retain valid parent references, including concurrent deletes.
ALTER TABLE peregrine.issues ADD CONSTRAINT issues_parent_id_issues_id_fk FOREIGN KEY (parent_id) REFERENCES peregrine.issues(id) DEFERRABLE INITIALLY DEFERRED NOT VALID;
ALTER TABLE peregrine.issues ADD CONSTRAINT issues_wbs_parent_id_issues_id_fk FOREIGN KEY (wbs_parent_id) REFERENCES peregrine.issues(id) DEFERRABLE INITIALLY DEFERRED NOT VALID;
