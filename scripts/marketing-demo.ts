// The fictional team shown in the marketing screenshots: a small Indonesian online shop in the middle of a sprint.
// Only ever run against the throwaway E2E database (see capture-marketing.ts); it replaces everything in the workspace.
import postgres from "postgres";
import { emailHash, encryptEmail } from "../packages/database/src/email-crypto";

type Person = "maya" | "raka" | "sari" | "dimas" | "ayu";
type Status = "Backlog" | "Ready" | "In Progress" | "In Review" | "Done";
type Task = {
  n: number; title: string; status: Status; priority: "Urgent" | "High" | "Medium" | "Low"; who: Person | null;
  project?: "checkout" | "katalog" | "loyalitas"; labels: string[]; points?: number; sprint?: 7 | 8 | 9;
  /** Days from today. */
  created: number; started?: number; done?: number; start?: number; due?: number;
};

const people: Record<Person, { name: string; job: string; role: string | null }> = {
  maya: { name: "Maya Putri", job: "Product manager", role: "Project Manager" },
  raka: { name: "Raka Pradana", job: "Tech lead", role: "Tech Lead" },
  sari: { name: "Sari Wibowo", job: "Web developer", role: "Developer" },
  dimas: { name: "Dimas Hartono", job: "Web developer", role: "Developer" },
  ayu: { name: "Ayu Lestari", job: "Konten & foto", role: null },
};

const labelColors = { Checkout: "#6e8ffb", Bug: "#f56f6f", Desain: "#4fc88a", Konten: "#f2b84b", Riset: "#b66dff" };

const projects = {
  checkout: { name: "Checkout baru", description: "Pembeli selesai membayar dalam satu halaman, termasuk lewat QRIS.", status: "In Progress", lead: "raka", start: -24, target: 12 },
  katalog: { name: "Katalog produk", description: "Foto, filter, dan deskripsi yang membantu pembeli memilih lebih cepat.", status: "In Progress", lead: "dimas", start: -33, target: 24 },
  loyalitas: { name: "Program pelanggan tetap", description: "Poin dan voucher untuk pembeli yang kembali berbelanja.", status: "Planned", lead: "maya", start: 10, target: 52 },
} as const;

