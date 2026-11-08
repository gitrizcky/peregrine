import type { Metadata } from "next";
import { SiteDocument } from "@/components/site-document";
export const metadata: Metadata = { title: "KanbanKita", description: "Your team's project workspace.", robots: { index: false, follow: false },
  icons: { icon: "/icon.svg", apple: "/apple-icon.png" }, appleWebApp: { capable: true, title: "KanbanKita", statusBarStyle: "default" } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <SiteDocument lang="en">{children}</SiteDocument>;
}
