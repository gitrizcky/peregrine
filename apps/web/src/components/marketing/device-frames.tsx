import Image from "next/image";

type Shot = { src: string; alt: string; width: number; height: number; sizes: string; className?: string };

/** App screenshot in a phone frame. Width comes from `className`; the height follows the screenshot. */
export function PhoneFrame({ src, alt, width, height, sizes, className = "", preload = false }: Shot & { preload?: boolean }) {
  return (
    <div className={`mk-phone ${className}`}>
      <span className="mk-phone-notch" aria-hidden />
      <div className="mk-phone-screen">
        <Image src={src} alt={alt} width={width} height={height} sizes={sizes} preload={preload} />
      </div>
    </div>
  );
}

/** App screenshot in a minimal browser window. */
export function BrowserFrame({ src, alt, width, height, sizes, url, className = "" }: Shot & { url: string }) {
  return (
    <div className={`mk-browser ${className}`}>
      <div className="mk-browser-bar" aria-hidden>
        <span /><span /><span />
        <span className="mk-browser-url">{url}</span>
      </div>
      <Image src={src} alt={alt} width={width} height={height} sizes={sizes} />
    </div>
  );
}
