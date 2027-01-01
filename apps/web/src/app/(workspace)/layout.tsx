import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { SiteDocument } from "@/components/site-document";
import "@/app/workspace-skin.css";

const studioSans = Plus_Jakarta_Sans({ variable: "--font-studio", display: "optional", subsets: ["latin"] });

export const metadata: Metadata = { title: "KanbanKita", description: "Your team's project workspace.", robots: { index: false, follow: false },
  icons: { icon: "/icon.svg", apple: "/apple-icon.png" }, appleWebApp: { capable: true, title: "KanbanKita", statusBarStyle: "default" } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <SiteDocument lang="en" skin="studio" className={studioSans.variable}>{children}</SiteDocument>;
}
