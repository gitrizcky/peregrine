import type { Metadata } from "next";
export const origin = "https://moovit.work";
export const owner = "Rizcky Ramadhan";
export const contact = "support@rizcky.com";
/** Last content change of each static public page, for the sitemap. Update the date when a page's copy changes. */
export const publicPages: Record<string, string> = { "/": "2026-10-31", "/fitur": "2026-10-31", "/harga": "2026-10-31", "/panduan": "2026-10-23", "/template": "2026-10-23", "/tentang": "2026-10-28", "/privasi": "2026-10-28", "/ketentuan": "2026-10-31" };
export const publicPaths = Object.keys(publicPages);
type ArticleDates = { published: string; updated: string };
export function pageMetadata(title: string, description: string, path: string, article?: ArticleDates): Metadata {
  const type = article ? { type: "article" as const, publishedTime: article.published, modifiedTime: article.updated } : { type: "website" as const };
  return { title, description, alternates: { canonical: origin + path },
    openGraph: { title, description, url: origin + path, siteName: "Moovit", locale: "id_ID", ...type, images: [{ url: origin + "/social-preview.png", width: 1200, height: 630, alt: "Moovit — Aplikasi project management untuk tim kecil" }] },
    twitter: { card: "summary_large_image", title, description, images: [origin + "/social-preview.png"] } };
}
export function JsonLd({ value }: { value: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(value).replace(/</g, "\\u003c") }} />;
}
