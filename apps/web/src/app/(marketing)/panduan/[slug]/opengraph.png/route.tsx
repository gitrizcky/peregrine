import { ImageResponse } from "next/og";
import { getGuides } from "@/lib/marketing/guides";

// A route handler (not the opengraph-image file convention) so the URL is stable and can be referenced
// from the Article JSON-LD; the file convention appends a build hash to the path.
export const ogSize = { width: 1200, height: 630 };
export function generateStaticParams() { return getGuides().map((g) => ({ slug: g.slug })); }

// Brand colors from marketing.css and icon.svg. The text is the visible guide title (H1), not the shortened <title>.
export async function GET(_request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const guide = getGuides().find((g) => g.slug === slug);
  if (!guide) return new Response("Not found", { status: 404 });
  const title = guide.title;
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", background: "#1e3f32", color: "#edf2df", padding: "72px 80px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", width: 64, height: 64, borderRadius: 18, background: "#214c3b", border: "2px solid #e1edb5", color: "#e1edb5" }}>
            <svg viewBox="0 0 24 24" width="36" height="36" fill="#e1edb5"><rect x="3" y="4" width="5" height="16" rx="1.5" /><rect x="9.5" y="4" width="5" height="11" rx="1.5" /><rect x="16" y="4" width="5" height="14" rx="1.5" /></svg>
          </div>
          <div style={{ display: "flex", fontSize: 36, fontWeight: 700 }}>KanbanKita</div>
          <div style={{ display: "flex", fontSize: 28, color: "#c1cfbf", marginLeft: 12 }}>/ Panduan</div>
        </div>
        <div style={{ display: "flex", fontSize: title.length > 60 ? 60 : 72, lineHeight: 1.15, fontWeight: 700, letterSpacing: -1.5 }}>{title}</div>
        <div style={{ display: "flex", fontSize: 28, color: "#c1cfbf" }}>kanbankita.my.id · Project management untuk tim kecil</div>
      </div>
    ),
    { ...ogSize },
  );
}
