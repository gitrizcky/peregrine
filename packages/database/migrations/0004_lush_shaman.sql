CREATE TYPE "peregrine"."attachment_type" AS ENUM('file', 'onedrive');--> statement-breakpoint
CREATE TABLE "peregrine"."attachments" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"issue_id" uuid NOT NULL,
	"type" "peregrine"."attachment_type" DEFAULT 'file' NOT NULL,
	"name" text NOT NULL,
	"url" text NOT NULL,
	"size" integer,
	"mime_type" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "peregrine"."attachments" ADD CONSTRAINT "attachments_issue_id_issues_id_fk" FOREIGN KEY ("issue_id") REFERENCES "peregrine"."issues"("id") ON DELETE cascade ON UPDATE no action;