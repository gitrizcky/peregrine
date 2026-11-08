import type { Metadata } from "next";
export const origin = "https://kanbankita.my.id";
export const owner = "Rizcky Ramadhan";
/** Legal entity that operates KanbanKita and receives payments. */
export const companyName = "PT Hayate Inovasi Digital";
export const contact = "support@kanbankita.my.id";
/** Business contact, shown on /harga and /ketentuan. WhatsApp chat links need the number without "+". */
export const businessPhone = "+62 813-1104-0040";
export const whatsappUrl = "https://wa.me/6281311040040";
export const businessAddress = { street: "The Akasia Eight, Blok C8, Jl. Palapa No. 19, Serua", locality: "Kec. Ciputat, Kota Tangerang Selatan", region: "Banten", postalCode: "15414" };
export const businessAddressText = `${businessAddress.street}, ${businessAddress.locality}, ${businessAddress.region} ${businessAddress.postalCode}`;
/** Last content change of each static public page, for the sitemap. Update the date when a page's copy changes. */
export const publicPages: Record<string, string> = { "/": "2026-11-08", "/fitur": "2026-11-08", "/harga": "2026-11-08", "/panduan": "2026-10-23", "/template": "2026-10-23", "/tentang": "2026-11-08", "/privasi": "2026-11-08", "/ketentuan": "2026-11-08", "/pesan": "2026-11-08" };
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
      legalName: companyName, email: contact, telephone: businessPhone,
      address: { "@type": "PostalAddress", streetAddress: businessAddress.street, addressLocality: "Kota Tangerang Selatan", addressRegion: businessAddress.region, postalCode: businessAddress.postalCode, addressCountry: "ID" },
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
