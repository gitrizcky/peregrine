# KanbanKita SEO operations

## Launch and accounts

Current owner preference: keep analytics disabled until GA4 and Search Console have been set up. Leave `NEXT_PUBLIC_GA_MEASUREMENT_ID` and `GOOGLE_SITE_VERIFICATION` unset or blank in Render for now. Without a measurement ID, the application loads no Google Analytics script and displays no analytics consent controls. The public pages, sitemap, and indexing metadata work without either service. The steps below are for later setup; Search Console can be enabled independently while analytics remains disabled.

Deploy the web changes through the existing Render build. Public pages are Indonesian; existing app URLs retain English layouts. No database migration is needed. Guides are compiled from `apps/web/content/guides/*.md`; each file has JSON frontmatter between `---` delimiters and a Markdown body. Supported body syntax: paragraphs, `##` headings, lists, links, and local screenshot images. Raw HTML is escaped. Update `updated` only after a substantive editorial change. Canonical URLs are derived from filenames and the fixed production origin.

1. Review the six initial guides and CSV examples, product screenshots, pricing/access language, and owner-approved contact details. Examples are fictional. The author label “Tim KanbanKita” identifies the site's editorial content, not a customer endorsement. The content is an initial editorial draft ready for owner review, not an externally validated performance claim.
2. Sign into Google Search Console with the owner account and add the URL-prefix property `https://kanbankita.my.id/`. Choose HTML-tag verification. Set `GOOGLE_SITE_VERIFICATION` in Render to only the tag's content value, rebuild/deploy, then click Verify. Alternatively verify ownership by DNS using the exact record Google supplies. Do not guess verification values.
3. Submit `https://kanbankita.my.id/sitemap.xml`. Inspect the homepage and two guide URLs. Request indexing once after confirming rendered content and canonical URLs. Check Pages for exclusions and Performance for country Indonesia; record brand vs non-brand results separately.
4. Create a GA4 web stream for `https://kanbankita.my.id`. Disable Enhanced Measurement, especially automatic page views/history changes, form interactions, site search, downloads and outbound clicks. The app explicitly emits only sanitized public page views and selected milestones. Set `NEXT_PUBLIC_GA_MEASUREMENT_ID=G-...` in Render and rebuild (this is a build-time variable). Leave unset until the stream privacy settings are ready. Ads features and Google signals are disabled in code. Configure GA data retention to 2 months initially and review the data processing settings in the owner account.
5. Verify consent rejection produces no Google requests. On acceptance, confirm public page views and `sign_up_completed`, `first_task_created`, and `workspace_active` events. Mark signup and first task as key events. Never enable automatic user ID, email, private page paths, or task content collection.
6. Test real signup, login, invite acceptance, and task creation after deployment. Search Console submission and Google indexing are separate; sitemap success is not a ranking guarantee.

## Rebrand and domain move: Moovit → KanbanKita (November 2026)

