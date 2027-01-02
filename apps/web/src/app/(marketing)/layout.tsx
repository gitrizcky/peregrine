import type { Metadata } from "next";
import Link from "next/link";
import { Mail, MapPin } from "lucide-react";
import { SiteDocument } from "@/components/site-document";
import { BrandMark } from "@/components/marketing/brand-mark";
import { AccountLinks } from "@/components/marketing/account-links";
import { JsonLd, businessAddressText, businessPhone, contact, origin, owner, siteGraph, whatsappUrl } from "@/lib/marketing/site";
import { MainNav } from "@/components/marketing/main-nav";
import { SiteHeader } from "@/components/marketing/site-header";
import { studioSans } from "@/lib/studio-font";
import "@/app/studio-skin.css";
import "@/components/marketing/marketing.css";
export const metadata: Metadata = {
  metadataBase: new URL(origin), title: { default: "KanbanKita", template: "%s | KanbanKita" },
  robots: { index: true, follow: true },
  verification: { google: process.env.GOOGLE_SITE_VERIFICATION || undefined },
  icons: { icon: "/icon.svg", apple: "/apple-icon.png" },
  appleWebApp: { capable: true, title: "KanbanKita", statusBarStyle: "default" },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return <SiteDocument lang="id" skin="studio" theme="light" className={studioSans.variable}><JsonLd value={siteGraph} /><div className="marketing">
    <a href="#konten" className="skip-link">Langsung ke konten</a>
    <SiteHeader><Link className="mk-logo" href="/" aria-label="KanbanKita beranda"><BrandMark /> KanbanKita</Link>
      <MainNav />
      <AccountLinks />
    </SiteHeader>
    <main id="konten" className="mk-canvas">{children}</main>
    <footer className="mk-footer"><div><Link className="mk-logo" href="/"><BrandMark /> KanbanKita</Link><p>Kerja tim yang lebih terarah.</p></div>
      <nav aria-label="Informasi"><Link href="/tentang">Tentang</Link><Link href="/privasi">Privasi</Link><Link href="/ketentuan">Ketentuan</Link><a href={`mailto:${contact}`}>Hubungi kami</a></nav>
      <address>
        <span className="mk-contact"><MapPin aria-hidden size={15} />{businessAddressText}</span>
        <a className="mk-contact" href={whatsappUrl} target="_blank" rel="noopener noreferrer"><svg aria-hidden width="15" height="15" viewBox="0 0 24 24" fill="currentColor"><path d="M20.5 3.5A11.8 11.8 0 0 0 12 0C5.4 0 .1 5.3.1 11.9c0 2.1.6 4.1 1.6 5.9L0 24l6.4-1.7a11.9 11.9 0 0 0 5.6 1.4c6.6 0 11.9-5.3 11.9-11.9 0-3.2-1.200-6.2-3.4-8.3ZM12 21.700c-1.800 0-3.600-.5-5.100-1.400l-.4-.2-3.800 1 1-3.700-.2-.4a9.8 9.8 0 0 1-1.500-5.200C2.100 6.500 6.500 2.100 12 2.100c2.600 0 5.100 1 6.900 2.900a9.700 9.700 0 0 1 2.900 6.900c0 5.400-4.400 9.8-9.8 9.8Zm5.400-7.300c-.3-.1-1.800-.9-2-1-.3-.1-.5-.1-.7.1l-.9 1.100c-.2.200-.3.2-.6.100-1.800-.9-2.900-1.600-4-3.500-.3-.5.300-.5.900-1.600.1-.2 0-.4 0-.5l-.9-2.100c-.2-.6-.5-.5-.7-.5h-.6c-.2 0-.5.1-.8.400-.3.300-1 1-1 2.500s1.100 2.900 1.200 3.100c.1.200 2.100 3.2 5.100 4.500 1.900.8 2.600.9 3.600.7.600-.1 1.800-.7 2-1.400.3-.7.300-1.300.2-1.400-.1-.2-.3-.2-.6-.4Z"/></svg>{businessPhone}</a>
        <a className="mk-contact" href={`mailto:${contact}`}><Mail aria-hidden size={15} />{contact}</a>
        <span>© {new Date().getFullYear()} {owner} · KanbanKita dimiliki dan dikelola oleh {owner} (perorangan)</span></address></footer>
  </div></SiteDocument>;
}