/** Only development work is estimated and planned into sprints; content and research run alongside. */
const tasks: Task[] = [
  { n: 94, title: "Pindahkan gambar produk ke penyimpanan cloud", status: "Done", priority: "High", who: "raka", project: "katalog", labels: [], points: 5, created: -66, started: -60, done: -52 },
  { n: 95, title: "Tampilkan stok tersisa di halaman produk", status: "Done", priority: "Medium", who: "dimas", project: "katalog", labels: ["Desain"], points: 3, created: -62, started: -54, done: -47 },
  { n: 96, title: "Perbaiki login yang gagal di iPhone lama", status: "Done", priority: "Urgent", who: "sari", labels: ["Bug"], points: 2, created: -48, started: -47, done: -45 },
  { n: 97, title: "Tulis panduan ukuran untuk kategori pakaian", status: "Done", priority: "Low", who: "ayu", project: "katalog", labels: ["Konten"], points: 2, created: -52, started: -44, done: -38 },
  { n: 98, title: "Kirim nomor resi lewat WhatsApp", status: "Done", priority: "High", who: "raka", labels: [], points: 5, created: -50, started: -42, done: -33 },
  { n: 99, title: "Rapikan menu kategori di HP", status: "Done", priority: "Medium", who: "dimas", project: "katalog", labels: ["Desain"], points: 3, created: -44, started: -36, done: -31 },
  { n: 100, title: "Wawancara lima pembeli soal checkout", status: "Done", priority: "High", who: "sari", project: "checkout", labels: ["Riset"], created: -42, started: -34, done: -27 },

  { n: 101, title: "Simpan lebih dari satu alamat pengiriman", status: "Done", priority: "Medium", who: "sari", project: "checkout", labels: ["Checkout"], points: 3, sprint: 7, created: -34, started: -23, done: -19 },
  { n: 102, title: "Perbaiki ongkir yang terhitung dua kali", status: "Done", priority: "Urgent", who: "raka", project: "checkout", labels: ["Bug", "Checkout"], points: 2, sprint: 7, created: -26, started: -23, done: -21 },
  { n: 103, title: "Perkecil ukuran foto produk agar cepat dibuka", status: "Done", priority: "Medium", who: "dimas", project: "katalog", labels: [], points: 3, sprint: 7, created: -33, started: -22, done: -16 },
  { n: 104, title: "Filter harga di halaman kategori", status: "Done", priority: "High", who: "dimas", project: "katalog", labels: ["Desain"], points: 5, sprint: 7, created: -31, started: -18, done: -12 },
  { n: 105, title: "Email konfirmasi pesanan versi baru", status: "Done", priority: "Low", who: "ayu", labels: ["Konten"], created: -30, started: -17, done: -13 },

  { n: 108, title: "Periksa nomor HP sebelum pesanan dibuat", status: "Done", priority: "High", who: "sari", project: "checkout", labels: ["Checkout"], points: 2, sprint: 8, created: -24, started: -9, done: -7 },
  { n: 109, title: "Perbaiki tombol bayar yang tertutup keyboard", status: "Done", priority: "Urgent", who: "sari", project: "checkout", labels: ["Bug"], points: 2, sprint: 8, created: -12, started: -6, done: -4 },
  { n: 110, title: "Tulis ulang deskripsi 20 produk terlaris", status: "Done", priority: "Medium", who: "ayu", project: "katalog", labels: ["Konten"], created: -20, started: -8, done: -3 },
  { n: 111, title: "Halaman checkout satu langkah", status: "In Review", priority: "High", who: "raka", project: "checkout", labels: ["Checkout", "Desain"], points: 8, sprint: 8, created: -28, started: -8, start: -8, due: 2 },
  { n: 112, title: "Tampilkan perkiraan tiba di halaman produk", status: "In Review", priority: "Medium", who: "dimas", project: "katalog", labels: ["Desain"], points: 3, sprint: 8, created: -22, started: -5, start: -5, due: 3 },
  { n: 113, title: "Tambah pembayaran QRIS", status: "In Progress", priority: "High", who: "raka", project: "checkout", labels: ["Checkout"], points: 5, sprint: 8, created: -18, started: -3, start: -3, due: 4 },
  { n: 114, title: "Email pengingat untuk keranjang yang ditinggal", status: "In Progress", priority: "Urgent", who: "maya", labels: ["Konten"], created: -15, started: -2, start: -2, due: 3 },
  { n: 115, title: "Foto ulang kategori peralatan dapur", status: "In Progress", priority: "Medium", who: "ayu", project: "katalog", labels: ["Konten"], created: -16, started: -6, start: -6, due: -1 },
  { n: 116, title: "Coba checkout baru di HP layar kecil", status: "Ready", priority: "High", who: "maya", project: "checkout", labels: ["Checkout"], created: -9, start: 2, due: 4 },
  { n: 117, title: "Ulasan pembeli di halaman produk", status: "Ready", priority: "High", who: "dimas", project: "katalog", labels: ["Desain"], points: 5, sprint: 9, created: -11, start: 5, due: 13 },
  { n: 118, title: "Susun FAQ pengembalian barang", status: "Ready", priority: "Medium", who: "maya", labels: ["Konten"], created: -8, start: 6, due: 9 },
  { n: 119, title: "Pilih aturan poin untuk pelanggan tetap", status: "Backlog", priority: "Low", who: "maya", project: "loyalitas", labels: ["Riset"], created: -7, start: 10, due: 18 },
  { n: 120, title: "Tombol “Kabari saya” saat stok habis", status: "Backlog", priority: "Medium", who: "sari", project: "katalog", labels: ["Desain"], points: 3, sprint: 9, created: -6, start: 8, due: 15 },
  { n: 121, title: "Voucher gratis ongkir untuk pembeli baru", status: "Backlog", priority: "High", who: "sari", project: "loyalitas", labels: ["Checkout"], points: 5, created: -5, start: 14, due: 24 },
  { n: 122, title: "Pencarian produk tetap jalan saat salah ketik", status: "Backlog", priority: "Low", who: null, project: "katalog", labels: [], created: -4 },
  { n: 123, title: "Pesan yang jelas saat kurir tidak tersedia", status: "In Progress", priority: "Medium", who: "sari", project: "checkout", labels: ["Checkout"], points: 3, sprint: 8, created: -3, started: -1, start: -1, due: 2 },
];

