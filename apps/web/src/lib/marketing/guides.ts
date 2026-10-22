import fs from "node:fs";
import path from "node:path";
export type Guide = { slug: string; title: string; description: string; author: string; published: string; updated: string; keyword: string; body: string };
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
