import { Geist, Geist_Mono } from "next/font/google";
import Script from "next/script";
import { TooltipProvider } from "@/components/ui/tooltip";
import "@/app/globals.css";
import "@/components/marketing/marketing.css";
import { AnalyticsConsent } from "@/components/marketing/analytics-consent";

const geistSans = Geist({
  variable: "--font-geist-sans",
  // "optional" keeps the fallback when the font arrives late, so text never re-wraps after first paint (layout shift).
  display: "optional",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  display: "optional",
  subsets: ["latin"],
});



const themeScript = `
try {
  const theme = localStorage.getItem("peregrine-theme") || "dark";
  document.documentElement.classList.toggle("dark", theme === "dark");
  document.documentElement.style.colorScheme = theme;
} catch {}
`;

export function SiteDocument({
  children, className, lang, skin,
}: Readonly<{
  children: React.ReactNode;
  /** Extra classes for <html>, such as a font variable only one area needs. */
  className?: string;
  lang: "en" | "id";
  /** Visual skin for this area. Omit it for the default tokens in globals.css. */
  skin?: "studio";
}>) {
  return (
    <html
      lang={lang}
      data-skin={skin}
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased ${className ?? ""}`}
    >
      <body className="min-h-full flex flex-col">
        {/* Applies the saved theme before paint. next/script injects it into the server HTML only; a raw <script>
            is re-created when React renders another root layout on the client, which React warns about. */}
        {/* eslint-disable-next-line @next/next/no-before-interactive-script-outside-document -- App Router root layouts may use beforeInteractive; this component is rendered only by them. */}
        <Script id="theme" strategy="beforeInteractive">{themeScript}</Script>
        <TooltipProvider>{children}</TooltipProvider>
        <AnalyticsConsent />
      </body>
    </html>
  );
}
