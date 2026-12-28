CREATE TABLE "peregrine"."duplicate_payments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"gateway_order_id" text NOT NULL,
	"transaction_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"resolved_at" timestamp with time zone,
	CONSTRAINT "duplicate_payments_transaction_id_unique" UNIQUE("transaction_id")
);
--> statement-breakpoint
CREATE TABLE "peregrine"."founder_actions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"actor_id" uuid,
	"action" text NOT NULL,
	"target" text NOT NULL,
	"detail" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "peregrine"."duplicate_payments" ADD CONSTRAINT "duplicate_payments_order_id_orders_id_fk" FOREIGN KEY ("order_id") REFERENCES "peregrine"."orders"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."founder_actions" ADD CONSTRAINT "founder_actions_actor_id_users_id_fk" FOREIGN KEY ("actor_id") REFERENCES "peregrine"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "duplicate_payments_order_id_idx" ON "peregrine"."duplicate_payments" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "founder_actions_created_at_idx" ON "peregrine"."founder_actions" USING btree ("created_at");