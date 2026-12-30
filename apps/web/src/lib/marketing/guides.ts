import fs from "node:fs";
import path from "node:path";
/** `seoTitle` / `seoDescription` override the <title> and meta description only; the page H1 and lead keep `title` / `description`. */
export type Guide = { slug: string; title: string; description: string; seoTitle?: string; seoDescription?: string; author: string; published: string; updated: string; keyword: string; body: string };
export const brandSuffix = " | KanbanKita";
/** Google truncates titles around 60 characters; drop the brand suffix rather than the keyword. */
export function guideTitle(guide: Guide) {
  const title = guide.seoTitle ?? guide.title;
  return title.length + brandSuffix.length <= 60 ? title : { absolute: title };
}
export function getGuides(): Guide[] {
  const directory = path.join(process.cwd(), "content/guides");
  return fs.readdirSync(directory).filter(file => file.endsWith(".md")).map(file => {
    const text = fs.readFileSync(path.join(directory, file), "utf8");
    const match = text.match(/^---\n([\s\S]+?)\n---\n([\s\S]*)$/);
    if (!match) throw new Error(`Invalid guide: ${file}`);
    const metadata = JSON.parse(match[1]);
    for (const key of ["title", "description", "author", "published", "updated", "keyword"]) if (typeof metadata[key] !== "string" || !metadata[key]) throw new Error(`Missing ${key}: ${file}`);
    return { ...metadata, slug: file.replace(/\.md$/, ""), body: match[2] };
  });
}
/** Reading order for /panduan. Every guide belongs to exactly one category, pillar page first. */
export const guideCategories = [
  { name: "Dasar project management", slugs: ["apa-itu-project-management", "memulai-project-management-tim-kecil", "menulis-task-yang-jelas", "alternatif-trello"] },
  { name: "Metodologi", slugs: ["metodologi-project-management", "metode-waterfall", "metode-agile", "metode-hybrid"] },
  { name: "Scrum dan Kanban", slugs: ["apa-itu-scrum", "scrum-ceremonies", "sprint-planning-tim-kecil", "kanban-board-tim-kecil", "kanban-vs-scrum"] },
  { name: "Template", slugs: ["template-sprint-planning", "template-product-backlog"] },
];
export function getGuideSections() {
  const guides = getGuides();
  const listed = guideCategories.flatMap(category => category.slugs);
  const unlisted = guides.filter(guide => !listed.includes(guide.slug));
  if (unlisted.length) throw new Error(`Guide without category: ${unlisted.map(guide => guide.slug).join(", ")}`);
  return guideCategories.map(category => ({ name: category.name, guides: category.slugs.map(slug => {
    const guide = guides.find(item => item.slug === slug);
    if (!guide) throw new Error(`Unknown guide in category: ${slug}`);
    return guide;
  }) }));
}
export function readingMinutes(body: string) {
  return Math.max(1, Math.round(body.split(/\s+/).filter(Boolean).length / 200));
}
