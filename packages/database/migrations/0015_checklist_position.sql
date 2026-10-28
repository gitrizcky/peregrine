ALTER TABLE "peregrine"."checklist_items" ADD COLUMN "position" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
-- Restore template order for seeded checklists; other items keep their current relative order after them.
UPDATE "peregrine"."checklist_items" AS c
SET "position" = ordered.rn - 1
FROM (
  SELECT ci.id,
    row_number() OVER (
      PARTITION BY ci.issue_id
      ORDER BY (
        SELECT e.ord FROM "peregrine"."issues" i
        JOIN "peregrine"."teams" t ON t.id = i.team_id
        CROSS JOIN LATERAL jsonb_array_elements_text(t.task_checklist_template) WITH ORDINALITY AS e(txt, ord)
        WHERE i.id = ci.issue_id AND e.txt = ci.text
        LIMIT 1
      ) NULLS LAST, ci.ctid
    ) AS rn
  FROM "peregrine"."checklist_items" ci
) AS ordered
WHERE ordered.id = c.id;
