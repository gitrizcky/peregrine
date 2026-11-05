# Moovit (moovit.work): Technical SEO Audit and Action Plan

> **Note (November 2026):** this audit was written against `moovit.work`. The product was renamed KanbanKita and moved to `kanbankita.my.id` afterwards; see `docs/seo/OPERATIONS.md` (“Rebrand and domain move”). Brand and domain names below are kept as audited.

**Audit date:** 5 November 2026
**Scope:** `apps/web` (Next.js 16.4 App Router, standalone output on Render), plus live production checks against `https://moovit.work`
**Status:** Plan only. No code has been changed.

---

## 0. What was analyzed

### Source files

| Area | Files |
|---|---|
| Routing and config | `apps/web/next.config.ts`, `apps/web/src/proxy.ts`, `apps/web/src/lib/route-access.ts`, `render.yaml`, `scripts/build-deployment.mjs` |
| Crawl infrastructure | `apps/web/src/app/robots.ts`, `apps/web/src/app/sitemap.ts`, `apps/web/public/llms.txt` |
| Root documents and layouts | `apps/web/src/components/site-document.tsx`, `apps/web/src/app/(marketing)/layout.tsx`, `apps/web/src/app/(auth)/layout.tsx`, `apps/web/src/app/(workspace)/layout.tsx`, `apps/web/src/app/(workspace)/loading.tsx`, `apps/web/src/app/(workspace)/[workspace]/layout.tsx` |
| Metadata and JSON-LD helpers | `apps/web/src/lib/marketing/site.tsx`, `apps/web/src/lib/marketing/guides.ts` |
| Public (indexable) pages | `apps/web/src/app/(marketing)/page.tsx`, `fitur/`, `harga/`, `panduan/`, `panduan/[slug]/`, `template/`, `tentang/`, `privasi/`, `ketentuan/` |
| Marketing components | `apps/web/src/components/marketing/{device-frames,markdown,product-explorer,analytics-consent}.tsx`, `marketing.css` |
| Content | `apps/web/content/guides/*.md` (14 guides) |
| Static assets | `apps/web/public/**` (screenshots, icons, social preview, CSV downloads), `apps/web/src/app/icon.svg` |
| Existing SEO docs | `docs/seo/OPERATIONS.md` |
| Framework docs (version-specific) | `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/not-found.md`, `.../02-components/image.md` |

### Live production checks (read-only `curl`)

- Status codes and redirects for all 9 public URLs, `robots.txt`, `sitemap.xml`, auth pages, legacy URLs (`/pricing`, `pmflow.rizcky.com`, `www.`, `http://`), trailing slashes, unknown URLs, and file-like URLs.
- Rendered `<head>`: title and description length, canonical, Open Graph, Twitter, robots, JSON-LD.
- Rendered `<body>`: heading order, `<img>` alt, lazy loading, semantic landmarks.
- Cache headers (`x-nextjs-prerender`), compression, and `/_next/image` output format.

---

## 1. Executive summary

The site already has a strong SEO foundation. Most items on the standard checklist pass:

- **Static rendering:** every public page is statically prerendered (`x-nextjs-prerender: 1`, `x-nextjs-cache: HIT`).
- **Canonicals and metadata:** every public page has a canonical, OG and Twitter tags, and a unique title and description, all through `pageMetadata()`.
- **Crawl files:** `robots.txt` and `sitemap.xml` are generated and correct.
- **Redirects:** the domain migration redirects are correct (`pmflow.rizcky.com` returns 308, `www` and `http` return 301, `/pricing` returns 308, renamed guides return 308).
- **Indexing control:** app and auth pages are `noindex`. Signed-out workspace URLs get a real 307 from the proxy.
- **Markup:** every page has exactly one `<h1>`, with no skipped heading levels. Every `<img>` has an `alt`, and landmarks are semantic (`header`, `nav`, `main`, `article`, `footer`, skip link).
- **Scripts and images:** no render-blocking third-party scripts (GA loads `async` and only after consent). `next/image` serves WebP. Fonts are self-hosted through `next/font`.

What's left is a set of specific gaps:

1. **Desktop LCP:** the largest hero image on desktop is `loading="lazy"`.
2. **Structured data:** the Organization has no logo, there is no SoftwareApplication/Offer schema, and Article `publisher` points to an `@id` that is not defined on guide pages.
3. **Guide titles:** 9 of 14 guide titles are over 60 characters in the SERP (worst is 84), and 4 descriptions are over 155–160 characters.
4. **404 handling:** file-like URLs (`/favicon.ico`, `/anything.php`) return **200** with a "Loading workspace…" shell, which is a soft 404. Real 404s get Next's unbranded English default page.

