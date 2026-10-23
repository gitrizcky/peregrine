import type { MetadataRoute } from "next";
import { publicPages, origin } from "@/lib/marketing/site";
import { getGuides } from "@/lib/marketing/guides";
export default function sitemap(): MetadataRoute.Sitemap {
  return [...Object.entries(publicPages).map(([path, updated]) => ({ url: origin + path, lastModified: new Date(updated) })), ...getGuides().map(g => ({ url: `${origin}/panduan/${g.slug}`, lastModified: new Date(g.updated) }))];
}
