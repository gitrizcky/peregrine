-- One-time recovery ONLY when 0016_story_points_capacity.sql was run manually.
-- Stop/cancel the Render deployment, then run this entire file in the Neon SQL
-- Editor on the same branch/database as Render's DATABASE_URL. Redeploy afterward.
-- This verifies the installed migration and inserts its missing Drizzle record.
-- It does not create/alter application objects or change application data.
-- Any failed check aborts the statement without recording the migration.
-- Function fingerprints deliberately require the exact checked-in SQL bodies
-- (normalizing CRLF). If they differ, inspect the mismatch rather than bypassing it.

DO $reconcile$
DECLARE
  expected record;
  actual record;
  migration_time CONSTANT bigint := 1793274035277;
  migration_hash CONSTANT text := 'b04d4177560a387d755c3d72139a77d25853cd1bd718680996d79083eb3a9a7a';
BEGIN
  PERFORM set_config('lock_timeout', '5s', true);
  PERFORM set_config('statement_timeout', '60s', true);
  PERFORM set_config('search_path', 'pg_catalog', true);

  LOCK TABLE drizzle.__drizzle_migrations IN SHARE ROW EXCLUSIVE MODE;
  SELECT created_at, hash INTO actual
    FROM drizzle.__drizzle_migrations ORDER BY created_at DESC LIMIT 1;
  IF actual.created_at = migration_time AND actual.hash = migration_hash THEN
    RAISE NOTICE 'Migration 0016 is already recorded; no changes made.';
    RETURN;
  END IF;
  IF actual.created_at IS DISTINCT FROM 1793214495067::bigint
     OR actual.hash IS DISTINCT FROM 'e3971e7e504424e3c8e6570f8607941099edacb61942b03624687314667cb4fe' THEN
    RAISE EXCEPTION 'Expected migration 0015 as the latest record. Inspect migration history before continuing.';
  END IF;

  -- All added columns, including types, nullability, and defaults.
  FOR expected IN SELECT * FROM (VALUES
    ('issues', 'story_points', 'integer', false, NULL::text),
    ('issues', 'story_point_allocations', 'jsonb', true, '''{}''::jsonb'),
    ('team_members', 'default_sprint_capacity', 'integer', false, NULL),
    ('workspace_members', 'job_role', 'text', false, NULL),
    ('sprint_capacities', 'cycle_id', 'uuid', true, NULL),
    ('sprint_capacities', 'user_id', 'uuid', true, NULL),
    ('sprint_capacities', 'capacity', 'integer', false, NULL)
  ) AS checks(table_name, column_name, type_name, not_null, default_sql) LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_attribute a
      LEFT JOIN pg_attrdef d ON d.adrelid = a.attrelid AND d.adnum = a.attnum
      WHERE a.attrelid = to_regclass('peregrine.' || expected.table_name)
        AND a.attname = expected.column_name AND NOT a.attisdropped
        AND a.atttypid = to_regtype(expected.type_name)
        AND a.attnotnull = expected.not_null
        AND pg_get_expr(d.adbin, d.adrelid) IS NOT DISTINCT FROM expected.default_sql
    ) THEN
      RAISE EXCEPTION 'Missing or mismatched column: peregrine.%.%', expected.table_name, expected.column_name;
    END IF;
  END LOOP;

  -- Validated constraints, including their actual definitions.
  FOR expected IN SELECT * FROM (VALUES
    ('sprint_capacities', 'sprint_capacities_cycle_id_user_id_pk', 'PRIMARY KEY (cycle_id, user_id)'),
    ('sprint_capacities', 'sprint_capacity_nonnegative', 'CHECK (((capacity IS NULL) OR (capacity >= 0)))'),
    ('sprint_capacities', 'sprint_capacities_cycle_id_cycles_id_fk', 'FOREIGN KEY (cycle_id) REFERENCES peregrine.cycles(id) ON DELETE CASCADE'),
    ('sprint_capacities', 'sprint_capacities_user_id_users_id_fk', 'FOREIGN KEY (user_id) REFERENCES peregrine.users(id) ON DELETE CASCADE'),
    ('workspace_members', 'workspace_member_job_role', 'CHECK (((job_role IS NULL) OR (job_role = ANY (ARRAY[''Project Manager''::text, ''Solution Architect''::text, ''Tech Lead''::text, ''QA Lead''::text, ''Developer''::text, ''QA''::text]))))'),
    ('team_members', 'member_capacity_nonnegative', 'CHECK (((default_sprint_capacity IS NULL) OR (default_sprint_capacity >= 0)))'),
    ('issues', 'task_points_nonnegative', 'CHECK (((story_points IS NULL) OR (story_points >= 0)))'),
    ('issues', 'parent_task_estimates', 'CHECK (((parent_id IS NULL) OR ((story_points IS NULL) AND (story_point_allocations = ''{}''::jsonb))))'),
    ('issues', 'valid_task_point_allocations', 'CHECK (peregrine.valid_point_allocations(story_points, story_point_allocations))')
  ) AS checks(table_name, constraint_name, definition) LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_constraint c
      WHERE c.conrelid = to_regclass('peregrine.' || expected.table_name)
        AND c.conname = expected.constraint_name AND c.convalidated
        AND pg_get_constraintdef(c.oid) = expected.definition
    ) THEN
      RAISE EXCEPTION 'Missing or mismatched constraint: %', expected.constraint_name;
    END IF;
  END LOOP;

  -- Includes the replaced reporting function, not just newly created functions.
  FOR expected IN SELECT * FROM (VALUES
    ('peregrine.valid_point_allocations(integer,jsonb)', '155e9e4d5551ade321454042a7c6748f', 'boolean', 'i'),
    ('peregrine.record_issue_snapshot(jsonb,text)', '275382791c89231d73224853c421d0b8', 'void', 'v'),
    ('peregrine.track_estimation_configuration()', '2d57bdb684ae238b659ccc3b2fb81d61', 'trigger', 'v')
  ) AS checks(signature, body_hash, return_type, volatility) LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_proc p JOIN pg_language l ON l.oid = p.prolang
      WHERE p.oid = to_regprocedure(expected.signature)
        AND md5(replace(p.prosrc, E'\r\n', E'\n')) = expected.body_hash
        AND p.prorettype = to_regtype(expected.return_type)
        AND p.provolatile::text = expected.volatility
        AND l.lanname = 'plpgsql' AND NOT p.prosecdef
    ) THEN
      RAISE EXCEPTION 'Missing or mismatched function: %', expected.signature;
    END IF;
  END LOOP;

  FOR expected IN SELECT * FROM (VALUES
    ('workspace_members', 'estimation_job_role'),
    ('team_members', 'estimation_default_capacity'),
    ('sprint_capacities', 'estimation_sprint_capacity')
  ) AS checks(table_name, trigger_name) LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_trigger t
      WHERE t.tgrelid = to_regclass('peregrine.' || expected.table_name)
        AND t.tgname = expected.trigger_name AND NOT t.tgisinternal
        AND t.tgenabled IN ('O', 'A') AND t.tgtype = 29
        AND t.tgfoid = to_regprocedure('peregrine.track_estimation_configuration()')
        AND t.tgqual IS NULL AND t.tgnargs = 0
    ) THEN
      RAISE EXCEPTION 'Missing or mismatched trigger: %', expected.trigger_name;
    END IF;
  END LOOP;

  -- Detect a skipped/failed estimation-baseline step on existing tasks.
  IF EXISTS (
    SELECT 1 FROM peregrine.issues i
    LEFT JOIN LATERAL (
      SELECT e.data FROM peregrine.reporting_events e
      WHERE e.entity_type = 'task' AND e.entity_id = i.id
      ORDER BY e.occurred_at DESC, e.id DESC LIMIT 1
    ) latest ON true
    WHERE latest.data IS NULL
       OR NOT (latest.data ?& ARRAY['storyPoints', 'storyPointAllocations', 'completionStoryPoints', 'completionPointAllocations'])
  ) THEN
    RAISE EXCEPTION 'Task estimation history is incomplete. Inspect the estimation_baseline step before recording 0016.';
  END IF;

  INSERT INTO drizzle.__drizzle_migrations(hash, created_at)
    VALUES (migration_hash, migration_time);
  RAISE NOTICE 'Verified migration 0016 and recorded it in Drizzle. Redeploy Render.';
END
$reconcile$;

SELECT id, hash, created_at
FROM drizzle.__drizzle_migrations
WHERE created_at = 1793274035277;
