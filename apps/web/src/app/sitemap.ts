import type { MetadataRoute } from "next";
import { publicPaths, origin } from "@/lib/marketing/site";
import { getGuides } from "@/lib/marketing/guides";
export default function sitemap(): MetadataRoute.Sitemap {
  return [...publicPaths.map(path => ({ url: origin + path })), ...getGuides().map(g => ({ url: `${origin}/panduan/${g.slug}`, lastModified: new Date(g.updated) }))];
}
