"use client";

import Link from "next/link";
import { useId, useRef, useState, type KeyboardEvent } from "react";
import { BoardScene, CyclesScene, ProjectsScene, TasksScene } from "@/components/auth/tour-scenes";

const products = [
  {
    label: "Tasks",
    title: "Task dengan konteks lengkap",
    description: "Atur prioritas, label, assignee, dan tanggal. Tulis deskripsi dengan editor teks, lalu tambahkan checklist, sub-task, dan komentar agar semua orang tahu hasil yang diharapkan.",
    links: [["Cara menulis task yang jelas", "/panduan/menulis-task-yang-jelas"], ["Memulai project management untuk tim kecil", "/panduan/memulai-project-management-tim-kecil"], ["Lihat semua fitur", "/fitur"]],
    Scene: TasksScene,
  },
  {
    label: "Board",
    title: "Lihat alur kerja dalam satu board",
    description: "Kelompokkan task menurut status dan pindahkan kartu ketika pekerjaan bergerak. Nama dan urutan status bisa disesuaikan lewat Settings, atau dimulai dari template workflow.",
    links: [["Kanban board untuk tim kecil", "/panduan/kanban-board-tim-kecil"], ["Kanban vs Scrum", "/panduan/kanban-vs-scrum"]],
    Scene: BoardScene,
  },
  {
    label: "Projects",
    title: "Pantau project menuju tanggal target",
    description: "Kelompokkan task ke dalam project dan lihat progres setiap project. Timeline menampilkan project, sprint, dan task dalam satu jadwal, dan Reports membantu menemukan pekerjaan yang tertahan.",
    links: [["Metodologi project management", "/panduan/metodologi-project-management"], ["Metode hybrid untuk project klien", "/panduan/metode-hybrid"]],
    Scene: ProjectsScene,
  },
  {
    label: "Sprints",
    title: "Rencanakan sprint yang fokus",
    description: "Buat sprint dengan tanggal mulai dan selesai, lalu pilih task yang mendukung Sprint Goal. Beri story points pada task dan bandingkan dengan kapasitas setiap developer.",
    links: [["Cara sprint planning untuk tim kecil", "/panduan/sprint-planning-tim-kecil"], ["Scrum ceremonies", "/panduan/scrum-ceremonies"], ["Template sprint planning", "/panduan/template-sprint-planning"]],
    Scene: CyclesScene,
  },
] as const;

/** Oracle-style product hub: a vertical tab rail whose active tab overlaps a panel of copy, links, and a live preview. */
export function ProductExplorer() {
  const baseId = useId();
  const [active, setActive] = useState(0);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = products.length - 1;
    const next =
      event.key === "ArrowDown" || event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowUp" || event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    if (next === null) return;
    event.preventDefault();
    setActive(next);
    tabRefs.current[next]?.focus();
  }

  return (
    <div className="mk-explorer">
      <div role="tablist" aria-label="Fitur KanbanKita" aria-orientation="vertical" className="mk-explorer-tabs">
        {products.map((item, index) => (
          <button
            key={item.label}
            ref={(node) => {
              tabRefs.current[index] = node;
            }}
            id={`${baseId}-tab-${index}`}
            type="button"
            role="tab"
            aria-selected={index === active}
            aria-controls={`${baseId}-panel-${index}`}
            tabIndex={index === active ? 0 : -1}
            onClick={() => setActive(index)}
            onKeyDown={(event) => onKeyDown(event, index)}
          >
            {item.label}
          </button>
        ))}
      </div>
      {/* Every panel's copy and links stay in the HTML (inactive ones hidden) so crawlers see all four. */}
      {products.map((item, index) => (
        <div
          key={item.label}
          id={`${baseId}-panel-${index}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${index}`}
          hidden={index !== active}
          className="mk-explorer-panel"
        >
          <div className="mk-explorer-copy tour-enter">
            <h3>{item.title}</h3>
            <p>{item.description}</p>
            <ul>
              {item.links.map(([text, href]) => <li key={href}><Link href={href}>{text}</Link></li>)}
            </ul>
          </div>
          {index === active && <Preview product={item} />}
        </div>
      ))}
    </div>
  );
}

function Preview({ product }: { product: (typeof products)[number] }) {
  return (
    <div className="mk-explorer-device dark" lang="en">
      <div className="tour-frame overflow-hidden rounded-xl border">
        <div aria-hidden className="flex h-8 items-center gap-1.5 border-b border-border/70 px-3">
          <span className="size-2 rounded-full bg-muted-foreground/30" />
          <span className="size-2 rounded-full bg-muted-foreground/30" />
          <span className="size-2 rounded-full bg-muted-foreground/30" />
          <span className="ml-2 truncate text-[11px] text-muted-foreground">Atlas · {product.label}</span>
        </div>
        {/* Preview only: inert so nothing inside can take focus, submit, or navigate. It mounts per tab, so the scene replays. */}
        <div aria-hidden inert className="mk-explorer-canvas tour-enter">
          <product.Scene />
        </div>
      </div>
    </div>
  );
}
