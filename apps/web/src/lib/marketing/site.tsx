import type { Metadata } from "next";
export const origin = "https://kanbankita.my.id";
/** The individual (perorangan) who owns KanbanKita and receives payments: the merchant and legal name. KanbanKita is only the product name. */
export const owner = "Rizcky Fawzy Ramadhan";
export const contact = "support@kanbankita.my.id";
/** Business contact, shown on /harga and /ketentuan. WhatsApp chat links need the number without "+". */
export const businessPhone = "+62 813-1104-0040";
/** Public address: city, province, country and postal code only (no street). */
export const businessAddressText = "Tangerang Selatan, Banten, Indonesia, 15414";
export const whatsappUrl = "https://wa.me/6281311040040";
/** Last content change of each static public page, for the sitemap. Update the date when a page's copy changes. */
export const publicPages: Record<string, string> = { "/": "2026-11-08", "/fitur": "2026-12-30", "/harga": "2026-12-30", "/panduan": "2026-12-30", "/template": "2026-10-23", "/tentang": "2026-12-05", "/privasi": "2026-12-05", "/ketentuan": "2026-12-05", "/pesan": "2026-12-05" };
export const publicPaths = Object.keys(publicPages);
type ArticleDates = { published: string; updated: string };
/** `image` replaces the shared social preview with a page-specific 1200x630 image. */
export function pageMetadata(title: string, description: string, path: string, article?: ArticleDates, image?: { url: string; alt: string }): Metadata {
  const type = article ? { type: "article" as const, publishedTime: article.published, modifiedTime: article.updated } : { type: "website" as const };
  return { title, description, alternates: { canonical: origin + path },
    openGraph: { title, description, url: origin + path, siteName: "KanbanKita", locale: "id_ID", ...type, images: [{ width: 1200, height: 630, ...(image ?? { url: origin + "/social-preview.png", alt: "KanbanKita — Aplikasi project management untuk tim kecil" }) }] },
    twitter: { card: "summary_large_image", title, description, images: [image?.url ?? origin + "/social-preview.png"] } };
}
/** Schema.org nodes shared by every public page. @ids let page-level JSON-LD reference them. */
export const organizationId = origin + "/#organization";
export const websiteId = origin + "/#website";
export const softwareId = origin + "/#software";
export const siteGraph = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization", "@id": organizationId, name: "KanbanKita", alternateName: ["Moovit", "PMFlow"], url: origin,
      // Google requires a crawlable raster logo of at least 112x112.
      logo: { "@type": "ImageObject", url: origin + "/apple-icon.png", width: 180, height: 180 },
      email: contact, telephone: businessPhone,
      founder: { "@type": "Person", name: owner },
    },
    { "@type": "WebSite", "@id": websiteId, name: "KanbanKita", alternateName: ["kanbankita.my.id", "Moovit", "PMFlow"], url: origin, inLanguage: "id", publisher: { "@id": organizationId } },
  ],
};
/** The product entity. `offers` is passed by the page that knows the prices. */
export function softwareApplication(offers: object) {
  return {
    "@context": "https://schema.org", "@type": "SoftwareApplication", "@id": softwareId, name: "KanbanKita",
    applicationCategory: "BusinessApplication", applicationSubCategory: "Project management", operatingSystem: "Web browser",
    inLanguage: "id", url: origin, image: origin + "/social-preview.png",
    description: "Aplikasi project management untuk tim kecil: task, board Kanban, sprint, project, dan timeline dalam satu workspace.",
    publisher: { "@id": organizationId }, offers,
  };
}
export function JsonLd({ value }: { value: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(value).replace(/</g, "\\u003c") }} />;
}