---

## 2. Findings (prioritized)

| # | Impact | Category | Issue | File path | Fix required |
|---|---|---|---|---|---|
| H1 | **High** | Performance / CWV | On desktop (≥1024px), the hero browser-frame screenshot (760px wide) is the largest above-the-fold element, so it is the likely LCP. It renders with `loading="lazy"` and no preload, while only the smaller phone image is preloaded. | `apps/web/src/components/marketing/device-frames.tsx`, `apps/web/src/app/(marketing)/page.tsx:14` | Preload the browser-frame image only at desktop widths (`<link rel="preload" media="(min-width: 1024px)">`), so mobile does not download a hidden image. |
| H2 | **High** | Structured data | The Organization has no `logo` and is emitted only on `/`. Article `publisher: {"@id": "/#organization"}` on the 14 guide pages points to a node that does not exist on those pages, so Google cannot resolve it. There is no `SoftwareApplication` + `Offer` schema for the product or `/harga`. This matters more after the PMFlow→Moovit rename, when entity signals are being consolidated. | `apps/web/src/lib/marketing/site.tsx`, `apps/web/src/app/(marketing)/layout.tsx`, `apps/web/src/app/(marketing)/page.tsx:11`, `apps/web/src/app/(marketing)/harga/page.tsx` | Move `WebSite` + `Organization` (with `logo`) into the marketing layout so they are on every public page. Add `SoftwareApplication` with IDR `offers` to `/` and `/harga`. |
| H3 | **High** | Metadata | 9 of 14 guide `<title>`s are over 60 characters after the template adds " \| Moovit", so Google truncates them: scrum-ceremonies 84, kanban-board-tim-kecil 76, template-product-backlog 75, metode-waterfall 70, kanban-vs-scrum 68, metodologi-project-management 68, apa-itu-scrum 65, sprint-planning-tim-kecil 65, template-sprint-planning 65 (apa-itu-project-management 64, metode-agile 62 are borderline). Descriptions over ~155 characters: scrum-ceremonies 171, template-product-backlog 169, metode-hybrid 165, template-sprint-planning 158. Guides are 14 of the 22 indexable URLs. | `apps/web/src/lib/marketing/guides.ts`, `apps/web/src/app/(marketing)/panduan/[slug]/page.tsx:8-11`, `apps/web/content/guides/*.md` | Add optional `seoTitle` / `seoDescription` frontmatter (the visible H1 stays unchanged). Drop the brand suffix when the result would exceed 60 characters. Add a unit test that enforces the limits. |
| M1 | Medium | HTTP status / crawl | File-like URLs return **200 HTML** ("Loading workspace…", noindex) instead of 404. Examples verified live: `/favicon.ico`, `/random.php`, `/manifest.webmanifest`. Cause: the proxy matcher skips any path with an extension, so the request falls through to `(workspace)/[workspace]`, whose `loading.tsx` starts streaming (status locked at 200) before `requireUser()` redirects. Search Console reports these as soft 404s. | `apps/web/src/proxy.ts`, `apps/web/src/lib/route-access.ts` | Run the proxy on dotted paths too, and return 404 for any file-like path that is not a known root file. Workspace slugs are `[a-z0-9-]` only (`slugify`), so a dot can never be a valid workspace. |
| M2 | Medium | Technical | There is no `/favicon.ico`. Browsers, Bing and many tools request it directly and currently get the 200 HTML soft 404 from M1. | `apps/web/src/app/` | Add `apps/web/src/app/favicon.ico` (or `public/favicon.ico`) generated from `icon.svg`. |
| M3 | Medium | HTTP status / UX | Real 404s (for example `/panduan/tidak-ada`, `/fitur/xyz`) render Next's built-in page: English, unbranded, `<html>` without `lang`, and no links back into the site. The app has three root layouts, so a normal `app/not-found.tsx` cannot apply. | `apps/web/src/app/` (missing `global-not-found.tsx`), `apps/web/next.config.ts` | Enable `experimental.globalNotFound` and add a branded Indonesian `app/global-not-found.tsx` with links to `/`, `/panduan`, `/fitur`, `/harga`. |
| M4 | Medium | Social / CTR | Every page shares one OG image (`/social-preview.png`). Guide shares on WhatsApp, LinkedIn and X all look identical, and Article JSON-LD `image` is the same `board.png` for every guide. | `apps/web/src/lib/marketing/site.tsx`, `apps/web/src/app/(marketing)/panduan/[slug]/` | Add `panduan/[slug]/opengraph-image.tsx` (`ImageResponse`) that renders the guide title, and use its URL in the Article `image`. |
| M5 | Medium | Structured data | The `/harga` FAQ (6 Q&As) has no `FAQPage` markup. Google limits FAQ rich results to authoritative government and health sites, so expect no SERP feature. The markup still helps AI answer engines and Bing. | `apps/web/src/app/(marketing)/harga/page.tsx` | Emit `FAQPage` JSON-LD from the existing `faq` array. |
| L1 | Low | Metadata | Short meta descriptions: `/ketentuan` 81, `/tentang` 89, `/privasi` 99 characters (target 120–155). | `ketentuan/page.tsx`, `tentang/page.tsx`, `privasi/page.tsx` | Expand each to about 140 characters. |
| L2 | Low | Semantic HTML | `/harga` uses five consecutive `<h2>`s for plan names ("Gratis", "Tim", …) at the same level as section headings such as "Semua paket termasuk". The outline is flat and the plan names dilute the h2s. | `apps/web/src/app/(marketing)/harga/page.tsx:40` | Add a visually hidden `<h2>Pilihan paket</h2>` and make the plan names `<h3>`. |
| L3 | Low | Internal linking | Generic anchor text "Baca panduan ↗" appears 6 times on the homepage and 14 times on `/panduan`. Google uses anchor text as a relevance signal. | `apps/web/src/app/(marketing)/page.tsx:16-17`, `panduan/page.tsx` | Make anchors descriptive, for example `Baca panduan sprint planning`. The h3 title links already exist, so the "Baca panduan" links can also be removed or given `aria-hidden` + `tabIndex={-1}`. |
| L4 | Low | Structured data | `BreadcrumbList` exists only on guide pages. `/panduan` and other second-level pages have none. The visible guide breadcrumb has no current-page item. | `panduan/page.tsx`, `panduan/[slug]/page.tsx:15` | Add a BreadcrumbList to `/panduan`. Append `<span aria-current="page">{g.title}</span>` to the visible breadcrumb. |
| L5 | Low | Performance | `next/image` serves WebP only. AVIF is typically 20–30% smaller for screenshots. | `apps/web/next.config.ts` | `images: { formats: ["image/avif", "image/webp"] }` |
| L6 | Low | HTTP status | Unknown single-segment URLs (for example `/halaman-lama`) return 307 → `/login` instead of 404, because any unknown first segment is treated as a workspace slug. This is acceptable by design (slugs are dynamic and the proxy has no DB access), but a removed public page will never return 404. | `apps/web/src/proxy.ts` | No code change. Always add a `redirects()` entry in `next.config.ts` when a public URL is retired. Document this in `docs/seo/OPERATIONS.md`. |
| L7 | Low | Metadata | Auth pages (`/login`, `/register`) all have the title "Moovit" and the English description "Your team's project workspace." They are noindex, but they are linked from every page and the titles show in tabs, bookmarks and share previews. | `apps/web/src/app/(auth)/layout.tsx`, `(auth)/*/page.tsx` | Give each auth page a distinct title ("Masuk", "Buat akun", …). |
| L8 | Low | Hygiene | Unused create-next-app starter assets are publicly served and crawlable: `public/file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg`. | `apps/web/public/` | Delete them (grep confirms nothing references them). |
| L9 | Low | Maintenance | The sitemap `lastModified` dates for static pages, and the entire `public/llms.txt`, are maintained by hand and will drift. | `apps/web/src/lib/marketing/site.tsx:6`, `apps/web/public/llms.txt` | Replace `llms.txt` with an `app/llms.txt/route.ts` that generates it from `getGuides()`. Keep the `publicPages` date convention, or derive dates from git at build time. |
| L10 | Low | Social | No `twitter:site`. | `apps/web/src/lib/marketing/site.tsx` | Add only if a Moovit X/Twitter account exists. |