const comments: [number, Person, string, number][] = [
  [111, "maya", "Tiga dari lima pembeli yang kami wawancarai berhenti di langkah alamat. Tolong pastikan alamat terakhir langsung terisi.", 74],
  [111, "raka", "Sudah. Alamat dan kurir terakhir dipakai otomatis, pembeli tinggal cek lalu bayar.", 27],
  [111, "sari", "Saya coba di staging, lancar. Tinggal pesan error saat kurir tidak tersedia.", 4],
  [113, "raka", "Kode QR sudah muncul. Sisa menangani pembayaran yang kedaluwarsa.", 6],
  [113, "maya", "Batas waktunya 15 menit saja, sama seperti virtual account.", 3],
  [112, "dimas", "Perkiraan tiba diambil dari kota pembeli, siap direview.", 20],
  [114, "ayu", "Draf teksnya sudah saya taruh di deskripsi.", 9],
  [115, "ayu", "Dua produk belum datang dari gudang, sisanya selesai hari ini.", 5],
  [116, "maya", "Saya pinjam HP 5 inci dari tim CS untuk tes ini.", 8],
];

const checklists: Record<number, [string, boolean][]> = {
  111: [["Alamat terakhir terisi otomatis", true], ["Pilihan kurir dan ongkir di halaman yang sama", true], ["Ringkasan harga sebelum bayar", true], ["Pesan jelas saat kurir tidak tersedia", false]],
  113: [["Tampilkan kode QR", true], ["Status berubah otomatis setelah dibayar", true], ["Tangani kode yang kedaluwarsa", false]],
  114: [["Tulis teks email", true], ["Kirim 24 jam setelah keranjang ditinggal", false]],
};

const checkoutBrief = "<p>Checkout sekarang punya empat langkah dan banyak pembeli berhenti di langkah alamat. Gabungkan alamat, kurir, dan pembayaran dalam satu halaman.</p><p>Selesai jika pembeli lama bisa membayar tanpa mengetik ulang alamatnya.</p>";

