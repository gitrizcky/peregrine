import type { Metadata } from "next";
import { SiteDocument } from "@/components/site-document";
// The title stays neutral: people without access get a 404 inside this layout.
export const metadata: Metadata = { title: "KanbanKita", robots: { index: false, follow: false }, icons: { icon: "/icon.svg", apple: "/apple-icon.png" } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <SiteDocument lang="en">{children}</SiteDocument>;
}