### Checks that passed (no action needed)

| Area | Result |
|---|---|
| `robots.txt` | Correct. `Allow: /`, `Disallow: /api/`, sitemap URL is absolute. Auth pages are correctly not disallowed, so crawlers can see their `noindex`. |
| `sitemap.xml` | All 8 static pages and 14 guides, absolute HTTPS URLs, `lastmod` present. No noindexed or redirecting URLs listed. |
| Canonicals | One per public page, absolute, on the clean URL. `/?utm_source=x` still canonicalizes to `/`. |
| Redirects | `http`→`https` 301, `www`→apex 301, `pmflow.rizcky.com/*` 308, `/pricing` 308, trailing slash 308, 4 renamed guides 308. |
| Indexing control | `(auth)` and `(workspace)` are `noindex, nofollow`. Signed-out workspace paths return a real 307. |
| Rendering | All public pages are SSG. `ProductExplorer` is a client component, but all four panels' copy and links are server-rendered (`hidden`, not unmounted). |
| Headings | Exactly one `<h1>` on every public page. No skipped levels (h1→h2→h3) on any page or in any guide. |
| Images | 100% of `<img>` have a meaningful Indonesian `alt`. Explicit `width`/`height` (no CLS). Below-the-fold images are lazy. WebP through `/_next/image`. |
| Third-party scripts | None render-blocking. GA is injected `async` only after explicit consent (currently disabled). The only inline head script is the small theme script. |
| Fonts | `next/font` (self-hosted, preloaded, `font-display: swap`). |
| Internal links | Every navigational link is an `<a href>` (`next/link`). The `ProductExplorer` tabs are `<button role="tab">`, which is correct for in-page UI. |
| Language | `<html lang="id">` on marketing pages, `og:locale=id_ID`. Single language, so no hreflang is needed. |
| Compression | gzip enabled. |

