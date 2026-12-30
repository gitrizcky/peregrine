import type { Metadata } from "next";
import Link from "next/link";
import { Geist } from "next/font/google";
import { BrandMark } from "@/components/marketing/brand-mark";
import "@/app/globals.css";
import "@/components/marketing/marketing.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"], display: "optional" });

// Bypasses every layout (Next renders this directly for unmatched URLs), so it brings its own document, font, and styles.
export const metadata: Metadata = { title: "Halaman tidak ditemukan | KanbanKita", robots: { index: false, follow: true } };

export default function GlobalNotFound() {
  return (
    <html lang="id" className={`${geistSans.variable} h-full antialiased`}>
      <body className="min-h-full">
        <div className="marketing">
          <header className="mk-header"><Link className="mk-logo" href="/" aria-label="KanbanKita beranda"><BrandMark /> KanbanKita</Link></header>
          <main className="mk-wrap mk-prose">
            <p className="mk-eyebrow">404</p>
            <h1>Halaman tidak ditemukan.</h1>
            <p className="mk-lead">Alamat ini mungkin sudah dipindahkan atau salah ketik. Coba salah satu halaman berikut.</p>
            <ul>
              <li><Link href="/">Beranda KanbanKita</Link></li>
              <li><Link href="/panduan">Panduan project management</Link></li>
              <li><Link href="/fitur">Fitur</Link></li>
              <li><Link href="/harga">Harga</Link></li>
              <li><Link href="/login">Masuk ke workspace Anda</Link></li>
            </ul>
          </main>
        </div>
      </body>
    </html>
  );
}
