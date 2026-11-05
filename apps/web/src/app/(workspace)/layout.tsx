import type { Metadata } from "next";
import { SiteDocument } from "@/components/site-document";
export const metadata: Metadata = { title: "KanbanKita", description: "Your team's project workspace.", robots: { index: false, follow: false } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <SiteDocument lang="en">{children}</SiteDocument>;
}