---

## 3. High-impact fixes: exact code changes

### H1: Preload the desktop LCP image only on desktop

**Why this approach:** the Next 16 docs (`image.md`, "preload") advise against `preload` when different images are the LCP at different viewports. `loading="eager"` would download the browser frame on mobile too, where it is `display:none` (`marketing.css`: `@media(max-width:1023px){.mk-browser{display:none}}`). React 19's `preload()` has no `media` option (checked in `react-dom`). The precise fix is a media-scoped `<link rel="preload">`, which React 19 hoists into `<head>`. It uses the same `srcSet` that `<Image>` generates, so the lazy `<img>` reuses the preloaded file.

**File: `apps/web/src/components/marketing/device-frames.tsx`** (replace `BrowserFrame`)

```tsx
import Image, { getImageProps } from "next/image";

// ... PhoneFrame unchanged ...

/**
 * App screenshot in a minimal browser window.
 * `preloadMedia` preloads the image only where the frame is visible (it is display:none below 1024px),
 * so it can be the desktop LCP without costing mobile visitors a download.
 */
export function BrowserFrame({ src, alt, width, height, sizes, url, className = "", preloadMedia }: Shot & { url: string; preloadMedia?: string }) {
  const { props } = getImageProps({ src, alt, width, height, sizes });
  return (
    <div className={`mk-browser ${className}`}>
      {preloadMedia && <link rel="preload" as="image" imageSrcSet={props.srcSet} imageSizes={props.sizes} fetchPriority="high" media={preloadMedia} />}
      <div className="mk-browser-bar" aria-hidden>
        <span /><span /><span />
        <span className="mk-browser-url">{url}</span>
      </div>
      <Image src={src} alt={alt} width={width} height={height} sizes={sizes} fetchPriority={preloadMedia ? "high" : undefined} />
    </div>
  );
}
```

**File: `apps/web/src/app/(marketing)/page.tsx`** (line 14, add the prop)

```diff
-<BrowserFrame src="/screenshots/board-light.png" alt="Board Kanban Moovit dengan task contoh yang dikelompokkan menurut status" width={1440} height={960} sizes="760px" url="moovit.work" />
+<BrowserFrame src="/screenshots/board-light.png" alt="Board Kanban Moovit dengan task contoh yang dikelompokkan menurut status" width={1440} height={960} sizes="760px" url="moovit.work" preloadMedia="(min-width: 1024px)" />
```

The phone frame keeps its existing `preload`, because it is visible at every width.

**Verify:** run PageSpeed Insights (desktop) on `https://moovit.work/` before and after. In DevTools → Network, the `board-light` image request should start during HTML parse on desktop and should be absent on a 390px mobile viewport.

---

### H2: Sitewide Organization (with logo) + SoftwareApplication with offers

