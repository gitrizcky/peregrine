import Link from "next/link";
import { createOrderAction } from "@/actions/order-actions";
import { billingPeriods, findPaidPlan, isBillingPeriod, orderAmount, paidPlans, rupiah, type BillingPeriod } from "@/lib/billing/plans";
import { getCurrentUser } from "@/lib/server/auth";
import { orderableWorkspaces, priceOrder } from "@/lib/server/orders";
import { businessPhone, contact, owner, pageMetadata, whatsappUrl } from "@/lib/marketing/site";

export const metadata = pageMetadata("Pesan paket", "Pesan paket berbayar KanbanKita untuk workspace Anda. Harga dalam Rupiah, bayar melalui virtual account bank, QRIS, e-wallet, atau kartu kredit/debit.", "/pesan");

const errors: Record<string, string> = {
  terms: "Setujui syarat dan ketentuan untuk melanjutkan.",
  invalid: "Pilih workspace, paket, dan periode yang valid.",
  "not-admin": "Hanya admin workspace yang dapat memesan paket.",
  "renewal-too-early": "Selama paket masih aktif, Anda hanya bisa upgrade. Perpanjangan atau paket lain bisa dipesan mulai 30 hari sebelum masa berlaku berakhir.",
  "too-many-members": "Jumlah anggota di workspace yang tercakup paket melebihi batas paket ini. Pilih paket yang lebih besar.",
};

const dateLabel = (value: Date) => value.toLocaleDateString("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" });

