import type { Metadata } from "next";
import Link from "next/link";
import { SiteDocument } from "@/components/site-document";
import { BrandMark } from "@/components/marketing/brand-mark";
import { JsonLd, businessAddressText, companyName, businessPhone, contact, origin, siteGraph, whatsappUrl } from "@/lib/marketing/site";
import "@/components/marketing/marketing.css";
export const metadata: Metadata = {
  metadataBase: new URL(origin), title: { default: "KanbanKita", template: "%s | KanbanKita" },
  robots: { index: true, follow: true },
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION || undefined },
  icons: { icon: "/icon.svg", apple: "/apple-icon.png" },
  appleWebApp: { capable: true, title: "KanbanKita", statusBarStyle: "default" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return <SiteDocument lang="id"><JsonLd value={siteGraph} /><div className="marketing">
    <a href="#konten" className="skip-link">Langsung ke konten</a>
    <header className="mk-header"><Link className="mk-logo" href="/" aria-label="KanbanKita beranda"><BrandMark /> KanbanKita</Link>
      <nav aria-label="Navigasi utama"><Link href="/fitur">Fitur</Link><Link href="/harga">Harga</Link><Link href="/panduan">Panduan</Link><Link href="/template">Template</Link></nav>
      <div className="mk-auth"><Link className="mk-button secondary" href="/login">Masuk</Link><Link className="mk-button" href="/register">Buat akun <span aria-hidden>↗</span></Link></div>
    </header>
    <main id="konten">{children}</main>
    <footer className="mk-footer"><div><Link className="mk-logo" href="/">KanbanKita<span className="mk-dot" /></Link><p>Kerja tim yang lebih terarah.</p></div>
      <nav aria-label="Informasi"><Link href="/tentang">Tentang</Link><Link href="/privasi">Privasi</Link><Link href="/ketentuan">Ketentuan</Link><a href={`mailto:${contact}`}>Hubungi kami</a></nav>
      <address>{companyName}<br />{businessAddressText}<br /><a href={whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp {businessPhone}</a> · <a href={`mailto:${contact}`}>{contact}</a><br />© {new Date().getFullYear()} {companyName}</address></footer>
  </div></SiteDocument>;
}
