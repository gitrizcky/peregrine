CREATE TABLE "peregrine"."sprint_capacities" (
	"cycle_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"capacity" integer,
	CONSTRAINT "sprint_capacities_cycle_id_user_id_pk" PRIMARY KEY("cycle_id","user_id"),
	CONSTRAINT "sprint_capacity_nonnegative" CHECK ("peregrine"."sprint_capacities"."capacity" IS NULL OR "peregrine"."sprint_capacities"."capacity" >= 0)
);
--> statement-breakpoint
ALTER TABLE "peregrine"."issues" ADD COLUMN "story_points" integer;--> statement-breakpoint
ALTER TABLE "peregrine"."issues" ADD COLUMN "story_point_allocations" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "peregrine"."team_members" ADD COLUMN "default_sprint_capacity" integer;--> statement-breakpoint
ALTER TABLE "peregrine"."workspace_members" ADD COLUMN "job_role" text;--> statement-breakpoint
ALTER TABLE "peregrine"."sprint_capacities" ADD CONSTRAINT "sprint_capacities_cycle_id_cycles_id_fk" FOREIGN KEY ("cycle_id") REFERENCES "peregrine"."cycles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."sprint_capacities" ADD CONSTRAINT "sprint_capacities_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "peregrine"."users"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE peregrine.workspace_members ADD CONSTRAINT workspace_member_job_role CHECK (job_role IS NULL OR job_role IN ('Project Manager','Solution Architect','Tech Lead','QA Lead','Developer','QA'));
ALTER TABLE peregrine.team_members ADD CONSTRAINT member_capacity_nonnegative CHECK (default_sprint_capacity IS NULL OR default_sprint_capacity >= 0);
ALTER TABLE peregrine.issues ADD CONSTRAINT task_points_nonnegative CHECK (story_points IS NULL OR story_points >= 0);
ALTER TABLE peregrine.issues ADD CONSTRAINT parent_task_estimates CHECK (parent_id IS NULL OR (story_points IS NULL AND story_point_allocations = '{}'::jsonb));
--> statement-breakpoint
CREATE FUNCTION peregrine.valid_point_allocations(points integer, allocations jsonb) RETURNS boolean LANGUAGE plpgsql IMMUTABLE AS $$
DECLARE item record; total numeric := 0; amount numeric;
BEGIN
  IF jsonb_typeof(allocations) <> 'object' THEN RETURN false; END IF;
  IF points IS NULL THEN RETURN allocations = '{}'::jsonb; END IF;
  FOR item IN SELECT * FROM jsonb_each(allocations) LOOP
    IF item.key !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' OR jsonb_typeof(item.value) <> 'number' THEN RETURN false; END IF;
    amount := item.value::text::numeric;
    IF amount < 0 OR amount <> trunc(amount) OR amount > 2147483647 THEN RETURN false; END IF;
    total := total + amount;
  END LOOP;
  RETURN total <= points;
END $$;
ALTER TABLE peregrine.issues ADD CONSTRAINT valid_task_point_allocations CHECK (peregrine.valid_point_allocations(story_points,story_point_allocations));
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
    'storyPoints', item->'story_points', 'storyPointAllocations', COALESCE(item->'story_point_allocations','{}'::jsonb),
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
-- New observations start here; historical events remain immutable and estimates unknown.
SELECT peregrine.record_issue_snapshot(to_jsonb(i),'estimation_baseline') FROM peregrine.issues i;
--> statement-breakpoint
CREATE FUNCTION peregrine.track_estimation_configuration() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE item jsonb; previous jsonb; workspace uuid; person uuid; team uuid; cycle uuid; event_type text; event_id uuid;
BEGIN
  item := CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  previous := CASE WHEN TG_OP='INSERT' THEN NULL ELSE to_jsonb(OLD) END;
  person := (item->>'user_id')::uuid;
  IF TG_TABLE_NAME='workspace_members' THEN
    IF TG_OP='UPDATE' AND OLD.job_role IS NOT DISTINCT FROM NEW.job_role THEN RETURN NULL; END IF;
    workspace := (item->>'workspace_id')::uuid; event_type := 'workspace_member'; event_id := person;
    IF TG_OP='DELETE' OR item->>'job_role' IS NULL OR item->>'job_role' NOT IN ('Tech Lead','Developer') THEN
      UPDATE peregrine.issues i SET story_point_allocations = i.story_point_allocations - person::text
      FROM peregrine.teams t WHERE i.team_id=t.id AND t.workspace_id=workspace AND i.story_point_allocations ? person::text;
    END IF;
  ELSIF TG_TABLE_NAME='team_members' THEN
    IF TG_OP='UPDATE' AND OLD.default_sprint_capacity IS NOT DISTINCT FROM NEW.default_sprint_capacity THEN RETURN NULL; END IF;
    team := (item->>'team_id')::uuid;
    SELECT workspace_id INTO workspace FROM peregrine.teams WHERE id=team;
    event_type := 'member_capacity'; event_id := person;
    IF TG_OP='DELETE' THEN
      UPDATE peregrine.issues SET story_point_allocations=story_point_allocations-person::text WHERE team_id=team AND story_point_allocations ? person::text;
    END IF;
  ELSE
    IF TG_OP='UPDATE' AND OLD.capacity IS NOT DISTINCT FROM NEW.capacity THEN RETURN NULL; END IF;
    cycle := (item->>'cycle_id')::uuid;
    SELECT t.workspace_id INTO workspace FROM peregrine.cycles c JOIN peregrine.teams t ON t.id=c.team_id WHERE c.id=cycle;
    event_type := 'sprint_capacity'; event_id := cycle;
  END IF;
  IF workspace IS NOT NULL THEN
    INSERT INTO peregrine.reporting_events(workspace_id,entity_id,entity_type,kind,data)
    VALUES(workspace,event_id,event_type,lower(TG_OP),jsonb_build_object('previous',previous,'current',CASE WHEN TG_OP='DELETE' THEN NULL ELSE item END));
  END IF;
  RETURN NULL;
END $$;
CREATE TRIGGER estimation_job_role AFTER INSERT OR UPDATE OR DELETE ON peregrine.workspace_members FOR EACH ROW EXECUTE FUNCTION peregrine.track_estimation_configuration();
CREATE TRIGGER estimation_default_capacity AFTER INSERT OR UPDATE OR DELETE ON peregrine.team_members FOR EACH ROW EXECUTE FUNCTION peregrine.track_estimation_configuration();
CREATE TRIGGER estimation_sprint_capacity AFTER INSERT OR UPDATE OR DELETE ON peregrine.sprint_capacities FOR EACH ROW EXECUTE FUNCTION peregrine.track_estimation_configuration();
