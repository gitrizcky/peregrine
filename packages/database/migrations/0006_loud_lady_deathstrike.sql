CREATE INDEX "attachments_issue_id_idx" ON "peregrine"."attachments" USING btree ("issue_id");--> statement-breakpoint
CREATE INDEX "comments_issue_id_idx" ON "peregrine"."comments" USING btree ("issue_id");--> statement-breakpoint
CREATE INDEX "cycles_team_id_idx" ON "peregrine"."cycles" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "issue_relations_issue_id_idx" ON "peregrine"."issue_relations" USING btree ("issue_id");--> statement-breakpoint
CREATE INDEX "issue_relations_related_issue_id_idx" ON "peregrine"."issue_relations" USING btree ("related_issue_id");--> statement-breakpoint
CREATE INDEX "labels_team_id_idx" ON "peregrine"."labels" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "projects_team_id_idx" ON "peregrine"."projects" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "sessions_user_id_idx" ON "peregrine"."sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "statuses_team_id_idx" ON "peregrine"."statuses" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "team_members_team_id_idx" ON "peregrine"."team_members" USING btree ("team_id");