import type { Metadata } from "next";
import { SiteDocument } from "@/components/site-document";
import { studioSans } from "@/lib/studio-font";
import "@/app/studio-skin.css";

export const metadata: Metadata = { title: "KanbanKita", description: "Your team's project workspace.", robots: { index: false, follow: false },
  icons: { icon: "/icon.svg", apple: "/apple-icon.png" }, appleWebApp: { capable: true, title: "KanbanKita", statusBarStyle: "default" } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <SiteDocument lang="en" skin="studio" className={studioSans.variable}>{children}</SiteDocument>;
}