export default async function Page({ searchParams }: { searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const query = await searchParams;
  const requestedPlan = findPaidPlan(query.paket);
  const period: BillingPeriod = isBillingPeriod(query.periode) ? query.periode : "bulanan";
  const error = typeof query.error === "string" ? errors[query.error] : undefined;
  const user = await getCurrentUser();
  const workspaces = user ? await orderableWorkspaces(user.id) : [];
  // Settings links here with ?workspace=, so an upgrade starts from the workspace the admin was looking at.
  const workspace = workspaces.find((item) => item.id === query.workspace) ?? workspaces.find((item) => item.members <= (requestedPlan ?? paidPlans[0]).upTo) ?? workspaces[0];
  // The plan covers a whole billing account, so offer one choice per account, not per workspace.
  const accounts = [...new Map(workspaces.map((item) => [item.accountId, item])).values()].map((first) => {
    const members = workspaces.filter((item) => item.accountId === first.accountId);
    return { ...(members.find((item) => item.id === workspace?.id) ?? first), names: members.map((item) => item.name) };
  });
  // Without ?paket=, an active subscriber starts on the next bigger plan: the only kind they can order early.
  const currentPlan = workspace ? (await priceOrder(workspace.id, paidPlans[0], period)).current?.plan : undefined;
  const plan = requestedPlan ?? (currentPlan && paidPlans.find((item) => item.upTo > currentPlan.upTo)) ?? currentPlan ?? paidPlans[0];
  const price = workspace ? await priceOrder(workspace.id, plan, period) : null;
  const now = new Date();
  // Renewals and smaller plans during paid time would only start when it ends, so they open shortly before then.
  const tooEarly = Boolean(price?.renewalOpensAt && price.renewalOpensAt > now);
  const total = price?.amount ?? orderAmount(plan, period);
  const upgrade = price?.kind === "upgrade";
  const renewal = price?.kind === "period" && Boolean(price.current);
  const fits = !workspace || workspace.members <= plan.upTo;
  const link = (changes: { paket?: string; periode?: string; workspace?: string }) => {
    const params = new URLSearchParams({ paket: changes.paket ?? plan.id, periode: changes.periode ?? period });
    const workspaceId = changes.workspace ?? (query.workspace ? workspace?.id : undefined);
    if (workspaceId) params.set("workspace", workspaceId);
    return `/pesan?${params}`;
  };
  const here = link({});

  return <section className="mk-wrap mk-checkout">
    <p className="mk-eyebrow"><span className="mk-dot" /> Pesan paket</p>
    <h1>{price?.current ? "Upgrade atau perpanjang paket" : "Pesan paket KanbanKita"}</h1>
    <p className="mk-lead">Pilih paket sesuai jumlah anggota dan workspace Anda, lalu buat pesanan. Instruksi pembayaran langsung ditampilkan di halaman pesanan Anda di KanbanKita.</p>

    <div className="mk-checkout-grid">
      <div>
        {accounts.length > 1 && <>
          <h2>Akun billing</h2>
          <ul className="mk-choice-list" aria-label="Akun billing">
            {accounts.map((item) => <li key={item.accountId}>
              <Link className="mk-choice" aria-current={item.accountId === workspace?.accountId ? "true" : undefined} href={link({ workspace: item.id })} scroll={false}>
                <strong>{item.names.join(", ")}</strong><span>{item.members} anggota · {item.workspaces} workspace</span>
              </Link>
            </li>)}
          </ul>
        </>}

        <h2>Pilih paket</h2>
        {price?.current && <p className="mk-caption">Paket saat ini: <strong>{price.current.plan.name}</strong>, dibayar sampai {dateLabel(price.current.paidUntil)}.</p>}
        <ul className="mk-choice-list" aria-label="Paket">
          {paidPlans.map((item) => <li key={item.id}>
            <Link className="mk-choice" aria-current={item.id === plan.id ? "true" : undefined} href={link({ paket: item.id })} scroll={false}>
              <strong>{item.name}{item.id === price?.current?.plan.id && " · saat ini"}</strong><span>{item.members}</span><span>{rupiah(item.monthly)} / bulan</span>
              {price?.current && price.renewalOpensAt && price.renewalOpensAt > now && item.upTo <= price.current.plan.upTo && <span>Bisa dipesan mulai {dateLabel(price.renewalOpensAt)}</span>}
            </Link>
          </li>)}
        </ul>

        {tooEarly && price?.current && price.renewalOpensAt && <p className="mk-alert" role="status">
          Paket {price.current.plan.name} masih aktif sampai {dateLabel(price.current.paidUntil)}. Selama itu Anda hanya bisa upgrade ke paket yang lebih besar.
          {plan.id === price.current.plan.id ? " Perpanjangan" : ` Pindah ke paket ${plan.name}`} bisa dipesan mulai {dateLabel(price.renewalOpensAt)} dan berlaku setelah periode sekarang berakhir.
        </p>}
        {upgrade ? <>
          <h2>Periode</h2>
          <p>Upgrade berlaku sejak pembayaran diterima sampai akhir periode yang sudah dibayar ({dateLabel(price.endsAt!)}). Anda hanya membayar selisih harga untuk sisa waktu tersebut. Setelah itu, perpanjang dengan paket {plan.name}.</p>
        </> : <>
          <h2>Pilih periode</h2>
          <ul className="mk-choice-list mk-choice-row" aria-label="Periode">
            {(Object.keys(billingPeriods) as BillingPeriod[]).map((key) => <li key={key}>
              <Link className="mk-choice" aria-current={key === period ? "true" : undefined} href={link({ periode: key })} scroll={false}>
                <strong>{billingPeriods[key].label}</strong><span>{rupiah(orderAmount(plan, key))}</span>{key === "tahunan" && <span>12 bulan, bayar 10 bulan</span>}
              </Link>
            </li>)}
          </ul>
        </>}

        <h2>Buat pesanan</h2>
        {error && <p className="mk-alert" role="alert">{error}</p>}
        {!user ? <div className="mk-card">
          <p>Masuk dengan akun admin workspace untuk memesan. Belum punya akun? Buat akun gratis, verifikasi email, lalu kembali ke halaman ini.</p>
          <div className="mk-actions"><Link className="mk-button" href={`/login?next=${encodeURIComponent(here)}`}>Masuk untuk memesan</Link><Link className="mk-button secondary" href="/register">Buat akun</Link></div>
        </div> : !workspace ? <div className="mk-card">
          <p>Akun Anda belum menjadi admin di workspace mana pun. Minta admin workspace Anda untuk memesan, atau <Link href="/workspaces/new">buat workspace baru</Link>.</p>
        </div> : <form action={createOrderAction} className="mk-card mk-order-form">
          <input type="hidden" name="workspaceId" value={workspace.id} />
          <input type="hidden" name="plan" value={plan.id} />
          <input type="hidden" name="period" value={period} />
          <p>Paket berlaku untuk {workspace.workspaces} workspace dalam akun billing ini ({accounts.find((item) => item.accountId === workspace.accountId)?.names.join(", ")}), dengan total {workspace.members} anggota.</p>
          {workspace.workspaces > plan.workspaces && <p className="mk-alert" role="status">Paket {plan.name} mencakup {plan.workspaces} workspace. {workspace.workspaces - plan.workspaces} workspace lainnya akan menjadi hanya baca. Pilih paket yang lebih besar agar semua workspace bisa diubah.</p>}
          {!fits && <p className="mk-alert" role="alert">Workspace dalam akun billing ini memiliki total {workspace.members} anggota, lebih dari batas paket {plan.name} ({plan.upTo}). Pilih paket yang lebih besar.</p>}
          <label className="mk-check"><input type="checkbox" name="terms" required /> <span>Saya menyetujui <Link href="/ketentuan" target="_blank">syarat dan ketentuan</Link> serta <Link href="/ketentuan#pengembalian-dana" target="_blank">kebijakan pengembalian dana</Link>.</span></label>
          <button className="mk-button" type="submit" disabled={!fits || tooEarly}>{upgrade ? "Upgrade" : renewal ? "Perpanjang" : "Buat pesanan"} · {rupiah(total)}</button>
        </form>}
      </div>

      <aside className="mk-card mk-summary" aria-labelledby="ringkasan">
        <h2 id="ringkasan">Ringkasan pesanan</h2>
        <dl>
          {workspace && <><dt>Mencakup</dt><dd>{workspace.workspaces} workspace</dd></>}
          <dt>Jenis</dt><dd>{upgrade ? `Upgrade dari ${price.current?.plan.name}` : renewal ? "Perpanjangan" : "Paket baru"}</dd>
          <dt>Paket</dt><dd>{plan.name}</dd>
          <dt>Anggota</dt><dd>{plan.members}</dd>
          <dt>Workspace</dt><dd>Hingga {plan.workspaces}</dd>
          {upgrade
            ? <><dt>Berlaku</dt><dd>Sampai {dateLabel(price.endsAt!)}</dd></>
            : <><dt>Periode</dt><dd>{billingPeriods[period].label} ({billingPeriods[period].months} bulan)</dd>{renewal && <><dt>Mulai</dt><dd>{dateLabel(price!.startsAt)}</dd></>}</>}
          <dt>Penyimpanan</dt><dd>{plan.storageGb} GB</dd>
          <dt className="mk-total">Total</dt><dd className="mk-total">{rupiah(total)}</dd>
        </dl>
        <p className="mk-caption">Harga dalam Rupiah (IDR). {upgrade ? "Harga upgrade adalah selisih harga paket untuk sisa periode dan berlaku 24 jam." : renewal ? "Perpanjangan dimulai saat periode berjalan berakhir, jadi tidak ada hari yang hilang." : "Paket tidak diperpanjang otomatis."}</p>
        <p className="mk-caption">Penjual: {owner} (KanbanKita). Pertanyaan? <a href={whatsappUrl} target="_blank" rel="noopener noreferrer">WhatsApp {businessPhone}</a> atau <a href={`mailto:${contact}`}>{contact}</a>.</p>
      </aside>
    </div>
  </section>;
}
