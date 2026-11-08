ALTER TABLE "peregrine"."orders" ADD COLUMN "kind" text DEFAULT 'period' NOT NULL;--> statement-breakpoint
CREATE INDEX "orders_workspace_paid_idx" ON "peregrine"."orders" USING btree ("workspace_id","paid_at");--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD CONSTRAINT "orders_kind_valid" CHECK ("peregrine"."orders"."kind" IN ('period','upgrade'));