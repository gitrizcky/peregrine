CREATE TABLE "peregrine"."billing_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "peregrine"."orders" DROP CONSTRAINT "orders_workspace_id_workspaces_id_fk";
--> statement-breakpoint
DROP INDEX "peregrine"."orders_workspace_paid_idx";--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ALTER COLUMN "workspace_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD COLUMN "billing_account_id" uuid;--> statement-breakpoint
ALTER TABLE "peregrine"."workspaces" ADD COLUMN "billing_account_id" uuid;--> statement-breakpoint
ALTER TABLE "peregrine"."workspaces" ADD COLUMN "billing_rank" integer;--> statement-breakpoint
-- Backfill: one billing account per workspace creator. A creator's workspaces share it, except that a second (or
-- later) workspace with paid orders gets its own account: its paid time was bought separately and must not merge.
-- Free extra workspaces join the creator's main account and become read-only if over its quota (decided 2026-11-09).
DO $$
DECLARE creator uuid; item record; main uuid; extra uuid; paid_seen boolean;
BEGIN
  FOR creator IN SELECT DISTINCT created_by FROM peregrine.workspaces LOOP
    INSERT INTO peregrine.billing_accounts(owner_id, created_at)
      VALUES (creator, (SELECT min(created_at) FROM peregrine.workspaces WHERE created_by = creator))
      RETURNING id INTO main;
    paid_seen := false;
    FOR item IN
      SELECT w.id, w.created_at, EXISTS (SELECT 1 FROM peregrine.orders o WHERE o.workspace_id = w.id AND o.status = 'paid') AS paid
      FROM peregrine.workspaces w WHERE w.created_by = creator ORDER BY w.created_at, w.id
    LOOP
      IF item.paid AND paid_seen THEN
        INSERT INTO peregrine.billing_accounts(owner_id, created_at) VALUES (creator, item.created_at) RETURNING id INTO extra;
        UPDATE peregrine.workspaces SET billing_account_id = extra WHERE id = item.id;
      ELSE
        UPDATE peregrine.workspaces SET billing_account_id = main WHERE id = item.id;
        paid_seen := paid_seen OR item.paid;
      END IF;
    END LOOP;
  END LOOP;
  UPDATE peregrine.orders o SET billing_account_id = w.billing_account_id FROM peregrine.workspaces w WHERE w.id = o.workspace_id;
END $$;--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ALTER COLUMN "billing_account_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "peregrine"."workspaces" ALTER COLUMN "billing_account_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "peregrine"."billing_accounts" ADD CONSTRAINT "billing_accounts_owner_id_users_id_fk" FOREIGN KEY ("owner_id") REFERENCES "peregrine"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "billing_accounts_owner_idx" ON "peregrine"."billing_accounts" USING btree ("owner_id");--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD CONSTRAINT "orders_billing_account_id_billing_accounts_id_fk" FOREIGN KEY ("billing_account_id") REFERENCES "peregrine"."billing_accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD CONSTRAINT "orders_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "peregrine"."workspaces"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."workspaces" ADD CONSTRAINT "workspaces_billing_account_id_billing_accounts_id_fk" FOREIGN KEY ("billing_account_id") REFERENCES "peregrine"."billing_accounts"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_account_paid_idx" ON "peregrine"."orders" USING btree ("billing_account_id","paid_at");--> statement-breakpoint
CREATE INDEX "workspaces_billing_account_idx" ON "peregrine"."workspaces" USING btree ("billing_account_id");