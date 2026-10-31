# Moovit pricing: team-size bands (brainstorm + rollout plan)

## Context
Moovit has no pricing yet (/fitur and /ketentuan say no paid plans are published). The user wants:
free for small teams (under 7 people), then the workspace admin pays a fixed amount per team-size
step as the team grows, priced below popular tools. Market: Indonesian small teams; positioned as a
simpler, cheaper alternative to ClickUp/Trello (see memory: Indonesian-only marketing site).

## What competitors charge (Oct 2026, annual billing, third-party sources)
| Tool | Free tier | Entry paid tier |
|---|---|---|
| Trello | up to 10 collaborators, 10 boards | Standard $5/user/mo |
| ClickUp | unlimited users, 60 MB storage, feature caps | Unlimited $7/user/mo |
| Jira | up to 10 users | Standard ~$8–9/user/mo |
| monday.com / Linear / Asana | limited or none | ~$9 / ~$10 / ~$11 per user/mo |
| Basecamp | none | $299/mo flat, unlimited users |

At roughly Rp 18.200 per USD, Trello Standard costs about Rp 91.000 per person per month, which is
expensive for Indonesian small teams. That gap is the opening.

Key insight: **Jira and Trello are free up to 10 people.** The user chose a free limit of 8, so a
team of 9 or 10 pays Moovit but nothing on Jira or Trello. The first paid band (Rp 149.000) has to
be cheap enough that the price stops mattering.

## Decided model (confirmed by the user)
- **Price per workspace by team-size band**, not per seat. Every feature is in every plan; only team
  size changes. Marketing message: "Semua fitur, gratis sampai 8 orang."
- Prices in **Rupiah**, monthly, with annual billing at 10× the monthly price (2 months free).
- Bands (≈ Rp 10.000 per person at the top of each band, about 1/9 of Trello Standard):

| Plan | Members | Per month | Per year |
|---|---|---|---|
| Gratis | 1–8 | Rp 0 | Rp 0 |
| Tim | 9–15 | Rp 149.000 | Rp 1.490.000 |
| Tumbuh | 16–30 | Rp 299.000 | Rp 2.990.000 |
| Skala | 31–50 | Rp 499.000 | Rp 4.990.000 |
| 50+ | 51–100 | Rp 799.000 | Rp 7.990.000 (more: contact) |

For comparison, Trello Standard for 15 people costs about Rp 1,37 juta per month, versus Rp 149.000
on Moovit.

**Rules:**
- Count active workspace members only. Pending invitations reserve a seat until they expire.
  Removing a member frees a seat (the Remove member feature from this session already does this).
- Billing is per workspace. Accept that someone could create several free workspaces, as
  Trello and Jira also allow.
- When payment lapses, delete nothing and keep everything working. The admin can't invite new
  people until the workspace is paid again or back within its limit (soft lock).
- Encourage annual billing. Indonesian payment gateways charge a flat fee per transaction, which
  takes a bigger share of small monthly payments.

## Rollout (once pricing is confirmed)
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
   - Add a /harga page and the ClickUp and Trello "alternatif" pages that were deferred
     (marketing route group, Indonesian copy).
   - Remove the "belum mempublikasikan paket harga" sentences from /fitur and /ketentuan, and
     update /ketentuan with payment and refund terms.

4. Update the memory note `pmflow-marketing-positioning.md`, which still says pricing is undecided,
   with the decided bands. Memory can't be written in plan mode, so this happens on approval.

## Verification (when implemented)
- Database integration tests:
  - inviting the 9th member of a free workspace is refused;
  - accepting is refused when the workspace is full;
  - removing a member frees a seat;
  - a paid band raises the limit;
  - a lapsed plan blocks invites without deleting data.
- Browser test: Settings → Members shows the count and the Upgrade button. The invite form shows
  the upgrade message when the workspace is full.
