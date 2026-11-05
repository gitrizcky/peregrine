import { getGuideSections } from "@/lib/marketing/guides";
import { contact, origin } from "@/lib/marketing/site";

// Generated from the guide files so it cannot drift from the site. Route handlers are dynamic by default, so force a build-time render.
export const dynamic = "force-static";

const pages = [
  ["Beranda", "/", "Ringkasan produk dan cara kerja"],
  ["Fitur", "/fitur", "Task, board Kanban, sprint, dan fitur lainnya"],
  ["Harga", "/harga", "Paket berdasarkan jumlah anggota tim, gratis sampai 8 orang"],
  ["Panduan", "/panduan", "Artikel project management, Scrum, Kanban, dan agile"],
  ["Template", "/template", "Template CSV gratis (product backlog dan sprint planning)"],
  ["Tentang", "/tentang", "Tentang KanbanKita dan pengelolanya"],
];

export function GET() {
  const guides = getGuideSections().flatMap((section) => section.guides);
  const body = [
    "# KanbanKita",
    "",
    "> KanbanKita adalah aplikasi project management untuk tim kecil di Indonesia. Kelola task, board Kanban, dan sprint dalam satu workspace, dengan istilah project management yang umum dipakai. Gratis sampai 8 orang. Situs dan aplikasi berbahasa Indonesia. Sebelumnya bernama Moovit dan PMFlow.",
    "",
    "## Halaman utama",
    "",
    ...pages.map(([name, path, summary]) => `- [${name}](${origin}${path}): ${summary}`),
    "",
    "## Panduan",
    "",
    ...guides.map((guide) => `- [${guide.title}](${origin}/panduan/${guide.slug}): ${guide.description}`),
    "",
    "## Lainnya",
    "",
    `- [Privasi](${origin}/privasi)`,
    `- [Ketentuan](${origin}/ketentuan)`,
    `- Kontak: ${contact}`,
    "",
  ].join("\n");
  return new Response(body, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
