CREATE TABLE "peregrine"."email_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "email_verifications_token_hash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
ALTER TABLE "peregrine"."users" ADD COLUMN "email_verified_at" timestamp with time zone;
--> statement-breakpoint
-- Grandfather accounts that existed before verification was required.
UPDATE "peregrine"."users" SET "email_verified_at" = now();
--> statement-breakpoint
ALTER TABLE "peregrine"."email_verifications" ADD CONSTRAINT "email_verifications_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "peregrine"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "email_verifications_user_id_idx" ON "peregrine"."email_verifications" USING btree ("user_id");