**File: `apps/web/src/lib/marketing/site.tsx`** (add below `contact`)

```tsx
/** Schema.org nodes shared by every public page. @ids let page-level JSON-LD reference them. */
export const organizationId = origin + "/#organization";
export const websiteId = origin + "/#website";
export const softwareId = origin + "/#software";

export const siteGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": organizationId,
      name: "Moovit",
      alternateName: "PMFlow",
      url: origin,
      // Google requires a crawlable raster logo of at least 112x112.
      logo: { "@type": "ImageObject", url: origin + "/apple-icon.png", width: 180, height: 180 },
      email: contact,
      founder: { "@type": "Person", name: owner },
      // sameAs: ["https://www.linkedin.com/company/…"], // add real profiles only
    },
    { "@type": "WebSite", "@id": websiteId, name: "Moovit", alternateName: ["moovit.work", "PMFlow"], url: origin, inLanguage: "id", publisher: { "@id": organizationId } },
  ],
};

/** The product entity. `offers` is passed by the page that knows the prices. */
export function softwareApplication(offers: object) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": softwareId,
    name: "Moovit",
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Project management",
    operatingSystem: "Web browser",
    inLanguage: "id",
    url: origin,
    image: origin + "/social-preview.png",
    description: "Aplikasi project management untuk tim kecil: task, board Kanban, sprint, project, dan timeline dalam satu workspace.",
    publisher: { "@id": organizationId },
    offers,
  };
}
```

**File: `apps/web/src/app/(marketing)/layout.tsx`** (emit the shared graph on every public page)

```diff
-import { origin } from "@/lib/marketing/site";
+import { JsonLd, origin, siteGraph } from "@/lib/marketing/site";
 ...
-  return <SiteDocument lang="id"><div className="marketing">
+  return <SiteDocument lang="id"><JsonLd value={siteGraph} /><div className="marketing">
```

**File: `apps/web/src/app/(marketing)/page.tsx`** (replace line 11. Organization and WebSite now come from the layout)

```diff
-import { JsonLd, origin, pageMetadata } from "@/lib/marketing/site";
+import { JsonLd, pageMetadata, softwareApplication } from "@/lib/marketing/site";
 ...
-    <JsonLd value={{ "@context": "https://schema.org", "@graph": [{ "@type": "WebSite", ... }, { "@type": "Organization", ... }] }} />
+    <JsonLd value={softwareApplication({ "@type": "Offer", price: 0, priceCurrency: "IDR", description: "Gratis untuk tim sampai 8 orang" })} />
```

**File: `apps/web/src/app/(marketing)/harga/page.tsx`** (full price list, built from the existing `plans` array)

```diff
-import { contact, pageMetadata } from "@/lib/marketing/site";
+import { JsonLd, contact, origin, pageMetadata, softwareApplication } from "@/lib/marketing/site";
 ...
 export default function Page() {
   return <>
+    <JsonLd value={softwareApplication(plans.map((plan) => ({
+      "@type": "Offer",
+      name: `Paket ${plan.name} (${plan.members})`,
+      price: plan.monthly,
+      priceCurrency: "IDR",
+      url: origin + "/harga",
+      ...(plan.monthly && { priceSpecification: { "@type": "UnitPriceSpecification", price: plan.monthly, priceCurrency: "IDR", billingDuration: "P1M", unitText: "workspace per bulan" } }),
+    })))} />
     <section className="mk-wrap">
```

**Guide pages.** No change is needed in `panduan/[slug]/page.tsx`. Its existing `publisher: {"@id": origin + "/#organization"}` resolves now that the layout emits the Organization on every page.

**What to expect.** Google shows Software App rich results only when `aggregateRating` or `review` is present. **Do not add fabricated ratings.** Until real reviews exist, the value is entity and brand understanding: the logo in results and knowledge panel, consolidating "PMFlow" and "Moovit", and correct price facts for Google and AI answer engines. Validate with the Rich Results Test and validator.schema.org after deploy.

---

### H3: SERP-length titles and descriptions for guides

**File: `apps/web/src/lib/marketing/guides.ts`**

