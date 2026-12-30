CREATE TABLE "peregrine"."feature_interests" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"feature" text NOT NULL,
	"workspace_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "peregrine"."feature_interests" ADD CONSTRAINT "feature_interests_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "peregrine"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."feature_interests" ADD CONSTRAINT "feature_interests_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "peregrine"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "feature_interests_once_idx" ON "peregrine"."feature_interests" USING btree ("feature","workspace_id","user_id");--> statement-breakpoint
CREATE INDEX "feature_interests_workspace_id_idx" ON "peregrine"."feature_interests" USING btree ("workspace_id");--> statement-breakpoint
CREATE INDEX "feature_interests_user_id_idx" ON "peregrine"."feature_interests" USING btree ("user_id");