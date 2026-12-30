# Moovit / KanbanKita pricing: team-size bands and native storage

## Context
KanbanKita serves Indonesian small teams. Each workspace has one flat price based on its member
band, rather than a charge for every member. Native cloud uploads for files and images will be
available alongside SharePoint/OneDrive links on every plan. The storage allowances below account
for the added infrastructure cost while keeping the paid bands below the per-seat examples.

## Pricing benchmark

Use the planning exchange rate **USD 1 = Rp 18.067**. For a 15-person team, the annual-billing
monthly rates shown on the [Trello Standard](https://trello.com/en/pricing) and
[ClickUp Core](https://clickup.com/pricing) pricing pages give this comparison:

| Product | USD per user/month | 15 users, USD/month | 15 users, IDR/month |
|---|---:|---:|---:|
| Trello Standard | $5 | $75 | Rp 1.355.025 |
| ClickUp Core | $9 | $135 | Rp 2.439.045 |
| KanbanKita Tim | Flat team price | ≈ $16.55 | Rp 299.000 |

The competitor rates assume annual billing, while KanbanKita's row shows its monthly price.
Trello's free tier supports up to 10 collaborators, so a 9–10 member team can still use it for
free. The comparison is illustrative; vendor prices and the exchange rate can change.

## Agreed model
- **Price per workspace by team-size band**, not per seat. The same product features, including
  native cloud uploads and SharePoint/OneDrive links, are available on every plan. Member and
  native storage allowances vary by band. Marketing message: "Gratis sampai 8 orang. Bayar per tim, bukan per orang."
- Prices in **Rupiah**, monthly, with annual billing at 10× the monthly price (2 months free).
- Native storage is a shared allowance per workspace, measured by files currently stored. It is
  not a monthly upload quota. Linked SharePoint/OneDrive files do not count toward it.

| Plan | Members | Per month | Per year | Included native storage | IDR/user/month at capacity | USD/user/month at capacity |
|---|---:|---:|---:|---:|---:|---:|
| Gratis | 1–8 | Rp 0 | Rp 0 | 1 GB | Rp 0 | $0 |
| Tim | 9–15 | Rp 299.000 | Rp 2.990.000 | 25 GB | ≈ Rp 19.933 | ≈ $1.10 |
| Tumbuh | 16–30 | Rp 549.000 | Rp 5.490.000 | 50 GB | Rp 18.300 | ≈ $1.01 |
| Skala | 31–50 | Rp 849.000 | Rp 8.490.000 | 100 GB | Rp 16.980 | ≈ $0.94 |
| 50+ | 51–100 | Rp 1.499.000 | Rp 14.990.000 | 200 GB | Rp 14.990 | ≈ $0.83 |

For more than 100 members, contact the team for pricing. Tim's monthly floor is 15 × Rp 18.067 =
Rp 271.005 for $1/user/month at 15 members. Rp 299.000 clears that floor and is ≈ $16.55 per
workspace per month. At maximum capacity, the larger bands lower the effective per-user monthly
price by about 8%, 15%, and 25% relative to Tim, respectively. With annual billing, Tim's
effective price is Rp 2.990.000 ÷ 12 ÷ 15 ≈ Rp 16.611, or ≈ $0.92/user/month. The $1 minimum
applies to the monthly price, not the annual effective price.

## Storage add-ons

| Additional shared native storage | Per month | Per year at 10× monthly |
|---|---:|---:|
| +10 GB | Rp 29.000 | Rp 290.000 |
| +50 GB | Rp 99.000 | Rp 990.000 |

Add-ons increase the workspace's native storage allowance without changing its member band.
When the allowance is full, existing files remain accessible and new native uploads pause until
space is freed or an add-on is activated. Native upload and quota enforcement are planned features;
the current application only saves SharePoint/OneDrive document links.

**Rules:**
- Count active workspace members only. Pending invitations reserve a seat until they expire.
  Removing a member frees a seat (the Remove member feature from this session already does this).
- Billing is per workspace. Accept that someone could create several free workspaces, as
  Trello and Jira also allow.
- When payment lapses, delete nothing and keep everything working. The admin can't invite new
  people until the workspace is paid again or back within its limit (soft lock).
- Encourage annual billing. Indonesian payment gateways charge a flat fee per transaction, which
  takes a bigger share of small monthly payments.

## Storage backend

Native uploads use external S3-compatible object storage, **Cloudflare R2**, not a Render disk.
Prices below are approximate; check current vendor pricing before committing.

| Option | Approx. cost | Notes |
|---|---|---|
| Render disk | $0.25/GB/month | Attaches to one instance, so no horizontal scaling and no zero-downtime deploys. Billed on provisioned size, shared by all workspaces, and can only grow. |
| Cloudflare R2 | ≈ $0.015/GB/month, 10 GB free | S3-compatible, no egress fees. About 16× cheaper per GB than a Render disk. |
| Backblaze B2 | ≈ $0.006/GB/month | Cheapest per GB, but egress has limits. Fallback option. |

Cost check at full allowance (R2): Tim 25 GB ≈ $0.38/month against Rp 299.000; the +10 GB
add-on ≈ $0.15 against Rp 29.000. On a Render disk, Tim's 25 GB alone would cost ≈ $6.25/month.

Design rules:
- Browsers upload directly to the bucket through short-lived presigned URLs, so files never pass
  through the app server.
- The database stores each file's `workspace_id`, object key and `size_bytes`. Usage is
  `SUM(size_bytes)` per workspace.
- Check the quota before issuing an upload URL, and confirm the real object size on completion.
- Images pasted into task descriptions are stored in the bucket like any other upload and count
  toward the workspace's native storage. The description keeps only a stable app URL
  (`/api/attachments/<id>`), never base64 data or a presigned URL, and the database holds no image
  bytes.
- Keep the bucket private. Serve downloads through short-lived presigned GET URLs after checking
  workspace membership.

## Rollout
1. **Seat limit plus manual activation (first).**
   - Add plan columns on `workspaces`: band, seat limit and paid-until date, via a new
     migration in `packages/database/migrations/`.
   - Enforce the limit in `inviteToTeam` (members plus pending invitations) and again in
     `acceptInvitation` (locked recount), both in `apps/web/src/lib/server/invitations.ts`.
   - Settings → Members shows "8/8 orang" with an Upgrade button, in
     `apps/web/src/components/settings/settings-panel.tsx`.
   - Upgrade at first is a manual bank transfer or QRIS. The owner then activates the plan
     with a small admin script, which needs no payment-gateway integration to start earning.
2. **Payment gateway**: Xendit or Midtrans (QRIS, virtual accounts, e-wallets, cards) for invoices,
   with a webhook that sets `paid_until`. Check whether recurring charges or invoice reminders fit
   the gateway that's chosen.
3. **Public pricing.**
   - Update the existing `/harga` page with the agreed prices, exchange rate, native storage
     allowances, and the planned upload feature. Keep the comparison and metadata in sync.
   - Remove the "belum mempublikasikan paket harga" sentences from /fitur and /ketentuan, and
     update /ketentuan with payment and refund terms.
4. **Native uploads and storage quotas.**
   - Store files and images in object storage, record their size and owning workspace, and enforce
     the included allowance plus active add-ons before accepting a new upload.
   - Show usage and the allowance in workspace settings. Keep existing files accessible when the
     allowance is full; block only new native uploads until capacity becomes available.

## Verification (when implemented)
- Database integration tests:
  - inviting the 9th member of a free workspace is refused;
  - accepting is refused when the workspace is full;
  - removing a member frees a seat;
  - a paid band raises the limit;
  - a lapsed plan blocks invites without deleting data.
- Browser test: Settings → Members shows the count and the Upgrade button. The invite form shows
  the upgrade message when the workspace is full.