export async function seedMarketingDemo(databaseUrl: string) {
  if (!/e2e|test/i.test(new URL(databaseUrl).pathname)) throw new Error("The marketing demo replaces all tasks, so it only runs on an e2e or test database.");
  const sql = postgres(databaseUrl, { max: 1, onnotice: () => {} });
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toLocaleDateString("en-CA", { timeZone: "Asia/Jakarta" });
  // Working hours in Jakarta, varied a little per task so history does not look generated. Never in the future.
  const moment = (offset: number, seed: number) => new Date(Math.min(Date.parse(`${day(offset)}T${String(9 + (seed % 8)).padStart(2, "0")}:${String((seed * 17) % 60).padStart(2, "0")}:00+07:00`), Date.now() - 60_000));

  try {
    const [workspace] = await sql`update peregrine.workspaces set name = 'Toko Selaras', tracking_started_at = ${moment(-120, 0)}, created_at = ${moment(-120, 0)} where slug = 'acme' returning id`;
    const [team] = await sql`update peregrine.teams set name = 'Toko Online', identifier = 'TOKO', next_issue_number = 124 where workspace_id = ${workspace.id} and identifier = 'ENG' returning id`;
    await sql`delete from peregrine.cycles where team_id = ${team.id}`;
    await sql`delete from peregrine.issues where team_id = ${team.id}`;
    await sql`delete from peregrine.projects where team_id = ${team.id}`;
    await sql`delete from peregrine.labels where team_id = ${team.id}`;
    await sql`delete from peregrine.reporting_events where workspace_id = ${workspace.id}`;

    // Maya signs in for the screenshots, and two more people exist in the seed; the rest are new.
    const ids = {} as Record<Person, string>;
    const existing: Partial<Record<Person, string>> = { maya: "Maya Chen", raka: "Nolan Price", sari: "Sari Wibowo" };
    for (const [key, person] of Object.entries(people) as [Person, (typeof people)[Person]][]) {
      const initials = person.name.split(" ").map((part) => part[0]).join("");
      const [user] = existing[key]
        ? await sql`update peregrine.users set name = ${person.name}, avatar_url = ${initials} where name = ${existing[key]!} returning id`
        : await sql`insert into peregrine.users ${sql({ email: encryptEmail(`${key}@example.com`), email_hash: emailHash(`${key}@example.com`), name: person.name, avatar_url: initials, timezone: "Asia/Jakarta", tour_completed_at: new Date() })} returning id`;
      ids[key] = user.id;
      await sql`insert into peregrine.workspace_members (workspace_id, user_id, role, job_role, job_title) values (${workspace.id}, ${user.id}, 'Member', ${person.role}, ${person.job})
        on conflict (workspace_id, user_id) do update set job_role = excluded.job_role, job_title = excluded.job_title`;
      await sql`insert into peregrine.team_members (team_id, user_id, role, default_sprint_capacity) values (${team.id}, ${user.id}, 'Member', ${person.role && key !== "maya" ? 13 : null})
        on conflict (team_id, user_id) do update set default_sprint_capacity = excluded.default_sprint_capacity`;
    }

    const statusIds = Object.fromEntries((await sql`select id, name from peregrine.statuses where team_id = ${team.id}`).map((row) => [row.name, row.id]));
    const labelIds: Record<string, string> = {};
    for (const [name, color] of Object.entries(labelColors)) labelIds[name] = (await sql`insert into peregrine.labels (team_id, name, color) values (${team.id}, ${name}, ${color}) returning id`)[0].id;
    const projectIds: Record<string, string> = {};
    for (const [key, item] of Object.entries(projects)) {
      projectIds[key] = (await sql`insert into peregrine.projects (team_id, name, description, status, lead_id, planned_start, target_date, created_at)
        values (${team.id}, ${item.name}, ${item.description}, ${item.status}, ${ids[item.lead]}, ${day(item.start)}, ${day(item.target)}, ${moment(Math.min(item.start, -20), 1)}) returning id`)[0].id;
    }
    const sprintIds: Record<number, string> = {};
    for (const [number, start, end] of [[7, -23, -11], [8, -9, 4], [9, 5, 18]]) {
      sprintIds[number] = (await sql`insert into peregrine.cycles (team_id, name, starts_at, ends_at) values (${team.id}, ${`Sprint ${number}`}, ${day(start)}, ${day(end)}) returning id`)[0].id;
    }
    for (const who of ["raka", "sari", "dimas"] as const) {
      for (const cycleId of Object.values(sprintIds)) await sql`insert into peregrine.sprint_capacities (cycle_id, user_id, capacity) values (${cycleId}, ${ids[who]}, ${who === "raka" ? 15 : 8})`;
    }
    await sql`update peregrine.reporting_events set occurred_at = ${moment(-40, 2)} where workspace_id = ${workspace.id} and entity_type = 'cycle'`;

    // Triggers record history with the current time. Replay each task's life, moving every new record to when it "happened".
    for (const task of tasks) {
      const backdate = (id: string, at: Date) => sql`update peregrine.reporting_events event set occurred_at = ${at}, data = data
          || case when data->>'currentStartedAt' is not null and (data->>'currentStartedAt')::timestamptz > now() - interval '10 minutes' then jsonb_build_object('currentStartedAt', ${at.toISOString()}::text) else '{}' end
          || case when data->>'firstStartedAt' is not null and (data->>'firstStartedAt')::timestamptz > now() - interval '10 minutes' then jsonb_build_object('firstStartedAt', ${at.toISOString()}::text) else '{}' end
          || case when data->>'completedAt' is not null and (data->>'completedAt')::timestamptz > now() - interval '10 minutes' then jsonb_build_object('completedAt', ${at.toISOString()}::text) else '{}' end
        where entity_id = ${id} and id = (select max(id) from peregrine.reporting_events where entity_id = ${id})`;
      const createdAt = moment(task.created, task.n);
      const assignee = task.who && ids[task.who];
      const planned = { start: task.start ?? task.started, due: task.due ?? task.done };
      const first = task.status === "Ready" ? "Ready" : "Backlog";
      const [issue] = await sql`insert into peregrine.issues ${sql({
        team_id: team.id, project_id: task.project ? projectIds[task.project] : null, identifier: `TOKO-${task.n}`, sequence_number: task.n, title: task.title,
        description: task.n === 111 ? checkoutBrief : "", status_id: statusIds[first], priority: task.priority, assignee_id: assignee, assignee_ids: sql.json(assignee ? [assignee] : []),
        label_ids: sql.json(task.labels.map((name) => labelIds[name])), story_points: task.points ?? null,
        story_point_allocations: sql.json(task.points && assignee && people[task.who!].role && task.who !== "maya" ? { [assignee]: task.points } : {}),
        planned_start: planned.start === undefined ? null : day(planned.start), due_date: planned.due === undefined ? null : day(planned.due), created_by: ids.maya, created_at: createdAt,
      })} returning id`;
      await backdate(issue.id, createdAt);
      if (task.sprint) {
        await sql`insert into peregrine.cycle_issues (cycle_id, issue_id) values (${sprintIds[task.sprint]}, ${issue.id})`;
        // Planned the day before the sprint begins, or when the task was created if that was later.
        const plannedOn = { 7: -24, 8: -10, 9: -1 }[task.sprint];
        await backdate(issue.id, new Date(Math.max(moment(plannedOn, 3).getTime(), createdAt.getTime() + 60_000)));
      }
      const steps: [Status, number | undefined][] = [["In Progress", task.started], ["Done", task.done]];
      for (const [status, offset] of steps) {
        if (offset === undefined) continue;
        await sql`update peregrine.issues set status_id = ${statusIds[status]} where id = ${issue.id}`;
        await backdate(issue.id, moment(offset, task.n + 3));
      }
      if (task.status === "In Review") {
        await sql`update peregrine.issues set status_id = ${statusIds["In Review"]} where id = ${issue.id}`;
        await backdate(issue.id, moment(-1, task.n));
      }
      for (const [position, [text, checked]] of (checklists[task.n] ?? []).entries()) {
        await sql`insert into peregrine.checklist_items (issue_id, text, checked, position) values (${issue.id}, ${text}, ${checked}, ${position})`;
      }
      for (const [, who, body, hoursAgo] of comments.filter(([n]) => n === task.n)) {
        await sql`insert into peregrine.comments (issue_id, user_id, body, created_at) values (${issue.id}, ${ids[who]}, ${body}, ${new Date(Date.now() - hoursAgo * 3_600_000)})`;
      }
    }
    await sql`insert into peregrine.issue_relations (issue_id, related_issue_id, type)
      select a.id, b.id, 'blocks' from peregrine.issues a, peregrine.issues b where a.identifier = 'TOKO-111' and b.identifier = 'TOKO-116' and a.team_id = ${team.id} and b.team_id = ${team.id}`;
  } finally {
    await sql.end();
  }
}
