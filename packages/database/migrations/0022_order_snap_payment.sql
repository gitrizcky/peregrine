ALTER TABLE "peregrine"."orders" ADD COLUMN "gateway_order_id" text;--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD COLUMN "payment_attempts" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD COLUMN "snap_token" text;--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD COLUMN "snap_token_expires_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD CONSTRAINT "orders_gateway_order_id_unique" UNIQUE("gateway_order_id");