import type { Metadata } from "next";
import { Geist } from "next/font/google";
import { SiteDocument } from "@/components/site-document";
// Not preloaded: Turbopack would preload it on every route, including the public pages that never use it.
const geistSans = Geist({ variable: "--font-geist-sans", display: "swap", preload: false, subsets: ["latin"] });
// The title stays neutral: people without access get a 404 inside this layout.
export const metadata: Metadata = { title: "KanbanKita", robots: { index: false, follow: false }, icons: { icon: "/icon.svg", apple: "/apple-icon.png" } };
export default function Layout({ children }: { children: React.ReactNode }) {
  return <SiteDocument lang="en" className={geistSans.variable}>{children}</SiteDocument>;
}
