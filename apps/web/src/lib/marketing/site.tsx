import type { Metadata } from "next";
export const origin = "https://pmflow.rizcky.com";
export const owner = "Rizcky Ramadhan";
export const contact = "support@rizcky.com";
/** Last content change of each static public page, for the sitemap. Update the date when a page's copy changes. */
export const publicPages: Record<string, string> = { "/": "2026-10-23", "/fitur": "2026-10-23", "/panduan": "2026-10-23", "/template": "2026-10-23", "/tentang": "2026-10-23", "/privasi": "2026-10-22", "/ketentuan": "2026-10-22" };
export const publicPaths = Object.keys(publicPages);
export function pageMetadata(title: string, description: string, path: string): Metadata {
  return { title, description, alternates: { canonical: origin + path },
    openGraph: { title, description, url: origin + path, siteName: "PMFlow", locale: "id_ID", type: "website", images: [{ url: origin + "/social-preview.png", width: 1200, height: 630, alt: "PMFlow — Aplikasi project management untuk tim kecil" }] },
    twitter: { card: "summary_large_image", title, description, images: [origin + "/social-preview.png"] } };
}
export function JsonLd({ value }: { value: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(value).replace(/</g, "\\u003c") }} />;
}
