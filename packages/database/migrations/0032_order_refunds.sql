ALTER TYPE "peregrine"."order_status" ADD VALUE 'refunded';--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD COLUMN "refunded_at" timestamp with time zone;