```diff
-export type Guide = { slug: string; title: string; description: string; author: string; published: string; updated: string; keyword: string; body: string };
+/** `seoTitle` / `seoDescription` override the <title> and meta description only; the page H1 and lead keep `title` / `description`. */
+export type Guide = { slug: string; title: string; description: string; seoTitle?: string; seoDescription?: string; author: string; published: string; updated: string; keyword: string; body: string };
+
+export const brandSuffix = " | Moovit";
+/** Google truncates titles around 60 characters; drop the brand suffix rather than the keyword. */
+export function guideTitle(guide: Guide) {
+  const title = guide.seoTitle ?? guide.title;
+  return (title + brandSuffix).length <= 60 ? title : { absolute: title };
+}
```

**File: `apps/web/src/app/(marketing)/panduan/[slug]/page.tsx`** (lines 8-11)

```diff
-import { getGuideSections, getGuides, readingMinutes } from "@/lib/marketing/guides";
+import { getGuideSections, getGuides, guideTitle, readingMinutes } from "@/lib/marketing/guides";
 ...
 export async function generateMetadata({ params }: { params: Promise<{slug:string}> }) {
   const {slug} = await params; const guide = getGuides().find(g=>g.slug===slug); if (!guide) notFound();
-  return pageMetadata(guide.title,guide.description,`/panduan/${slug}`,guide);
+  const meta = pageMetadata(guide.seoTitle ?? guide.title, guide.seoDescription ?? guide.description, `/panduan/${slug}`, guide);
+  return { ...meta, title: guideTitle(guide) };
 }
```

**Content: add frontmatter keys** (JSON frontmatter in `apps/web/content/guides/<file>.md`). Proposed values. Each final `<title>` is ≤60 characters and each keeps the primary keyword at the front. Have the owner review the wording.

| File | `seoTitle` (final `<title>` length) | `seoDescription` |
|---|---|---|
| `scrum-ceremonies.md` | `Scrum ceremonies: planning, daily, review, retro` (57) | `Panduan Scrum ceremonies untuk tim kecil: tujuan, peserta, durasi, dan agenda sprint planning, daily standup, sprint review, dan retrospective.` (143) |
| `kanban-board-tim-kecil.md` | `Kanban board untuk tim kecil: cara membuatnya` (54) | (current is fine) |
| `template-product-backlog.md` | `Template product backlog gratis (CSV) dan contohnya` (60) | `Unduh template product backlog CSV gratis berisi masalah, dampak, prioritas, dan acceptance criteria, plus cara mengurutkan backlog.` (132) |
| `metode-waterfall.md` | `Metode waterfall: tahapan, kelebihan, kekurangan` (57) | (current is fine) |
| `kanban-vs-scrum.md` | `Kanban vs Scrum: perbedaan dan cara memilih` (52) | (current is fine) |
| `metodologi-project-management.md` | `Metodologi project management: waterfall vs agile` (58) | (current is fine) |
| `apa-itu-scrum.md` | `Apa itu Scrum? Roles, artifacts, dan events` (52) | (current is fine) |
| `sprint-planning-tim-kecil.md` | `Sprint planning untuk tim kecil, dengan contoh` (55) | (current is fine) |
| `template-sprint-planning.md` | `Template sprint planning gratis (CSV) + contoh` (55) | `Unduh template sprint planning gratis tanpa registrasi. Isi Sprint Goal, kapasitas, pemilik task, dan kriteria selesai, lengkap dengan contoh.` (≈145) |
| `metode-hybrid.md` | (current is fine, 57) | `Cara kerja metode hybrid dalam project management: pola umum, contoh untuk agensi dan project klien, serta tips menggabungkan waterfall dan agile.` (146) |
| `apa-itu-project-management.md` (optional, 64) | `Apa itu project management? Dasar untuk pemula` (55) | (current is fine) |
| `metode-agile.md` (optional, 62) | `Metode agile: prinsip, framework, dan cara memulai` (59) | (current is fine) |

Example frontmatter:

```json
{
  "title": "Scrum ceremonies: sprint planning, daily standup, review, dan retrospective",
  "seoTitle": "Scrum ceremonies: planning, daily, review, retro",
  "seoDescription": "Panduan Scrum ceremonies untuk tim kecil: tujuan, peserta, durasi, dan agenda sprint planning, daily standup, sprint review, dan retrospective.",
  "...": "existing keys unchanged"
}
```

**New guard test: `apps/web/src/lib/marketing/guides.test.ts`**

```ts
import { describe, expect, it } from "vitest";
import { brandSuffix, getGuides, guideTitle } from "./guides";

describe("guide SERP metadata", () => {
  for (const guide of getGuides()) {
    it(`${guide.slug} fits search result limits`, () => {
      const title = guideTitle(guide);
      const rendered = typeof title === "string" ? title + brandSuffix : title.absolute;
      expect(rendered.length).toBeLessThanOrEqual(60);
      expect((guide.seoDescription ?? guide.description).length).toBeLessThanOrEqual(160);
    });
  }
});
```

