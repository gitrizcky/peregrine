-- Rebuilds issues.search_vector (a STORED generated column). That rewrites the table under an ACCESS EXCLUSIVE lock and
-- builds the GIN index without CONCURRENTLY, so task reads and writes wait until it finishes. Run it in a quiet window
-- (see docs/DEPLOYMENT.md, section 6.1). The app works with either the old or the new index.
ALTER TABLE "peregrine"."issues" drop column "search_vector";--> statement-breakpoint
ALTER TABLE "peregrine"."issues" ADD COLUMN "search_vector" "tsvector" GENERATED ALWAYS AS (setweight(to_tsvector('simple', coalesce("identifier", '')), 'A') || setweight(to_tsvector('english', coalesce("title", '')), 'A') || setweight(to_tsvector('english', regexp_replace(regexp_replace(coalesce("description", ''), '</?(p|br|h[1-3]|strong|em|s|u|code|pre|blockquote|ul|ol|li|hr|a|table|thead|tbody|colgroup|col|tr|th|td|label|input|span|div)([[:space:]/][^>]*)?>', ' ', 'gi'), '&[a-z#0-9]+;', ' ', 'gi')), 'B')) STORED;--> statement-breakpoint
CREATE INDEX "issues_search_vector_idx" ON "peregrine"."issues" USING gin ("search_vector");
