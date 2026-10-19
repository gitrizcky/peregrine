ALTER TABLE "peregrine"."comments" DROP CONSTRAINT "comments_issue_id_issues_id_fk";
--> statement-breakpoint
ALTER TABLE "peregrine"."cycle_issues" DROP CONSTRAINT "cycle_issues_cycle_id_cycles_id_fk";
--> statement-breakpoint
ALTER TABLE "peregrine"."cycle_issues" DROP CONSTRAINT "cycle_issues_issue_id_issues_id_fk";
--> statement-breakpoint
ALTER TABLE "peregrine"."cycles" DROP CONSTRAINT "cycles_team_id_teams_id_fk";
--> statement-breakpoint
ALTER TABLE "peregrine"."display_preferences" DROP CONSTRAINT "display_preferences_team_id_teams_id_fk";
--> statement-breakpoint
ALTER TABLE "peregrine"."issue_relations" DROP CONSTRAINT "issue_relations_issue_id_issues_id_fk";
--> statement-breakpoint
ALTER TABLE "peregrine"."issue_relations" DROP CONSTRAINT "issue_relations_related_issue_id_issues_id_fk";
--> statement-breakpoint
ALTER TABLE "peregrine"."issues" DROP CONSTRAINT "issues_team_id_teams_id_fk";
--> statement-breakpoint
ALTER TABLE "peregrine"."labels" DROP CONSTRAINT "labels_team_id_teams_id_fk";
--> statement-breakpoint
ALTER TABLE "peregrine"."projects" DROP CONSTRAINT "projects_team_id_teams_id_fk";
--> statement-breakpoint
ALTER TABLE "peregrine"."saved_filters" DROP CONSTRAINT "saved_filters_team_id_teams_id_fk";
--> statement-breakpoint
ALTER TABLE "peregrine"."statuses" DROP CONSTRAINT "statuses_team_id_teams_id_fk";
--> statement-breakpoint
ALTER TABLE "peregrine"."team_members" DROP CONSTRAINT "team_members_team_id_teams_id_fk";
--> statement-breakpoint
ALTER TABLE "peregrine"."comments" ADD CONSTRAINT "comments_issue_id_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "peregrine"."issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."cycle_issues" ADD CONSTRAINT "cycle_issues_cycle_id_cycles_id_fk" FOREIGN KEY ("cycle_id") REFERENCES "peregrine"."cycles"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."cycle_issues" ADD CONSTRAINT "cycle_issues_issue_id_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "peregrine"."issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."cycles" ADD CONSTRAINT "cycles_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "peregrine"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."display_preferences" ADD CONSTRAINT "display_preferences_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "peregrine"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."issue_relations" ADD CONSTRAINT "issue_relations_issue_id_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "peregrine"."issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."issue_relations" ADD CONSTRAINT "issue_relations_related_issue_id_issues_id_fk" FOREIGN KEY ("related_issue_id") REFERENCES "peregrine"."issues"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."issues" ADD CONSTRAINT "issues_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "peregrine"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."labels" ADD CONSTRAINT "labels_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "peregrine"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."projects" ADD CONSTRAINT "projects_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "peregrine"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."saved_filters" ADD CONSTRAINT "saved_filters_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "peregrine"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."statuses" ADD CONSTRAINT "statuses_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "peregrine"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peregrine"."team_members" ADD CONSTRAINT "team_members_team_id_teams_id_fk" FOREIGN KEY ("team_id") REFERENCES "peregrine"."teams"("id") ON DELETE cascade ON UPDATE no action;