`getGuides()` reads `content/guides` relative to `process.cwd()`. Vitest runs from `apps/web` through `turbo test`, so the path resolves. Run with `npm test -w @peregrine/web`.

Changing `<title>` and descriptions does not need a sitemap `updated` bump (that date tracks editorial changes, per `OPERATIONS.md`).

---

## 4. Medium-impact fixes: code outline

### M1 + M2: Return 404 for file-like URLs, and add a favicon

**`apps/web/src/lib/route-access.ts`** (add)

```ts
/** Root-level files served from public/ or app/ metadata routes. Any other path with a file extension is a 404. */
export const rootFiles = new Set(["/robots.txt", "/sitemap.xml", "/llms.txt", "/favicon.ico", "/icon.svg", "/apple-icon.png", "/social-preview.png"]);
export const isFilePath = (pathname: string) => /\.[^/]+$/.test(pathname);
```

**`apps/web/src/proxy.ts`**

```diff
-import { isWorkspacePath, sessionCookieName } from "@/lib/route-access";
+import { isFilePath, isWorkspacePath, rootFiles, sessionCookieName } from "@/lib/route-access";
 export function proxy(request: NextRequest) {
+  // Workspace slugs never contain a dot, so a file-like path that is not a real file would fall through to
+  // [workspace] and stream a 200 skeleton (a soft 404). Answer it here with a real 404.
+  if (isFilePath(request.nextUrl.pathname)) {
+    return rootFiles.has(request.nextUrl.pathname) ? NextResponse.next() : new NextResponse("Not found", { status: 404 });
+  }
   if (isWorkspacePath(request.nextUrl.pathname) && !request.cookies.has(sessionCookieName)) {
 ...
 export const config = {
-  matcher: ["/((?!api/|_next/|.*\\.[^/]+$).*)"],
+  // Static subfolders are still skipped; root-level dotted paths now reach the proxy so unknown ones get a 404.
+  matcher: ["/((?!api/|_next/|screenshots/|downloads/).*)"],
 };
```

Add a test to `route-access.test.ts` that asserts `rootFiles` equals the root files in `public/` plus the app metadata files (`robots.ts`→`/robots.txt`, `sitemap.ts`→`/sitemap.xml`, `icon.svg`, `favicon.ico`). This follows the same pattern as the existing "lists every top-level route" test. Then add `apps/web/src/app/favicon.ico` (32×32 + 16×16, generated from `icon.svg`) and delete the starter SVGs (L8).

### M3: Branded global 404

**`apps/web/next.config.ts`**: add `experimental: { globalNotFound: true },`

**`apps/web/src/app/global-not-found.tsx`** (new)

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { Geist } from "next/font/google";
import "@/app/globals.css";
import "@/components/marketing/marketing.css";

const geist = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
export const metadata: Metadata = { title: "Halaman tidak ditemukan | Moovit", robots: { index: false } };

export default function GlobalNotFound() {
  return (
    <html lang="id" className={geist.variable}>
      <body>
        <div className="marketing">
          <main className="mk-wrap mk-prose">
            <p className="mk-eyebrow">404</p>
            <h1>Halaman tidak ditemukan.</h1>
            <p className="mk-lead">Alamat ini mungkin sudah dipindahkan atau salah ketik.</p>
            <ul>
              <li><Link href="/">Beranda Moovit</Link></li>
              <li><Link href="/panduan">Panduan project management</Link></li>
              <li><Link href="/fitur">Fitur</Link></li>
              <li><Link href="/harga">Harga</Link></li>
            </ul>
          </main>
        </div>
      </body>
    </html>
  );
}
```

The flag is marked *experimental* in Next 16.4 docs. After deploying, confirm that `/fitur/xyz` and `/panduan/tidak-ada` still return **404** and render this page.

### M4: Per-guide OG image

Create `apps/web/src/app/(marketing)/panduan/[slug]/opengraph-image.tsx` using `ImageResponse` from `next/og` (1200×630, guide title on the brand background, with `generateStaticParams` reused so the images are generated at build time). Remove `images` from `pageMetadata()` for guides so the file convention takes over. Point the Article JSON-LD `image` to `${url}/opengraph-image`. Read `node_modules/next/dist/docs/01-app/03-api-reference/03-file-conventions/01-metadata/opengraph-image.md` before implementing.

### M5: FAQPage on /harga

```tsx
<JsonLd value={{ "@context": "https://schema.org", "@type": "FAQPage",
  mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) }} />
