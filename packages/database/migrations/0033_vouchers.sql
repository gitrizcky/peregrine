CREATE TABLE "peregrine"."vouchers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" text NOT NULL,
	"note" text,
	"percent_off" integer,
	"amount_off" integer,
	"plans" text[],
	"billing_periods" text[],
	"max_uses" integer,
	"starts_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "vouchers_code_unique" UNIQUE("code"),
	CONSTRAINT "vouchers_code_format" CHECK ("peregrine"."vouchers"."code" ~ '^[A-Z0-9-]{3,32}$'),
	CONSTRAINT "vouchers_one_discount" CHECK (num_nonnulls("peregrine"."vouchers"."percent_off", "peregrine"."vouchers"."amount_off") = 1),
	CONSTRAINT "vouchers_percent_range" CHECK ("peregrine"."vouchers"."percent_off" BETWEEN 1 AND 99),
	CONSTRAINT "vouchers_amount_positive" CHECK ("peregrine"."vouchers"."amount_off" > 0),
	CONSTRAINT "vouchers_max_uses_positive" CHECK ("peregrine"."vouchers"."max_uses" > 0),
	CONSTRAINT "vouchers_plans_valid" CHECK ("peregrine"."vouchers"."plans" <@ ARRAY['tim','tumbuh','skala','50-plus'] AND cardinality("peregrine"."vouchers"."plans") > 0),
	CONSTRAINT "vouchers_billing_periods_valid" CHECK ("peregrine"."vouchers"."billing_periods" <@ ARRAY['bulanan','tahunan'] AND cardinality("peregrine"."vouchers"."billing_periods") > 0)
);
--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD COLUMN "voucher_id" uuid;--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD COLUMN "discount_amount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD CONSTRAINT "orders_voucher_id_vouchers_id_fk" FOREIGN KEY ("voucher_id") REFERENCES "peregrine"."vouchers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "orders_voucher_id_idx" ON "peregrine"."orders" USING btree ("voucher_id");--> statement-breakpoint
ALTER TABLE "peregrine"."orders" ADD CONSTRAINT "orders_discount_valid" CHECK ("peregrine"."orders"."discount_amount" >= 0 AND ("peregrine"."orders"."voucher_id" IS NOT NULL OR "peregrine"."orders"."discount_amount" = 0));