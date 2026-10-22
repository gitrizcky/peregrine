import type { Metadata } from "next";
export const origin = "https://pmflow.rizcky.com";
export const owner = "Rizcky Ramadhan";
export const contact = "support@rizcky.com";
export const publicPaths = ["/", "/fitur", "/panduan", "/template", "/tentang", "/privasi", "/ketentuan"];
export function pageMetadata(title: string, description: string, path: string): Metadata {
  return { title, description, alternates: { canonical: origin + path },
    openGraph: { title, description, url: origin + path, siteName: "PMFlow", locale: "id_ID", type: "website", images: [{ url: origin + "/social-preview.png", width: 1200, height: 630, alt: "PMFlow — Manajemen proyek untuk tim software kecil" }] },
    twitter: { card: "summary_large_image", title, description, images: [origin + "/social-preview.png"] } };
}
export function JsonLd({ value }: { value: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(value).replace(/</g, "\\u003c") }} />;
}
