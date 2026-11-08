ALTER TABLE "peregrine"."users" DROP CONSTRAINT "users_email_unique";--> statement-breakpoint
ALTER TABLE "peregrine"."team_invitations" ADD COLUMN "email_hash" text;--> statement-breakpoint
ALTER TABLE "peregrine"."users" ADD COLUMN "email_hash" text;--> statement-breakpoint
CREATE INDEX "team_invitations_email_hash_idx" ON "peregrine"."team_invitations" USING btree ("email_hash");--> statement-breakpoint
ALTER TABLE "peregrine"."users" ADD CONSTRAINT "users_email_hash_unique" UNIQUE("email_hash");