```

---

## 5. Rollout and verification plan

| Step | Action | Verification |
|---|---|---|
| 1 | Ship H1–H3 together (one PR, no DB migration, no env changes). | `npm run typecheck && npm run lint && npm test -w @peregrine/web`, then `next build` to confirm all 22 public routes are still prerendered (●/○). |
| 2 | Deploy to Render. | `curl -s https://moovit.work/panduan/scrum-ceremonies \| grep -o '<title>[^<]*'` shows the new title. View source shows one Organization graph and one SoftwareApplication. |
| 3 | Validate schema. | Rich Results Test and validator.schema.org on `/`, `/harga`, and one guide: no errors, and the Organization logo is detected. |
| 4 | Measure CWV. | PageSpeed Insights desktop + mobile on `/` (record LCP before and after). Search Console → Core Web Vitals after 28 days of field data. |
| 5 | Ship M1–M3. | `curl -o /dev/null -w '%{http_code}'` returns 404 for `/random.php` and `/fitur/xyz`, and 200 for `/favicon.ico`, `/robots.txt`, `/llms.txt`, `/social-preview.png`, `/downloads/sprint-planning.csv`. A signed-out request to `/acme` still returns 307 → `/login`. |
| 6 | Search Console. | Inspect `/` and two guides, then request indexing. Watch Pages → "Soft 404" and "Duplicate without user-selected canonical" over the following weeks. |
| 7 | Ship M4, M5 and the Low items as capacity allows. | Facebook Sharing Debugger and LinkedIn Post Inspector show per-guide OG images. |

---

## 6. Implementation status (updated 5 November 2026)

| Item | Status | Notes |
|---|---|---|
| H1, H2, H3 | Applied | Verified in built HTML. |
| M1 | Applied | Scoped to single-segment dotted paths (`/random.php`), the only ones that reach `[workspace]`. Nested files (`/screenshots/*`) are unchanged, so the matcher needs no folder list. `isWorkspacePath` now also treats dotted segments as non-workspace. `rootFiles` is checked against `public/` by a test. |
| M2 | Applied | `public/favicon.ico` (16/32/48px, generated from `icon.svg`). The five unused starter SVGs were deleted (L8). |
| M3 | Applied | `experimental.globalNotFound` plus `src/app/global-not-found.tsx`. Real 404s still return 404. |
| M4 | Applied, **differs from plan** | A route handler at `/panduan/<slug>/opengraph.png` instead of the `opengraph-image` file convention, because the file convention appends a build hash to the path, so the Article JSON-LD could not reference a stable URL. |
| M5 | Applied | FAQPage on `/harga`. |
| L1 | Applied | `/ketentuan` 150, `/tentang` 152, `/privasi` 141 characters. |
| L2 | Applied | `/harga` outline is now h1, h2 "Pilihan paket" (visually hidden), five plan h3s, then the section h2s. |
| L3 | Applied | Homepage workflow cards use descriptive anchors. Duplicate "Baca panduan" links next to an already-linked title are `aria-hidden` and out of the tab order. |
| L4 | Applied | `/panduan` has a visible breadcrumb and BreadcrumbList. Guide breadcrumbs end with the current page (`aria-current`). |
| L5 | Applied | `images.formats: ["image/avif", "image/webp"]`. AVIF was 15.7 KB vs 20.7 KB WebP for the hero screenshot. |
| L6 | Applied (docs only) | "Retiring or renaming a public URL" added to `docs/seo/OPERATIONS.md`. |
| L7 | Applied, **narrower than planned** | Only `/login` and `/register` lacked titles (the other auth pages already had them). Added "Sign in" and "Create your account" (English, like the auth UI). `/forgot-password` no longer shares a title with `/reset-password`. |
| L8 | Applied | With M2. |
| L9 | Applied | `/llms.txt` is generated from `content/guides` (`src/app/llms.txt/route.ts`, `force-static`). The hand-written `public/llms.txt` was removed. Sitemap dates for the 8 static pages are still maintained by hand. |
| L10 | Skipped | No Moovit X/Twitter account exists in the repo. Add `twitter:site` when one does. |
