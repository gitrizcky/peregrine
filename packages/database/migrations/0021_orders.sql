CREATE TYPE "peregrine"."order_status" AS ENUM('pending', 'paid', 'cancelled', 'expired');--> statement-breakpoint
CREATE TABLE "peregrine"."orders" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_number" text NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"plan" text NOT NULL,
	"billing_period" text NOT NULL,
	"member_limit" integer NOT NULL,
	"amount" integer NOT NULL,
	"currency" text DEFAULT 'IDR' NOT NULL,
	"status" "peregrine"."order_status" DEFAULT 'pending' NOT NULL,
	"payment_provider" text DEFAULT 'manual' NOT NULL,
	"payment_reference" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"paid_at" timestamp with time zone,
	CONSTRAINT "orders_order_number_unique" UNIQUE("order_number"),
	CONSTRAINT "orders_amount_positive" CHECK ("peregrine"."orders"."amount" > 0),
	CONSTRAINT "orders_currency_idr" CHECK ("peregrine"."orders"."currency" = 'IDR'),
	CONSTRAINT "orders_billing_period_valid" CHECK ("peregrine"."orders"."billing_period" IN ('bulanan','tahunan'))
);
--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD CONSTRAINT "orders_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "peregrine"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD CONSTRAINT "orders_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "peregrine"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_workspace_id_idx" ON "peregrine"."orders" USING btree ("workspace_id");