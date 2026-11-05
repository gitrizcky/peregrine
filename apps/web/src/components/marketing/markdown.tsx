import Link from "next/link";
import Image from "next/image";
function inline(text: string) {
  return text.split(/(\[[^\]]+\]\([^\s)]+\)|\*\*[^*]+\*\*)/g).map((part, index) => {
    const bold = part.match(/^\*\*([^*]+)\*\*$/);
    if (bold) return <strong key={index}>{bold[1]}</strong>;
    const match = part.match(/^\[([^\]]+)\]\(([^\s)]+)\)$/);
    if (!match) return part;
    const safe = /^\/(?!\/)/.test(match[2]) || /^https:\/\//.test(match[2]);
    return safe ? <Link key={index} href={match[2]}>{match[1]}</Link> : match[1];
  });
}
function cells(line: string) {
  return line.replace(/^\|/, "").replace(/\|$/, "").split("|").map(cell => cell.trim());
}
/** Small, escaped Markdown subset for reviewed repository content. No raw HTML. */
export function Markdown({ source }: { source: string }) {
  return source.trim().split(/\n\s*\n/).map((block, i) => {
    if (block.startsWith("### ")) return <h3 key={i}>{block.slice(4)}</h3>;
    if (block.startsWith("## ")) return <h2 key={i}>{block.slice(3)}</h2>;
    const image = block.match(/^!\[([^\]]*)\]\((\/screenshots\/[a-z-]+\.png)\)$/);
    if (image) return <figure key={i}><Image className="mk-image" src={image[2]} alt={image[1]} width={1440} height={960} sizes="(max-width: 800px) 90vw, 780px" /><figcaption className="mk-caption">Screenshot KanbanKita dengan data demo.</figcaption></figure>;
    // Pipe table: header row, separator row, then body rows.
    if (block.startsWith("|")) {
      const [head, , ...rows] = block.split("\n").map(cells);
      return <div key={i} className="mk-table"><table><thead><tr>{head.map((cell,j)=><th key={j} scope="col">{inline(cell)}</th>)}</tr></thead><tbody>{rows.map((row,k)=><tr key={k}>{row.map((cell,j)=><td key={j}>{inline(cell)}</td>)}</tr>)}</tbody></table></div>;
    }
    if (block.startsWith("- ")) return <ul key={i}>{block.split("\n").map((line,j)=><li key={j}>{inline(line.replace(/^- /,""))}</li>)}</ul>;
    if (/^\d+\. /.test(block)) return <ol key={i}>{block.split("\n").map((line,j)=><li key={j}>{inline(line.replace(/^\d+\. /,""))}</li>)}</ol>;
    return <p key={i}>{inline(block)}</p>;
  });
}
