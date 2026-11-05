import Image, { getImageProps } from "next/image";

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

/**
 * App screenshot in a minimal browser window.
 * `preloadMedia` preloads the image only where the frame is visible (it is display:none below 1024px),
 * so it can be the desktop LCP without costing mobile visitors a download.
 */
export function BrowserFrame({ src, alt, width, height, sizes, url, className = "", preloadMedia }: Shot & { url: string; preloadMedia?: string }) {
  const { props } = getImageProps({ src, alt, width, height, sizes });
  return (
    <div className={`mk-browser ${className}`}>
      {preloadMedia && <link rel="preload" as="image" imageSrcSet={props.srcSet} imageSizes={props.sizes} fetchPriority="high" media={preloadMedia} />}
      <div className="mk-browser-bar" aria-hidden>
        <span /><span /><span />
        <span className="mk-browser-url">{url}</span>
      </div>
      <Image src={src} alt={alt} width={width} height={height} sizes={sizes} fetchPriority={preloadMedia ? "high" : undefined} />
    </div>
  );
}