The product was renamed KanbanKita and moved from `https://moovit.work` to `https://kanbankita.my.id`. Reason: "Moovit" is the name of a large public-transit app, so brand searches for "moovit" are dominated by it, and the name carries trademark risk. A search for the new name found no competing product (US-only search; trademark, domain, and social-handle checks are the owner's). Paths did not change. `next.config.ts` redirects `pmflow.rizcky.com`, `moovit.work`, `www.moovit.work`, and `www.kanbankita.my.id` permanently (308) to the same path and query on `https://kanbankita.my.id` in ONE hop; never chain old host → old host → new host. Canonicals, Open Graph, JSON-LD, `robots.txt`, the sitemap, and `llms.txt` use the fixed `origin` in `apps/web/src/lib/marketing/site.tsx`. The home-page JSON-LD lists "Moovit" and "PMFlow" as `alternateName`, and `/tentang` states both former names.

Do these in order; the app must not deploy before steps 1-3 are done:

1. Attach `kanbankita.my.id` and `www.kanbankita.my.id` to the Render service and wait for certificates. Keep `moovit.work`, `www.moovit.work`, and `pmflow.rizcky.com` attached, and keep `moovit.work` registered and renewed for at least 12 months (ideally indefinitely): invitation, verification, and reset links already emailed point there. The Render service keeps the name `pmflow-web` on purpose; renaming a blueprint service creates a new one.
2. In Resend, add `kanbankita.my.id` as a sending domain and publish its SPF, DKIM, and DMARC DNS records. Keep `moovit.work` verified until the deploy is done.
3. In Render, set `APP_URL`, `BETTER_AUTH_URL`, and `NEXT_PUBLIC_APP_URL` to `https://kanbankita.my.id`, and `EMAIL_FROM` to `KanbanKita <invites@kanbankita.my.id>`. `render.yaml` already carries the two literal values.
4. Deploy. Then confirm `https://moovit.work/panduan/apa-itu-scrum?ref=x` answers 308 straight to `https://kanbankita.my.id/panduan/apa-itu-scrum?ref=x`, and send yourself a real invitation and password-reset email.
5. Search Console: add `https://kanbankita.my.id/` (or a Domain property) and submit `https://kanbankita.my.id/sitemap.xml`. Inspect the homepage and two guides. If `moovit.work` was verified as a property, use Settings → Change of address from it to the new property; if it never was, the tool is unavailable, and the redirects and sitemap do the work. If the `pmflow.rizcky.com` change of address was already filed to `moovit.work`, file it again to the new property.
6. If GA4 is configured, edit the web stream URL to `https://kanbankita.my.id`. Storage keys and cookies were renamed with the brand (`kanbankita-analytics-consent`, `kanbankita_analytics`, `kanbankita_signup`, `kanbankita_workspace`); visitors see the consent prompt again and signed-in users sign in once more, because browser storage and cookies are per domain.
7. Update the name and URL wherever they are published off-site: social profiles, community posts, directory listings, email signatures, and partner links. Reserve the social handles for the new name.
8. Expect a temporary dip in impressions. Track brand queries for "kanbankita", "kanban kita", "moovit", and "pmflow" separately for 90 days. The product screenshots show a demo workspace without the brand and were not re-captured.

## History: pmflow.rizcky.com → moovit.work (October 2026, superseded)

Superseded by the KanbanKita move above. Kept as the record of why the old hosts must stay attached.

PMFlow was renamed Moovit and moved from `https://pmflow.rizcky.com` to `https://moovit.work`. Paths did not change. `next.config.ts` answers every request on `pmflow.rizcky.com` (and `www.moovit.work`) with a permanent 308 redirect to the same path and query on `https://moovit.work`; Google treats 308 like 301. Canonicals, Open Graph URLs, JSON-LD, `robots.txt`, and the sitemap all use the fixed `origin` in `apps/web/src/lib/marketing/site.tsx`. The homepage JSON-LD lists “PMFlow” as an `alternateName` and `/tentang` states the former name, so brand searches for either name resolve to the same site.

1. Attach `moovit.work` and `www.moovit.work` to the Render service, wait for certificates, then deploy (order matters; see `docs/DEPLOYMENT.md` §7). Keep `pmflow.rizcky.com` attached to the service and its DNS record in place for at least 12 months, ideally indefinitely.
2. In Search Console, add a Domain property for `moovit.work` (DNS TXT verification) or a URL-prefix property for `https://moovit.work/`. If you use HTML-tag verification, the same `GOOGLE_SITE_VERIFICATION` mechanism works; a new value is needed for the new property.
3. Submit `https://moovit.work/sitemap.xml`. Inspect the homepage and two guides on the new property.
4. On the old `https://pmflow.rizcky.com/` property, open Settings → Change of address and choose the `moovit.work` property. The tool validates the redirects on a sample of pages; it requires both properties to be verified by the same owner. Leave the old sitemap submitted for a few weeks so Google recrawls the redirecting URLs.
5. If GA4 is configured, edit the web stream URL to `https://moovit.work`. The consent key and cookies were renamed with the domain (`moovit-analytics-consent`, `moovit_analytics`, `moovit_signup`); visitors are asked for consent again on the new domain, which they would be anyway because browser storage is per domain.
6. Update the domain wherever it is published off-site: social profiles, community posts, directory listings, email signatures, and partner links. Ask for link edits where a relationship exists; the redirect covers the rest.
7. Expect a temporary dip in impressions while Google consolidates signals. Track both properties in Search Console for 90 days and record brand queries for “moovit” and “pmflow” separately.

## Measurement boundaries

Consent is stored on the browser and a preference cookie. A seven-day HTTP-only signup marker is created only if consent was already granted at signup. Milestones count consenting registrations in that browser and the first observed persisted task in the first seven days. A failed optimistic task does not qualify. Dedupe is browser-local, so cleared storage, cross-device use, deleted tasks, and blocked scripts limit exactness. No user identifiers are sent to GA. `workspace_active` is emitted once per local user per UTC day for retention analysis; GA uses its own consented browser identifier. No retroactive signup attribution is attempted for people who opt in after registration. Do not label GA numbers as a complete account census.

Public page URLs omit all query strings; referrers retain only their origin. Private views and milestones use `/app` as an analytics label, not an actual public route. There are no automatic private page-view events. Use GA's first-user organic acquisition segment for activation and return-use cohorts; confirm attribution with a real organic visit before relying on it. Consent gaps and stripped campaign parameters mean GA and Search Console will differ.

## Editorial and keyword baseline — 22 October 2026

Initial Indonesian SERP reconnaissance found localized Asana sprint/backlog template pages, Zoho Sprints, and Indonesian small-team sprint-planning content. This supports intent relevance but does NOT establish keyword volumes or low competition. No paid tool or Keyword Planner account was accessed. Before prioritizing the next six articles, collect Indonesian Keyword Planner estimates if available and actual Search Console queries. Record query, country, date, intent, top result types, relevant landing page, impressions, clicks, and activation. Avoid claiming numerical demand without this data.

Primary intent mapping:
- `/`: aplikasi manajemen proyek untuk tim kecil
- `/fitur`: KanbanKita features (brand/product detail)
- `/panduan/memulai-tim-software`: aplikasi manajemen proyek untuk tim developer
- `/panduan/sprint-planning-tim-kecil`: cara sprint planning tim kecil
- `/panduan/kanban-tim-software`: kanban untuk tim software
- `/panduan/template-sprint-planning`: template sprint planning
- `/panduan/template-backlog-produk`: template backlog produk
- `/panduan/menulis-tugas-yang-jelas`: cara menulis tugas developer
- `/template`: branded resource index; do not duplicate the detailed guide copy.

The six seed resources launch together so navigation and internal links are useful immediately. For the next twelve weeks, alternate one substantive update or new resource every two weeks. Prefer original workflow examples and user questions over arbitrary word counts. Check feature accuracy against the running product. Keep CSV downloads public and do not describe them as automatic application imports.

Sources consulted:
- https://developers.google.com/search/docs/fundamentals/seo-starter-guide
- https://developers.google.com/search/docs/crawling-indexing/block-indexing
- https://developers.google.com/search/docs/appearance/site-names
- https://developers.google.com/analytics/devguides/collection/ga4/reference/config
- https://asana.com/id/templates/sprint-planning
- https://asana.com/id/templates/product-backlog

## Founder weekly cadence

Reserve three hours for writing and screenshots, one hour for user interviews/outreach, and one hour for measurement. The site moved to `kanbankita.my.id` in November 2026; see “Rebrand and domain move” above.

At day 30 record indexed public pages, Indonesian non-brand impressions/clicks, organic registrations, activation, and measurement gaps. Set numeric growth targets from that baseline. At day 90 review the six resources and their signup/activation contribution. At day 180 expand converting topics and revise or consolidate weak overlapping content; preserve redirects if a URL changes.

## Customer research and partnerships (owner execution required)

Recruit three small Indonesian software teams through existing relationships or opt-in communities. Use a 30-minute session: observe signup, create one real non-sensitive task, plan a sprint, and invite a teammate. Record where assistance was needed, completion time, questions, and follow-up decisions. Do not fabricate findings.

Outreach draft (not sent): “Halo, saya Rizcky, pengelola KanbanKita. Saya ingin memahami cara tim software kecil mengelola tugas dan sprint. Apakah tim Anda bersedia mencoba alur onboarding selama 30 menit dan berbagi masukan? Tidak ada kewajiban memberi testimoni.”

Prepare two case studies only after obtaining publication permission: team context, observed baseline, workflow changes, measured outcomes with time window, limitations, approved quote, and approval date. Reconfirm names/screenshots before publishing. Do not publish empty case-study pages.

For developer educators, bootcamps and communities, offer a useful template or live demonstration and follow each community's promotion rules. Track contact, relevance, permission, response, and resulting editorial mention. No bulk email, purchased links, or automated community posting. Improve onboarding based on recorded observations, not assumed friction.

## Sprint terminology

The product uses Sprint/Sprints in navigation, forms, reports, public guides, and new default names. Existing `/cycles` URLs, API keys, database names, and user-supplied planning names remain compatible. This is a terminology change and requires no data migration.

## Retiring or renaming a public URL

Unknown single-segment paths such as `/halaman-lama` are treated as workspace slugs, because slugs are dynamic and the proxy has no database access. A signed-out visitor (or crawler) is sent to `/login` with a 307, so a removed public page never returns 404. When a public URL is retired or renamed, add a permanent entry to `redirects()` in `apps/web/next.config.ts` (and remove the path from `publicPages` in `src/lib/marketing/site.tsx`). Paths with a file extension (`/random.php`) and nested unknown paths (`/fitur/xyz`) already return a real 404.

Root-level files (`public/*` and the robots, sitemap, icon, and llms.txt routes) must be listed in `rootFiles` in `src/lib/route-access.ts`; `route-access.test.ts` fails if the list and the files disagree. `/llms.txt` is generated from `content/guides` and needs no manual edits. Each guide's share image is generated at `/panduan/<slug>/opengraph.png` from its title.
