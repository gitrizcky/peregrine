import { notFound } from "next/navigation";
import Link from "next/link";
import { getGuideSections, getGuides, guideTitle, readingMinutes } from "@/lib/marketing/guides";
import { JsonLd, origin, pageMetadata } from "@/lib/marketing/site";
import { Markdown } from "@/components/marketing/markdown";
export const dynamicParams = false;
export function generateStaticParams() { return getGuides().map(g=>({slug:g.slug})); }
export async function generateMetadata({ params }: { params: Promise<{slug:string}> }) {
  const {slug} = await params; const guide = getGuides().find(g=>g.slug===slug); if (!guide) notFound();
  const meta = pageMetadata(guide.seoTitle ?? guide.title, guide.seoDescription ?? guide.description, `/panduan/${slug}`, guide, { url: `${origin}/panduan/${slug}/opengraph.png`, alt: `Panduan KanbanKita: ${guide.title}` });
  return { ...meta, title: guideTitle(guide) };
}
export default async function Page({ params }: { params: Promise<{slug:string}> }) {
  const {slug} = await params; const g = getGuides().find(g=>g.slug===slug); if (!g) notFound(); const url=origin+"/panduan/"+slug;
  const related = getGuideSections().find(section=>section.guides.some(guide=>guide.slug===slug))!.guides.filter(guide=>guide.slug!==slug).slice(0,3);
  return <article className="mk-wrap mk-prose"><nav className="mk-breadcrumb" aria-label="Breadcrumb"><Link href="/">Beranda</Link><span>/</span><Link href="/panduan">Panduan</Link><span>/</span><span aria-current="page">{g.title}</span></nav><h1>{g.title}</h1><p className="mk-lead">{g.description}</p><div className="mk-meta">Oleh {g.author} · Terbit <time dateTime={g.published}>{g.published}</time> · Diperbarui <time dateTime={g.updated}>{g.updated}</time> · {readingMinutes(g.body)} menit baca</div><Markdown source={g.body}/>{related.length>0&&<aside className="mk-related" aria-labelledby="panduan-terkait"><h2 id="panduan-terkait">Panduan terkait</h2><ul>{related.map(r=><li key={r.slug}><Link href={`/panduan/${r.slug}`}>{r.title}</Link></li>)}</ul></aside>}<JsonLd value={{"@context":"https://schema.org","@type":"Article",headline:g.title,description:g.description,datePublished:g.published,dateModified:g.updated,author:{"@type":"Organization",name:g.author,url:origin+"/tentang"},publisher:{"@id":origin+"/#organization"},mainEntityOfPage:url,inLanguage:"id",image:url+"/opengraph.png"}}/><JsonLd value={{"@context":"https://schema.org","@type":"BreadcrumbList",itemListElement:[{"@type":"ListItem",position:1,name:"Beranda",item:origin},{"@type":"ListItem",position:2,name:"Panduan",item:origin+"/panduan"},{"@type":"ListItem",position:3,name:g.title,item:url}]}}/></article>;
}
