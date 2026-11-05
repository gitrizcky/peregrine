import type { Metadata } from "next";
import Link from "next/link";
import { Geist } from "next/font/google";
import "@/app/globals.css";
import "@/components/marketing/marketing.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });

// Bypasses every layout (Next renders this directly for unmatched URLs), so it brings its own document, font, and styles.
export const metadata: Metadata = { title: "Halaman tidak ditemukan | Moovit", robots: { index: false, follow: true } };

export default function GlobalNotFound() {
  return (
    <html lang="id" className={`${geistSans.variable} h-full antialiased`}>
      <body className="min-h-full">
        <div className="marketing">
          <header className="mk-header"><Link className="mk-logo" href="/" aria-label="Moovit beranda"><span>mv</span> Moovit</Link></header>
          <main className="mk-wrap mk-prose">
            <p className="mk-eyebrow">404</p>
            <h1>Halaman tidak ditemukan.</h1>
            <p className="mk-lead">Alamat ini mungkin sudah dipindahkan atau salah ketik. Coba salah satu halaman berikut.</p>
            <ul>
              <li><Link href="/">Beranda Moovit</Link></li>
              <li><Link href="/panduan">Panduan project management</Link></li>
              <li><Link href="/fitur">Fitur</Link></li>
              <li><Link href="/harga">Harga</Link></li>
            </ul>
          </main>
        </div>
      </body>
    </html>
  );
}
